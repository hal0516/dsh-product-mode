"""Read-only local preview for a trusted, quiescent, ordinary Git checkout.

Never run status/diff (clean filters can execute and read work files). Git reads
repository metadata, tree objects and ignore rules. No path leaves the report.
Counts overlap; a HEAD risk cannot be removed by excluding the work file.
"""
import argparse
import json
import os
from pathlib import Path
import re
import stat
import subprocess
from collections import Counter


class Refused(Exception):
    pass


def _root(value):
    root = Path(value)
    if not root.is_absolute() or '..' in root.parts or not root.name:
        raise Refused('independent_absolute_root_required')
    for part in (*reversed(root.parents), root):
        if not stat.S_ISDIR(part.lstat().st_mode) or part.resolve(strict=True) != part:
            raise Refused('linked_or_invalid_root')
    if root.samefile(Path.home()) or not stat.S_ISDIR((root / '.product').lstat().st_mode):
        raise Refused('independent_product_required')
    for name in ('PRODUCT.md', 'STATUS.md'):
        info = (root / '.product' / name).lstat()
        if not stat.S_ISREG(info.st_mode) or not info.st_size or info.st_nlink != 1:
            raise Refused('invalid_product_record')
    git = root / '.git'
    if not stat.S_ISDIR(git.lstat().st_mode):
        raise Refused('local_git_directory_required')
    for name in ('HEAD', 'index', 'config', 'objects', 'refs', 'info', 'objects/info'):
        if (git / name).is_symlink():
            raise Refused('linked_git_metadata')
    if os.path.lexists(git / 'info/exclude'):
        _ignore_rule((git / 'info/exclude').lstat())
    for name in ('commondir', 'objects/info/alternates', 'objects/info/http-alternates'):
        if os.path.lexists(git / name):
            raise Refused('external_git_storage')
    return root


def _ignore_rule(info):
    # Older Git versions may follow a symlink here. Never pass it to Git.
    if not stat.S_ISREG(info.st_mode) or info.st_nlink != 1:
        raise Refused('unsafe_ignore_rule')


def _git(root, *args, data=None, allowed=(0,)):
    env = dict(PATH=os.defpath, LC_ALL='C', GIT_CONFIG_NOSYSTEM='1',
               GIT_CONFIG_GLOBAL=os.devnull, HOME=os.devnull, XDG_CONFIG_HOME=os.devnull,
               GIT_OPTIONAL_LOCKS='0', GIT_NO_REPLACE_OBJECTS='1', GIT_NO_LAZY_FETCH='1',
               GIT_ALLOW_PROTOCOL='', GIT_TERMINAL_PROMPT='0')
    cmd = ['git', '--no-pager', '--git-dir=.git', '--work-tree=.',
           '-c', 'core.fsmonitor=false', '-c', 'core.hooksPath=' + os.devnull,
           '-c', 'core.excludesFile=' + os.devnull, '-c', 'core.untrackedCache=false',
           '-c', 'core.alternateRefsCommand=', '-c', 'core.commitGraph=false', *args]
    result = subprocess.run(cmd, cwd=root, env=env, input=data or b'', timeout=30,
                            stdout=subprocess.PIPE, stderr=subprocess.PIPE)
    if result.returncode not in allowed or result.stderr:
        raise Refused('git_metadata_unavailable')
    return result.stdout


def _files(root):
    files = {}
    todo = [root]
    while todo:
        folder = todo.pop()
        for path in folder.iterdir():
            if path == root / '.git':
                continue
            key = os.fsencode(path.relative_to(root).as_posix())
            s = path.lstat()
            if path.name == '.gitignore':
                _ignore_rule(s)
            if path.name == '.git' or (path.name == '.product' and path.parent != root):
                raise Refused('nested_project')
            if stat.S_ISDIR(s.st_mode):
                todo.append(path)
            else:
                files[key] = (s.st_mode, s.st_nlink, s.st_size, s.st_mtime_ns,
                              s.st_ctime_ns, s.st_dev, s.st_ino)
    return files


# ls-files --debug contains cached stat data; reject unknown formats rather
# than silently dropping entries. -z keeps arbitrary path bytes unambiguous.
_DEBUG = re.compile(rb'  ctime: (\d+):(\d+)\n  mtime: (\d+):(\d+)\n'
                    rb'  dev: [^\n]+\n  uid: [^\n]+\n  size: (\d+)\s+flags: ([0-9a-f]+)\n')


def _index(raw):
    index = {}
    pos = 0
    while pos < len(raw):
        end = raw.index(b'\0', pos)
        meta, path = raw[pos:end].split(b'\t', 1)
        mode, oid, stage = meta.split()
        match = _DEBUG.match(raw, end + 1)
        if not match or stage != b'0':
            raise Refused('unsupported_or_conflicted_index')
        ct, cn, mt, mn, size = map(int, match.groups()[:5])
        index[path] = ((mode, oid), (size, mt * 10**9 + mn, ct * 10**9 + cn),
                       int(match[6], 16))
        pos = match.end()
    return index


def _snapshot(root):
    _root(root)
    files = _files(root)
    branch = _git(root, 'symbolic-ref', '-q', 'HEAD', allowed=(0, 1)).strip()
    head = _git(root, 'rev-parse', '--verify', '--quiet', 'HEAD^{commit}', allowed=(0, 1)).strip()
    if not head and not branch:
        raise Refused('invalid_head')
    tree = {}
    if head:
        for entry in _git(root, 'ls-tree', '-rz', head.decode('ascii')).split(b'\0')[:-1]:
            meta, path = entry.split(b'\t', 1)
            mode, _, oid = meta.split()
            tree[path] = mode, oid
    index = _index(_git(root, 'ls-files', '--stage', '--debug', '-z'))
    extra = files.keys() - index.keys()
    ignored = set()
    if extra:
        out = _git(root, 'check-ignore', '--no-index', '-z', '--stdin',
                   data=b'\0'.join(extra) + b'\0', allowed=(0, 1))
        ignored = set(out.split(b'\0')[:-1])
    return branch, head, tree, index, files, ignored


_PRIVATE = re.compile(rb'(^|/)(\.env|\.ssh|\.aws|\.config|\.dsh|\.gnupg|\.npmrc|\.netrc|'
                      rb'\.gitconfig|\.docker|id_rsa|id_ed25519|private|local[./]|.*(?:secret|'
                      rb'password|credential|token|session|cookie|auth\.json|api[_-]?key|private[_-]?key))|'
                      rb'\.(?:pem|key|p12|pfx|db|sqlite3?|kdbx|local)$')
_ATTACHMENT = re.compile(rb'(^|/)(attachments?|uploads?|assets?|evidence)/|'
                         rb'\.(?:png|jpe?g|webp|gif|pdf|svg|docx?|xlsx?|pptx?|zip|mp4|wav)$')


def _report(branch, head, tree, index, files, ignored):
    extra = files.keys() - index.keys()
    staged = {p for p in tree.keys() | index.keys() if tree.get(p) != index.get(p, (None,))[0]}
    suspect = set(index) - files.keys()
    for path in files.keys() & index.keys():
        (mode, _), cached, flags = index[path]
        s = files[path]
        if (s[2:5] != cached or flags or not stat.S_ISREG(s[0]) or
                mode != (b'100755' if s[0] & stat.S_IXUSR else b'100644')):
            suspect.add(path)
    risks = Counter(sensitive=0, links=0, special=0, gitlinks=0, head_risk=0)
    categories = {k: Counter(head=0, workspace=0, local_changes=0, excluded=0, review=0)
                  for k in ('product_records', 'attachments', 'source_or_other')}
    for path in tree.keys() | index.keys() | files.keys():
        name = path.lower()
        s = files.get(path)
        modes = (tree.get(path, (None,))[0], index.get(path, ((None,),))[0][0])
        tags = []
        if _PRIVATE.search(name):
            tags.append('sensitive')
        if b'120000' in modes or (s and (stat.S_ISLNK(s[0]) or s[1] > 1)):
            tags.append('links')
        if b'160000' in modes:
            tags.append('gitlinks')
        if s and not (stat.S_ISREG(s[0]) or stat.S_ISLNK(s[0])):
            tags.append('special')
        risks.update(tags)
        risks['head_risk'] += bool(tags and path in tree)
        kind = ('attachments' if _ATTACHMENT.search(name) else
                'product_records' if name.startswith(b'.product/') else 'source_or_other')
        row = categories[kind]
        row['head'] += path in tree
        row['workspace'] += path in files
        changed = path in staged or path in suspect or path in extra
        row['local_changes'] += changed
        if tags or path in ignored:
            row['excluded'] += 1
        elif changed:
            row['review'] += 1
    missing = ['history_content_review', 'global_ignore_rules', 'atomic_snapshot', 'restore_verification']
    if not head:
        missing.append('committed_baseline')
    if not branch:
        missing.append('attached_branch')
    if not all(p in tree for p in (b'.product/PRODUCT.md', b'.product/STATUS.md')):
        missing.append('committed_product_records')
    return dict(mode='metadata_preview', complete_backup=False, missing=missing,
                git=dict(committed=len(tree), staged=len(staged), worktree_review=len(suspect),
                         untracked=len(extra - ignored), ignored=len(ignored),
                         dirty_or_uncertain=bool(staged or suspect or extra - ignored)),
                categories=categories, risks=risks,
                excluded=['git_metadata', 'ignored', 'sensitive', 'links', 'special', 'gitlinks'])


def inventory(trusted_root):
    """Return aggregate counts only. Refuse observed concurrent changes."""
    try:
        root = _root(trusted_root)
        first = _snapshot(root)
        if first != _snapshot(root):
            raise Refused('concurrent_change')
        return _report(*first)
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
        raise Refused('root_or_metadata_unavailable') from None


class Parser(argparse.ArgumentParser):
    def error(self, message):
        self.exit(2, 'explicit --trusted-root ABS required\n')


def main():
    parser = Parser(description=__doc__, allow_abbrev=False)
    parser.add_argument('--trusted-root', required=True, metavar='ABS')
    try:
        report = inventory(parser.parse_args().trusted_root)
    except Refused as exc:
        print(json.dumps(dict(error=str(exc), complete_backup=False)))
        return 2
    print(json.dumps(report, sort_keys=True))
    return 0


if __name__ == '__main__':
    raise SystemExit(main())
