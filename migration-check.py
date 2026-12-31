"""Read-only Product Mode migration checks, Python 3.8+, trusted Linux Git trees.

The record/compare modes require separate prior review of ALL tracked content.
Never use paths provided by an incoming report. No import, export or execution.
"""
import argparse
import hashlib
import importlib.util
import json
import os
from pathlib import Path
import re
import stat
import subprocess
import sys

spec = importlib.util.spec_from_file_location('inventory', Path(__file__).with_name('asset-inventory.py'))
inv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inv)


def require(ok, code):
    if not ok:
        raise inv.Refused(code)


def digest(data):
    return hashlib.sha256(data).hexdigest()


def denied():
    return dict(complete_backup=False, authorized=False, execution_permissions_inherited=False,
                application_verified=False, history_content_reviewed=False, cross_machine_verified=False)


def blob(root, key, expected, stamp):
    # Pin each component; never follow a link or apply Git clean/smudge filters.
    fds = []
    try:
        fd = os.open(root, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW)
        fds.append(fd)
        parts = key.split(b'/')
        require(not set(parts).intersection({b'', b'.', b'..', b'.git'}), 'invalid_tree')
        for part in parts[:-1]:
            fd = os.open(part, os.O_RDONLY | os.O_DIRECTORY | os.O_NOFOLLOW, dir_fd=fd)
            fds.append(fd)
        fd = os.open(parts[-1], os.O_RDONLY | os.O_NOFOLLOW | os.O_NONBLOCK, dir_fd=fd)
        fds.append(fd)

        def stable():
            s = os.fstat(fd)
            require(stat.S_ISREG(s.st_mode) and s.st_nlink == 1 and
                    (s.st_mode, s.st_nlink, s.st_size, s.st_mtime_ns, s.st_ctime_ns, s.st_dev, s.st_ino) == stamp,
                    'concurrent_change')

        stable()
        remaining = stamp[2]
        raw = hashlib.sha256()
        git = hashlib.new('sha1' if len(expected) == 40 else 'sha256')
        git.update(b'blob %d\0' % remaining)
        while remaining:
            block = os.read(fd, min(remaining, 65536))
            require(block, 'short_read')
            raw.update(block)
            git.update(block)
            remaining -= len(block)
        stable()
        require(git.hexdigest().encode() == expected, 'working_bytes_differ')
        return raw.digest()
    finally:
        for fd in reversed(fds):
            os.close(fd)


def check(location, mode, expected=None):
    require(mode in ('preview', 'record', 'compare'), 'mode')
    root = inv._root(location)
    first = inv._snapshot(root)
    branch, head, tree, _, files, ignored = first
    inventory = inv._report(*first)
    reasons = []
    if not head or not branch.startswith(b'refs/heads/') or 'committed_product_records' in inventory['missing']:
        reasons.append('missing_committed_branch_or_product')
    # Legacy transfer CLI strips Unicode whitespace and splits Unicode lines.
    # Reject ambiguous names before proposing that tool, never normalize them.
    try:
        if any(c.isspace() for c in branch.decode('utf-8')):
            reasons.append('unsupported_branch')
    except UnicodeDecodeError:
        reasons.append('unsupported_branch')
    if inventory['git']['dirty_or_uncertain']:
        reasons.append('dirty_or_uncertain')
    local = {b'quality-local', b'dispatch-local'}
    if inventory['risks']['head_risk'] or any(local.intersection(p.lower().split(b'/')) for p in tree):
        reasons.append('unsafe_tracked_entries')
    if (root / '.git/shallow').exists() or (root / '.git/info/grafts').exists():
        reasons.append('partial_history')
    result = dict(denied(), mode=mode, inventory=inventory, blockers=reasons,
                  branch_content_matches=False, ignored_not_in_branch=len(ignored))
    if mode != 'preview':
        if reasons:
            raise inv.Refused(reasons[0])
        require(len(tree) <= 20000 and sum(files[k][2] for k in tree) <= 256 * 1024**2, 'size_limit')
        manifest = hashlib.sha256()
        for key, (bits, oid) in sorted(tree.items()):
            require(bits in (b'100644', b'100755') and len(oid) in (40, 64), 'unsupported_entry')
            manifest.update(key + b'\0' + bits + b'\0' + blob(root, key, oid, files[key]))
        # Connectivity alone does not check the stored data of every blob.
        try:
            inv._git(root, 'fsck', '--full', '--no-dangling', '--no-reflogs', head.decode('ascii'))
        except inv.Refused:
            raise inv.Refused('object_integrity_unverified') from None
        record = dict(schema='migration.branch.v1', head=head.decode('ascii'), branch_digest=digest(branch),
                      manifest=manifest.hexdigest(), entries=len(tree), root_digest=digest(os.fsencode(root)))
        if mode == 'record':
            result['record'] = record
        else:
            require(type(expected) is dict and expected.keys() == record.keys() and type(expected['entries']) is int and
                    isinstance(expected['root_digest'], str) and re.fullmatch('[0-9a-f]{64}', expected['root_digest']), 'invalid_record')
            require(expected['root_digest'] != record['root_digest'], 'same_root')
            require(expected == dict(record, root_digest=expected['root_digest']), 'branch_or_manifest_mismatch')
            require(not ignored, 'unexpected_restored_extras')
            result['branch_content_matches'] = True
    require(first == inv._snapshot(root), 'concurrent_change')
    return result


def handoff(location, request):
    require(type(request) is dict and set(request) == {'kind', 'id', 'root', 'purpose'} and
            request['kind'] == 'migration.preview.v1' and request['purpose'] in ('inventory', 'export', 'restore') and
            request['root'] == location and isinstance(request['id'], str) and
            re.fullmatch('[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}', request['id']),
            'invalid_request')
    result = check(location, 'preview')
    info = result['inventory']
    return dict(kind='migration.summary.v1', id=request['id'], purpose=request['purpose'],
                git=info['git'], categories=info['categories'], risks=info['risks'], blockers=result['blockers'],
                complete_backup=False, authorized=False, executed=False)


def main():
    parser = inv.Parser(description=__doc__, allow_abbrev=False)
    parser.add_argument('mode', choices=('preview', 'record', 'compare', 'handoff'))
    parser.add_argument('--trusted-root', required=True)
    parser.add_argument('--reviewed-content', action='store_true')
    args = parser.parse_args()
    try:
        require(args.reviewed_content == (args.mode in ('record', 'compare')), 'review_required')
        expected = None
        if args.mode in ('compare', 'handoff'):
            raw = sys.stdin.buffer.read(4097)
            require(len(raw) <= 4096, 'invalid_record')
            expected = json.loads(raw)
        result = handoff(args.trusted_root, expected) if args.mode == 'handoff' else check(args.trusted_root, args.mode, expected)
    except inv.Refused as exc:
        result = dict(denied(), error=str(exc))
    except (OSError, ValueError, RuntimeError, subprocess.SubprocessError):
        result = dict(denied(), error='unavailable')
    print(json.dumps(result, sort_keys=True))
    return 2 if 'error' in result else 0


if __name__ == '__main__':
    raise SystemExit(main())
