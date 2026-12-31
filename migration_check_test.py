"""Exercise the existing transfer CLI without committing or exporting real work."""
from base64 import b64decode
import hashlib
import json
import os
from pathlib import Path
import shutil
import subprocess
import sys
import tempfile
import unittest

# Fixed synthetic Git bundle, branch fixture, one history node, five files.
# No shell hooks or external history. Only app.py (print(6 * 7)) is run after
# checking its exact bytes. The fixture is data, not a source of commands.
VECTOR = b64decode('IyB2MiBnaXQgYnVuZGxlCjU0ZWYxZmQyMGJiMmU5NDUzYTY4YjAyMjBjNTUwNDRkNzZjZjY0NDAgSEVBRAo1NGVmMWZkMjBiYjJlOTQ1M2E2OGIwMjIwYzU1MDQ0ZDc2Y2Y2NDQwIHJlZnMvaGVhZHMvZml4dHVyZQoKUEFDSwAAAAIAAAAJtAF4nFNWCK7MK8lILclMVkjLrCgpLUrlAgBJngcwsAF4nAtJLEpPLbFSSMusKCktSuUCADKzBdOrBHicMzQwMDMxUQgI8ncJdQ7Ry01hqLmnycj7IVvL74iOnMal0PAPUqtkDCGqgkMcQ0KDQYpmR/WfynQ5XCq5R+u0bPO8iFXnNuwCAHwqGv84eJxLrUjMLchJ5QIADrcC96QCeJwzNDAwMzFRyEzOz9MrqShhMF7p0S1W5zxxbdL0hU/swr6/6dL0AwDdRQ5BNXic00vNK+MCAAS/AYI9eJwrKMrMK9EwU9BSMNfkAgAdxQNgrAh4nDM0MDAzMVHQS88syUzPyy9KZfDx3Fvx8UK/9oH5C/Y2Tnxrsf3O08cmBkCgoFdQlJ9SmlzCELo4jWfyTNcVs6/eSjykZchaKr20xRBiUGJBgV5BJcOOf8V2e95fO/TeLlHwbkzh0gjnxQ8hhiQWF6eWFDNI/XCf9ybv7stvVvr/nrju9nUpYNQCADgWPK6cC3icnYtBCsIwFAX3OcXfC5LY5NeAiCsv4Ali8kIDTSvxt9Tbi4gXcBbDbEYaQD0fYY3N2nl4JPb37Aw7pw+hs8b3ybFn7qDCIsPc6Fo2WRrolL9xwRbqY8S+TGsYSzqT0T9o97GKc61FBH/N6vaaZICUSIKn0Iooc1NvTEg6xBCskibLbz7D4EC9HYsPdbWFw7Of')
HERE = Path(__file__).resolve().parent


class Transfer(unittest.TestCase):
    def setUp(self):
        self.parent = Path(tempfile.gettempdir()).resolve()
        self.base = Path(tempfile.mkdtemp(prefix='pm26-round-', dir=self.parent))
        self.addCleanup(self.cleanup)
        self.seed, self.source, self.archive, self.restore = [self.base / p for p in ('seed.bundle', 'source', 'archive.bundle', 'restored')]
        self.seed.write_bytes(VECTOR)
        self.env = dict(PATH=os.defpath, GIT_CONFIG_NOSYSTEM='1', GIT_CONFIG_GLOBAL=os.devnull,
                        XDG_CONFIG_HOME=os.devnull, GIT_ALLOW_PROTOCOL='file', GIT_TERMINAL_PROMPT='0', LC_ALL='C.UTF-8')
        self.transfer('import', self.seed, self.source)

    def cleanup(self):
        self.assertEqual(self.base.resolve(strict=True), self.base)
        self.assertEqual(self.base.parent, self.parent)
        self.assertRegex(self.base.name, r'^pm26-round-[\w-]{8}$')
        shutil.rmtree(self.base)

    def proc(self, *args, data=None):
        return subprocess.run(args, input=data or b'', cwd=self.base, env=self.env, timeout=15, capture_output=True)

    def transfer(self, action, source, target, ok=True):
        p = self.proc(sys.executable, '-IB', HERE / 'product.py', action, source, target)
        self.assertEqual(p.returncode == 0, ok, p.stderr)
        self.assertEqual('完成' in p.stdout.decode(), ok)

    def inspect(self, mode, root, expected=None, error=None, reviewed=True):
        flags = ['--reviewed-content'] if mode != 'preview' and reviewed else []
        p = self.proc(sys.executable, '-IB', HERE / 'migration-check.py', mode, '--trusted-root', root, *flags,
                      data=json.dumps(expected).encode())
        self.assertEqual(p.returncode, 2 if error else 0, (p.stdout, p.stderr))
        self.assertEqual(p.stderr, b'')
        self.assertNotIn(os.fsencode(self.base), p.stdout)
        self.assertNotIn(b'NOT_FOR_REPORT', p.stdout)
        result = json.loads(p.stdout)
        self.assertEqual(result.get('error'), error)
        for key in ('complete_backup', 'authorized', 'execution_permissions_inherited', 'cross_machine_verified', 'application_verified'):
            self.assertIs(result[key], False)
        return result

    def test_round_trip_with_ignored_file_and_rollback(self):
        private = self.source / '.env'
        private.write_text('NOT_FOR_REPORT')
        preview = self.inspect('preview', self.source)
        self.assertEqual(preview['ignored_not_in_branch'], 1)
        self.assertEqual(preview['inventory']['categories']['attachments']['head'], 1)
        self.assertEqual(preview['inventory']['categories']['product_records']['head'], 2)
        record = self.inspect('record', self.source)['record']
        self.assertEqual(record['entries'], 5)
        self.assertEqual(record['branch_digest'], hashlib.sha256(b'refs/heads/fixture').hexdigest())
        self.transfer('export', self.source, self.archive)
        self.transfer('import', self.archive, self.restore)
        self.assertFalse((self.restore / '.env').exists())
        self.assertTrue(self.inspect('compare', self.restore, record)['branch_content_matches'])
        for root in (self.restore, self.source):
            app = root / 'app.py'
            self.assertEqual(app.read_bytes(), b'print(6 * 7)\n')
            p = self.proc(sys.executable, '-IB', app)
            self.assertEqual((p.returncode, p.stdout), (0, b'42\n'))
        self.assertEqual(private.read_text(), 'NOT_FOR_REPORT')
        self.assertEqual(self.inspect('record', self.source)['record'], record)

    def test_panel_request_to_real_metadata_and_back(self):
        # Pure data contract only. No React or browser emulation.
        node = shutil.which('node')
        self.assertTrue(node)
        script = """
const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict')
const {migrationIntent,migrationSummary}=vm.runInNewContext(fs.readFileSync(process.argv[1],'utf8')+
  ';({migrationIntent,migrationSummary})',{boardLabels:{},crypto:globalThis.crypto})
const {root,purpose,request,report}=JSON.parse(fs.readFileSync(0,'utf8'))
if(!report){
  assert.throws(()=>migrationIntent(root+'/../other',purpose))
  assert.throws(()=>migrationIntent(root,'run'))
  console.log(JSON.stringify(migrationIntent(root,purpose)))
}else{
  const show=v=>migrationSummary(request,JSON.stringify(v))
  assert.equal(show(report).git.committed,5)
  assert.throws(()=>show({error:'refused'}),/REFUSED/)
  assert.throws(()=>show({...report,id:'other'}),/STALE/)
  for(const invalid of [{id:'other'},{authorized:true},{executed:true},{complete_backup:true},
    {command:'write'},{git:{...report.git,committed:0}},{categories:{}},{blockers:['run']}])
    assert.throws(()=>show({...report,...invalid}))
}
"""
        def panel(data):
            p = self.proc(node, '-e', script, HERE / 'migration-view.js', data=json.dumps(data).encode())
            self.assertEqual(p.returncode, 0, p.stderr)
            return json.loads(p.stdout) if p.stdout else None

        def receive(data, code=0):
            p = self.proc(sys.executable, '-IB', HERE / 'migration-check.py', 'handoff', '--trusted-root', self.source,
                          data=json.dumps(data).encode())
            self.assertEqual(p.returncode, code, p.stderr)
            self.assertNotIn(os.fsencode(self.base), p.stdout)
            return json.loads(p.stdout)

        before = sorted(self.source.rglob('*'))
        for purpose in ('inventory', 'export', 'restore'):
            request = panel(dict(root=str(self.source), purpose=purpose))
            report = receive(request)
            self.assertFalse(report['executed'])
            self.assertEqual(report['purpose'], purpose)
            panel(dict(request=request, report=report))
        for bad in (dict(root=str(self.restore)), dict(command='export'), dict(purpose='run')):
            self.assertEqual(receive({**request, **bad}, 2)['error'], 'invalid_request')
        self.assertEqual(sorted(self.source.rglob('*')), before)

    def test_no_overwrite(self):
        self.archive.write_bytes(b'original')
        self.transfer('export', self.source, self.archive, False)
        self.assertEqual(self.archive.read_bytes(), b'original')
        self.transfer('import', self.seed, self.source, False)
        self.restore.symlink_to(self.base / 'does-not-exist')
        self.transfer('import', self.seed, self.restore, False)
        self.assertTrue(self.restore.is_symlink())
        self.assertEqual(self.seed.read_bytes(), VECTOR)

    def test_corrupt_object_even_with_correct_working_bytes(self):
        expected = self.inspect('record', self.source)['record']
        self.transfer('import', self.seed, self.restore)
        oid = self.proc('git', '-C', self.restore, 'rev-parse', 'HEAD:app.py').stdout.strip().decode()
        self.assertRegex(oid, '^[0-9a-f]{40}$')
        loose = self.restore / '.git/objects' / oid[:2] / oid[2:]
        loose.parent.mkdir(exist_ok=True)
        loose.write_bytes(b'corrupt test fixture')
        self.assertEqual((self.restore / 'app.py').read_bytes(), b'print(6 * 7)\n')
        self.inspect('compare', self.restore, expected, 'object_integrity_unverified')

    def test_ambiguous_branch_and_hidden_edits(self):
        p = self.proc('git', '-C', self.source, 'checkout', '-b', 'fixture\u00a0')
        self.assertEqual(p.returncode, 0, p.stderr)
        self.inspect('record', self.source, error='unsupported_branch')
        self.assertEqual(self.proc('git', '-C', self.source, 'checkout', 'fixture').returncode, 0)
        self.assertEqual(self.proc('git', '-C', self.source, 'update-index', '--assume-unchanged', 'app.py').returncode, 0)
        (self.source / 'app.py').write_text('changed')
        self.inspect('record', self.source, error='dirty_or_uncertain')

    def test_truncated_package_preserves_failure_and_source(self):
        record = self.inspect('record', self.source)['record']
        self.archive.write_bytes(VECTOR[:-30])
        self.transfer('import', self.archive, self.restore, False)
        self.assertTrue(self.restore.is_dir())
        self.assertFalse((self.restore / 'app.py').exists())
        self.transfer('import', self.seed, self.restore, False)
        self.assertEqual(self.inspect('record', self.source)['record'], record)

    def test_dirty_untracked_and_wrong_scope(self):
        self.inspect('record', self.source, reviewed=False, error='review_required')
        self.transfer('export', self.source, self.source / 'nested.bundle', False)
        (self.source / 'app.py').write_text('NOT_FOR_REPORT')
        (self.source / 'extra').write_text('new')
        self.inspect('record', self.source, error='dirty_or_uncertain')
        self.transfer('export', self.source, self.archive, False)
        self.assertFalse(self.archive.exists())

    def test_same_root_wrong_branch_manifest_and_ignored_extras(self):
        record = self.inspect('record', self.source)['record']
        self.inspect('compare', self.source, record, 'same_root')
        self.transfer('import', self.seed, self.restore)
        for field in ('manifest', 'branch_digest', 'head'):
            self.inspect('compare', self.restore, {**record, field:'bad'}, 'branch_or_manifest_mismatch')
        self.inspect('compare', self.restore, {**record, 'approved':True}, 'invalid_record')
        (self.restore / '.env').write_text('NOT_FOR_REPORT')
        self.inspect('compare', self.restore, record, 'unexpected_restored_extras')


if __name__ == '__main__':
    unittest.main()
