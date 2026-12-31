import test from 'node:test'
import assert from 'node:assert/strict'
import { spawn, spawnSync } from 'node:child_process'
import { once } from 'node:events'
import { watch } from 'node:fs'
import { mkdirSync, mkdtempSync, realpathSync, readdirSync, rmSync, symlinkSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { evaluate } from './quality-run.mjs'

test('aggregate success cannot hide duplicate cases or missing file results',()=>{
  const baseline={scope:[{id:'a'},{id:'b'}]}
  const count=n=>({tests:n,passed:n,failed:0,cancelled:0,skipped:0,todo:0,suites:0})
  const report={summaries:['a','b'].map(file=>({file,counts:count(1)})),total:count(2),blocked:false}
  const verdict=(file,id)=>evaluate(baseline,{exitCode:0,report:{...report,cases:[{file:'a',id:'x',status:'pass'},{file,id,status:'pass'}]}}).status
  assert.equal(verdict('b','y'),'passed');assert.equal(verdict('a','y'),'incomplete');assert.equal(verdict('b','x'),'incomplete')
})

const cli = fileURLToPath(new URL('quality-run.mjs', import.meta.url))
const valid = `import test from 'node:test'; test('SECRET',()=>console.log('SECRET'))`
function setup(t) {
  const parent = realpathSync(tmpdir())
  const cwd = mkdtempSync(join(parent, 'pm29-suite-'))
  t.after(() => {
    assert.equal(dirname(cwd), parent)
    assert.equal(realpathSync(cwd), cwd)
    assert.ok(cwd.startsWith(join(parent, 'pm29-suite-')))
    rmSync(cwd, { recursive: true })
  })
  function call(expected, ...args) {
    const proc = spawnSync(process.execPath, [cli, ...args], { cwd, encoding: 'utf8', timeout: 10000,
      env: { PATH: process.env.PATH } })
    assert.equal(proc.status, expected, `${proc.error || ''} ${proc.stderr} ${proc.stdout}`)
    assert.equal(proc.stderr, '')
    assert.ok(!proc.stdout.includes(cwd) && !proc.stdout.includes('SECRET'))
    return JSON.parse(proc.stdout)
  }
  const put = (name, code) => writeFileSync(join(cwd, name), code)
  const preview = (...args) => call(0, 'preview', '2.5.0', ...args).baseline.digest
  function run(expected, ...args) {
    return call(expected, 'run', '2.5.0', preview(...args), ...args)
  }
  return { put, call, preview, run, cwd }
}

test('only explicit reviewed files run; evidence omits logs, names, absolute paths', t => {
  const { put, cwd, run } = setup(t)
  mkdirSync(join(cwd, '目录'))
  put('目录/a b.test.mjs', valid)
  put('b.test.mjs', `import {describe,it} from 'node:test';describe('SECRET',()=>it('ok',()=>{}))`)
  put('other.test.mjs', `throw Error('not selected')`)
  put('package.json', JSON.stringify({ scripts: { test: 'exit 1' } }))
  const before = readdirSync(cwd)
  const out = run(0, '--trust', '目录/a b.test.mjs', 'b.test.mjs')
  assert.equal(out.status, 'passed')
  assert.equal(out.counts.passed, 2)
  assert.equal(out.summaries.length, 2)
  assert.equal(out.cases.length, 2)
  assert.equal(out.exitCode, 0)
  assert.ok(Date.parse(out.startedAt) <= Date.parse(out.endedAt))
  assert.deepEqual(readdirSync(cwd), before)
})

test('reject invalid scope, links, flags, unconfirmed or changed plan before execution', t => {
  const { put, cwd, call, preview } = setup(t)
  const file = 'a.test.mjs'
  put(file, `import fs from 'node:fs';fs.writeFileSync('ran','')`)
  symlinkSync(file, join(cwd, 'alias.test.mjs'))
  symlinkSync('.', join(cwd, 'alias'))
  for (const name of [join(cwd,file), '../a.test.mjs', 'a/../a.test.mjs', 'a\\b.test.mjs', 'alias.test.mjs',
    'alias/a.test.mjs', '*.test.mjs', 'a\n.test.mjs', 'a\x7f.test.mjs', '--x.test.mjs', '--extra', 'a.mjs']) {
    call(2, 'preview', '2.5.0', '--trust', name)
  }
  for (const args of [[], [file], ['--trust'], ['--trust', file, file], ['--extra','--trust',file]]) {
    call(2, 'preview', '2.5.0', ...args)
  }
  const digest = preview('--trust', file)
  const other = setup(t)
  other.put(file, `import fs from 'node:fs';fs.writeFileSync('ran','')`)
  other.call(2, 'run', '2.5.0', digest, '--trust', file)
  assert.ok(!readdirSync(other.cwd).includes('ran'))
  call(2, 'run', '2.5.0', '--trust', file)
  call(2, 'run', '2.5.1', digest, '--trust', file)
  call(2, 'run', '2.5.0', digest, '--timeout-ms', '500', '--trust', file)
  put(file, `import fs from 'node:fs';fs.writeFileSync('ran','changed')`)
  call(2, 'run', '2.5.0', digest, '--trust', file)
  assert.ok(!readdirSync(cwd).includes('ran'))
})

test('synthetic pass, partial runs, skipped, failed, interrupted and oversized output cannot pass', t => {
  const { put, run } = setup(t)
  put('empty.test.mjs', '')
  const empty = run(1, '--trust', 'empty.test.mjs')
  assert.equal(empty.counts.tests, 0)
  assert.equal(empty.complete, false)
  put('ok.test.mjs', valid)
  for (const [source, status] of [
    ['', 'incomplete'], ['process.exit(0)', 'incomplete'], ['console.log("# pass 1")', 'incomplete'],
    ['test.skip("SECRET",()=>{})', 'skipped'], ['test.todo("SECRET")', 'skipped'],
    ['test("SECRET",()=>{throw Error("SECRET")})', 'failed'], ['process.kill(process.pid)', 'failed'],
    ['test("ok",()=>console.log("X".repeat(1200000)))', 'limit'],
    [`import fs from 'node:fs'; fs.writeFileSync('bad.test.mjs','');test('ok',()=>{})`, 'changed']
  ]) {
    put('bad.test.mjs', `import test from 'node:test';${source}`)
    const out = run(1, '--trust', 'ok.test.mjs', 'bad.test.mjs')
    assert.equal(out.status, status, JSON.stringify(out))
    if (source.includes('throw Error')) assert.equal(out.counts.failed, 1)
  }
  put('bad.test.mjs', 'setInterval(()=>{},500)')
  assert.equal(run(1, '--timeout-ms', '300', '--trust', 'bad.test.mjs').status, 'timeout')
})

test('SIGINT after fixture starts yields interrupted evidence', async t => {
  const { put, preview, cwd } = setup(t)
  put('wait.test.mjs', `import fs from 'node:fs';fs.writeFileSync('ready','');setInterval(()=>{},500)`)
  const args = ['--timeout-ms', '4000', '--trust', 'wait.test.mjs']
  const digest = preview(...args)
  const watcher = watch(cwd, (_, file) => {
    if (file === 'ready') {
      watcher.close()
      child.kill('SIGINT')
    }
  })
  t.after(() => watcher.close())
  const child = spawn(process.execPath, [cli, 'run', '2.5.0', digest, ...args], { cwd, env: { PATH: process.env.PATH } })
  let text = ''
  child.stdout.on('data', chunk => { text += chunk })
  assert.deepEqual(await once(child, 'close'), [1, null])
  assert.equal(JSON.parse(text).status, 'interrupted')
})
