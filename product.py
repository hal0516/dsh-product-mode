"""Portable product handoff. Requires Python 3.8+ and Git."""
import argparse
from pathlib import Path
import subprocess


def git(root, *args):
    return subprocess.check_output(['git', '-C', str(root), *args]).decode('utf8').strip()


def check(root):
    if Path(git(root, 'rev-parse', '--show-toplevel')).resolve() != root:
        raise SystemExit('请选择产品 Git 仓库根目录')
    for name in ('.product/PRODUCT.md', '.product/STATUS.md'):
        git(root, 'cat-file', '-e', 'HEAD:' + name)
    if git(root, 'status', '--porcelain', '-uall', '--ignore-submodules=none'):
        raise SystemExit('存在未提交或未跟踪的改动，请先检查并保存。')
    return git(root, 'rev-parse', 'HEAD')


def main():
    parser = argparse.ArgumentParser(description='导出或恢复当前产品分支及其历史')
    parser.add_argument('action', choices=['export', 'import'])
    parser.add_argument('source', type=Path)
    parser.add_argument('target', type=Path)
    args = parser.parse_args()
    src = args.source.resolve(strict=True)
    dst = args.target.absolute()
    if dst.exists() or dst.is_symlink():
        parser.error('目标已存在，请指定新路径')
    if args.action == 'export':
        if src in dst.resolve().parents:
            parser.error('请将产品包保存到仓库外')
        commit = check(src)
        branch = git(src, 'symbolic-ref', 'HEAD')
        with dst.open('xb') as out:
            subprocess.run(['git', '-C', str(src), 'bundle', 'create', '-', 'HEAD', branch], stdout=out, check=True)
        git(src, 'bundle', 'verify', str(dst))
        if check(src) != commit or git(src, 'bundle', 'list-heads', str(dst), 'HEAD') != commit + ' HEAD':
            raise SystemExit('导出过程中版本变化，勿使用此包。')
    else:
        if not src.is_file():
            parser.error('请选择可信的本地 Git bundle 文件')
        dst.mkdir()
        git(dst, 'init', '-q')
        git(dst, 'bundle', 'verify', str(src))
        refs = dict(line.split(' ', 1)[::-1] for line in git(dst, 'bundle', 'list-heads', str(src)).splitlines())
        branches = [r for r in refs if r.startswith('refs/heads/') and refs[r] == refs.get('HEAD')]
        if len(branches) != 1:
            parser.error('无法确定产品分支')
        ref = branches[0]
        git(dst, 'check-ref-format', ref)
        git(dst, 'fetch', '--no-tags', str(src), ref)
        git(dst, 'checkout', '-b', ref[len('refs/heads/'):], 'FETCH_HEAD')
        commit = check(dst)
        if commit != refs['HEAD']:
            raise SystemExit('版本不一致，恢复失败')
    print('完成', dst, commit)


if __name__ == '__main__':
    try:
        main()
    except (OSError, subprocess.CalledProcessError) as exc:
        raise SystemExit('操作失败，请勿使用未完成的输出：' + str(exc))
