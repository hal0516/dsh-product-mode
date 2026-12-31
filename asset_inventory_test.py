"""Synthetic-only tests: no commit, no external repository or network."""
import importlib.util
import json
import os
from pathlib import Path
import subprocess
import sys
import tempfile
import unittest
from unittest.mock import patch

SCRIPT = Path(__file__).resolve().with_name('asset-inventory.py')
spec = importlib.util.spec_from_file_location('inventory', SCRIPT)
inv = importlib.util.module_from_spec(spec)
spec.loader.exec_module(inv)


class InventoryTest(unittest.TestCase):
    def setUp(self):
        temp = tempfile.TemporaryDirectory()
        self.addCleanup(temp.cleanup)
        self.base = Path(temp.name).resolve()
        self.root = self.base / 'private-project'
        self.root.mkdir()
        self.env = dict(PATH=os.defpath, HOME=str(self.base), GIT_CONFIG_NOSYSTEM='1')
        self.git('init', '-q', '--template=')
        self.product = self.root / '.product'
        self.product.mkdir()
        for name in ('PRODUCT.md', 'STATUS.md'):
            (self.product / name).write_text('fixture')

    def git(self, *args):
        return subprocess.check_output(['git', *args], cwd=self.root, env=self.env)

    def cli(self, *args):
        return subprocess.run([sys.executable, '-B', str(SCRIPT), *args], cwd=self.base,
                              capture_output=True, env=self.env, text=True)

    def test_preview(self):
        (self.root / '.gitignore').write_text('cache/\n')
        (self.root / 'cache').mkdir()
        (self.root / 'cache/a').touch()
        (self.root / 'my\nphoto.png').touch()
        (self.root / '.env').write_text('do-not-print')
        (self.root / 'alias').symlink_to(self.base, target_is_directory=True)
        self.git('add', '.product')
        before = (self.root / '.git/index').read_bytes()
        result = self.cli('--trusted-root', str(self.root))
        self.assertEqual(result.returncode, 0, result)
        self.assertEqual(result.stderr, '')
        for hidden in ('private-project', 'do-not-print', '.env', 'photo.png', str(self.base)):
            self.assertNotIn(hidden, result.stdout)
        report = json.loads(result.stdout)
        self.assertFalse(report['complete_backup'])
        self.assertIn('committed_baseline', report['missing'])
        self.assertEqual(report['git'], dict(committed=0, staged=2, untracked=4, ignored=1,
                                             worktree_review=0, dirty_or_uncertain=True))
        self.assertEqual(report['risks']['links'], 1)
        self.assertEqual(report['risks']['sensitive'], 1)
        self.assertEqual(report['categories']['attachments']['review'], 1)
        self.assertEqual(report['categories']['product_records']['workspace'], 2)
        self.assertEqual((self.root / '.git/index').read_bytes(), before)

    def test_simulated_head_and_dirty(self):
        self.git('add', '.product')
        real = inv._git
        listing = b''.join(line.replace(b' ', b' blob ', 1).replace(b' 0\t', b'\t', 1) + b'\0'
                           for line in self.git('ls-files', '-sz').split(b'\0')[:-1])

        def baseline(root, *args, **kwargs):
            if args[0] == 'rev-parse':
                return b'a' * 40
            if args[0] == 'ls-tree':
                return listing
            return real(root, *args, **kwargs)

        with patch.object(inv, '_git', baseline):
            clean = inv.inventory(self.root)
            self.assertFalse(clean['git']['dirty_or_uncertain'])
            self.assertEqual(clean['git']['committed'], 2)
            (self.product / 'STATUS.md').write_text('changed!')
            self.assertEqual(inv.inventory(self.root)['git']['worktree_review'], 1)
            self.git('add', '.product')
            self.assertEqual(inv.inventory(self.root)['git']['staged'], 1)

    def test_guardrails(self):
        alias = self.base / 'alias'
        alias.symlink_to(self.root, target_is_directory=True)
        for path in (alias, self.base, Path('.'), self.product, self.root / '..'):
            with self.assertRaises(inv.Refused):
                inv.inventory(path)
        with patch.object(Path, 'home', return_value=self.root):
            with self.assertRaises(inv.Refused):
                inv.inventory(self.root)
        self.assertEqual(self.cli().returncode, 2)
        (self.product / 'STATUS.md').unlink()
        result = self.cli('--trusted-root', str(self.root))
        self.assertEqual(result.returncode, 2)
        self.assertNotIn(str(self.root), result.stdout + result.stderr)
        (self.product / 'STATUS.md').symlink_to(self.product / 'PRODUCT.md')
        with self.assertRaises(inv.Refused):
            inv.inventory(self.root)

    def test_concurrent(self):
        snapshot = inv._snapshot

        def change(root):
            result = snapshot(root)
            (root / 'late').touch()
            return result

        with patch.object(inv, '_snapshot', change):
            with self.assertRaisesRegex(inv.Refused, 'concurrent_change'):
                inv.inventory(self.root)

    def test_no_filter_or_monitor(self):
        self.git('add', '.product')
        self.git('config', 'filter.example.clean', 'touch unexpected; cat')
        self.git('config', 'core.fsmonitor', 'touch unexpected')
        (self.root / '.gitattributes').write_text('* filter=example\n')
        (self.product / 'STATUS.md').write_text('modified')
        inv.inventory(self.root)
        self.assertFalse((self.root / 'unexpected').exists())

    def test_ignore_link_and_nested_git_file(self):
        (self.root / '.gitignore').symlink_to(self.product / 'PRODUCT.md')
        with self.assertRaisesRegex(inv.Refused, 'unsafe_ignore_rule'):
            inv.inventory(self.root)
        (self.root / '.gitignore').unlink()
        child = self.root / 'child'
        child.mkdir()
        (child / '.git').touch()
        with self.assertRaisesRegex(inv.Refused, 'nested_project'):
            inv.inventory(self.root)

    def test_history_risk_even_when_deleted(self):
        tree = {b'.env': (b'100644', b'oid'), b'alias': (b'120000', b'oid')}
        report = inv._report(b'', b'oid', tree, {}, {}, set())
        self.assertEqual(report['risks']['head_risk'], 2)
        self.assertEqual(report['git']['staged'], 2)
        self.assertIn('attached_branch', report['missing'])
        self.assertFalse(report['complete_backup'])


if __name__ == '__main__':
    unittest.main()
