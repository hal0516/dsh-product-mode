// Node 24, POSIX. From the reviewed product root:
// node quality-run.mjs preview 2.5.0 [--timeout-ms 30000] --trust a.test.mjs ...
// node quality-run.mjs run 2.5.0 DIGEST [--timeout-ms 30000] --trust a.test.mjs ...
// --trust includes imports and side effects. Not a sandbox. Keep the tree stable.
import { spawn,execFileSync } from 'node:child_process'
import {fileURLToPath} from 'node:url'
import {withLock,start,finish} from './quality-attempt.mjs'
import { createHash, randomUUID } from 'node:crypto'
import { lstatSync, readFileSync, realpathSync } from 'node:fs'
import { resolve } from 'node:path'
import {projectScope} from './quality-baseline.mjs'

const hash = value => createHash('sha256').update(value).digest('hex')
const now = () => new Date().toISOString()
const fields = ['tests', 'passed', 'failed', 'cancelled', 'skipped', 'todo', 'suites']
const counts = source => Object.fromEntries(fields.map(k => [k, source?.[k] ?? 0]))
const limits = { files: 32, fileBytes: 1048576, outputBytes: 1048576, events: 50000, cases: 2000 }
function check(ok, code) {
  if (!ok) throw new Error(code)
}

function parse([action, version, ...rest]) {
  check(process.versions.node.split('.')[0] === '24' && process.platform !== 'win32', 'runtime')
  check(['preview', 'run'].includes(action) && /^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version), 'usage')
  const confirmation = action === 'run' ? rest.shift() : null
  let timeout = '30000'
  if (rest[0] === '--timeout-ms') {
    rest.shift()
    timeout = rest.shift()
  }
  check(/^[1-9]\d{1,5}$/.test(timeout) && +timeout <= 120000, 'timeout-range')
  let binding=null,sources=[]
  if(rest[0]==='--after'){
    rest.shift()
    const head=rest.shift(),project=rest.shift(),actor=rest.shift()
    check([head,project].every(x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x))&&typeof actor==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(actor),'usage')
    binding={head,project,actor}
    check(rest.shift()==='--sources'&&rest.indexOf('--trust')>0,'sources')
    sources=rest.splice(0,rest.indexOf('--trust'))
  }
  check(rest.shift() === '--trust' && rest.length && rest.length <= limits.files, 'trust-list')
  check(new Set(rest).size === rest.length, 'duplicate')
  for (const file of rest) {
    check(file.length <= 240 && file.endsWith('.test.mjs') && file.split('/').every(
      part => /^[\p{L}\p{N}_][\p{L}\p{N}_ .-]*$/u.test(part) && !part.endsWith(' ')), 'path')
  }
  if(binding)check(rest.every(f=>sources.includes(f))&&sources.filter(f=>f.endsWith('.test.mjs')).length===rest.length,'sources')
  return { action, version, confirmation, timeoutMs: +timeout, files: rest, binding, sources }
}

function snapshot({ version, timeoutMs, files, binding, sources }) {
  const cwd = realpathSync('.')
  const project=binding?projectScope(version,sources):null
  if(project)check(binding.project===project.digest,'source-changed')
  const scope = files.map(file => {
    let path = cwd
    const parts = file.split('/')
    for (const [i, part] of parts.entries()) {
      path = resolve(path, part)
      const stat = lstatSync(path)
      check(i < parts.length - 1 ? stat.isDirectory() : stat.isFile() && stat.nlink===1 && stat.size <= limits.fileBytes, 'unsafe-file')
    }
    check(realpathSync(path) === path, 'path')
    return { id: hash(path), sha256: hash(readFileSync(path)) }
  })
  const data = { version, timeoutMs, node: process.version, root: hash(cwd), runner: hash(readFileSync(new URL(import.meta.url))), scope }
  if(binding){
    check(scope.every(s=>project.files.some(f=>f.id===s.id&&f.sha256===s.sha256)),'source-changed')
    data.binding={...binding,policy:project.policy}
  }
  return { ...data, digest: hash(JSON.stringify(data)) }
}

// Loaded as the child CLI's node:test reporter. Only emit allowlisted data;
// stdout/stderr, test names, diagnostics, locations and errors are not evidence.
export default async function* reporter(stream) {
  let bytes = 0, events = 0, blocked = false
  const cases = [], summaries = []
  for await (const { type, data } of stream) {
    if (type === 'test:stdout' || type === 'test:stderr') bytes += Buffer.byteLength(data.message)
    if (++events > limits.events || bytes > limits.outputBytes || cases.length > limits.cases) {
      yield 'limit\n'
      return
    }
    if (type === 'test:pass' || type === 'test:fail') {
      const status = data.skip !== undefined ? 'skip' : data.todo !== undefined ? 'todo' : type.slice(5)
      if (status !== 'pass') blocked = true
      if (data.entryFile && data.details.type !== 'suite') {
        const file = hash(data.entryFile)
        const id = hash(JSON.stringify([file, data.file, data.line, data.column, data.name, data.testId]))
        cases.push({ file, id, status })
      }
    }
    if (type === 'test:summary') {
      if (data.success !== true) blocked = true
      if (data.file) summaries.push({ file: hash(data.file), counts: counts(data.counts) })
      else yield JSON.stringify({ blocked, cases, summaries, total: counts(data.counts) })
    }
  }
}

function execute({ files, timeoutMs }) {
  return new Promise(resolveResult => {
    const args = ['--test', '--test-concurrency=1', `--test-reporter=${import.meta.url}`, '--', ...files]
    const child = spawn(process.execPath, args, { shell: false, detached: true,
      stdio: ['ignore', 'pipe', 'pipe'], env: { PATH: process.env.PATH ?? '', TZ: 'UTC' } })
    let reason, text = '', size = 0
    function stop(why) {
      reason ??= why
      if (child.pid) {
        try { process.kill(-child.pid, 'SIGKILL') } catch { child.kill('SIGKILL') }
      }
      child.stdout.destroy()
      child.stderr.destroy()
    }
    const interrupt = () => stop('interrupted')
    const timer = setTimeout(() => stop('timeout'), timeoutMs)
    for (const sig of ['SIGTERM', 'SIGINT']) process.on(sig, interrupt)
    child.on('error', () => stop('spawn'))
    child.stderr.on('data', () => stop('runner-error'))
    child.stdout.on('data', chunk => {
      size += chunk.length
      if (size > limits.outputBytes) return stop('limit')
      text += chunk.toString()
      if (text.startsWith('limit')) stop('limit')
    })
    child.on('close', (exitCode, signal) => {
      clearTimeout(timer)
      for (const sig of ['SIGTERM', 'SIGINT']) process.off(sig, interrupt)
      let report
      try { report = JSON.parse(text) } catch { reason ??= 'incomplete' }
      resolveResult({ exitCode, signal, reason, report })
    })
  })
}

export function evaluate(baseline, { exitCode, signal, report, reason }) {
  if (reason || signal) return { status: reason ?? 'interrupted', counts: null }
  const { total, summaries, cases, blocked } = report
  const sum = counts()
  for (const { counts: c } of summaries) for (const key of fields) sum[key] += c[key]
  // Node synthesizes a passing file test even on empty files and exit(0).
  // Only per-file summaries count; never accept that synthetic pass.
  const complete = summaries.length === baseline.scope.length && baseline.scope.every(({ id }) =>
    summaries.some(s => s.file === id && s.counts.tests === cases.filter(c=>c.file===id).length)) &&
    fields.every(key => sum[key] === total[key]) && cases.length===sum.tests &&
    new Set(cases.map(c=>c.id)).size===cases.length
  let status = 'passed'
  if (exitCode !== 0 || sum.failed || total.failed) status = 'failed'
  else if (!complete || sum.cancelled) status = 'incomplete'
  else if (blocked || sum.skipped || sum.todo) status = 'skipped'
  else if (summaries.some(s => !s.counts.tests)) status = 'empty'
  else if (sum.tests !== sum.passed || cases.some(c=>c.status!=='pass')) status = 'incomplete'
  return { status, counts: sum, complete, cases, summaries }
}

async function main() {
  const options = parse(process.argv.slice(2))
  const baseline = snapshot(options)
  if (options.action === 'preview') return {
    status: 'preview', baseline, limits, files: options.files,registersAttemptOnRun:!!options.binding,
    command: ['node', '--test', '--test-concurrency=1', '--test-reporter=<quality-run>', '--', ...options.files],
    warning: 'Trusted code runs with your permissions. Only explicitly listed files are checked; include imports independently.'
  }
  check(options.confirmation === baseline.digest, 'confirmation')
  const runId = randomUUID()
  const {version,binding,sources}=options
  // No process starts until the official attempt has been durably registered.
  const startedAt=binding?withLock(version,()=>{
    const inspect=fileURLToPath(new URL('./quality-store.mjs',import.meta.url))
    const state=JSON.parse(execFileSync(process.execPath,[inspect,'baseline','--sources',...sources],{
      input:JSON.stringify({root:process.cwd(),version}),stdio:['pipe','pipe','pipe'],timeout:10000}))
    check(state.head===binding.head&&!state.planChanged&&state.baseline===binding.project,'attempt-conflict')
    const at=now()
    start(version,{runId,startedAt:at,baseline})
    return at
  }):now()
  const result = await execute(options)
  const evidence = evaluate(baseline, result)
  try {
    if (snapshot(options).digest !== baseline.digest) evidence.status = 'changed'
  } catch { evidence.status = 'changed' }
  const report={ runId, baseline, startedAt, endedAt: now(), exitCode: result.exitCode, signal: result.signal, ...evidence }
  if(binding)withLock(version,()=>finish(version,report))
  return report
}

// Earlier Node 24 minors lack import.meta.main: never silently exit zero.
if (import.meta.main ?? (process.argv[1] && realpathSync(process.argv[1]) === import.meta.filename)) {
  try {
    const output = await main()
    process.exitCode = ['preview', 'passed'].includes(output.status) ? 0 : 1
    console.log(JSON.stringify(output))
  } catch (error) {
    process.exitCode = 2
    const known = ['runtime', 'usage', 'timeout-range', 'trust-list', 'duplicate', 'path', 'unsafe-file', 'confirmation','sources','source-changed','SOURCES','SOURCE_CHANGED']
    known.push('attempt-conflict','ATTEMPT_BUSY','ATTEMPT_SUPERSEDED','ATTEMPT_HISTORY','ATTEMPT_LIMIT','ATTEMPT_PATH')
    console.log(JSON.stringify({ status: 'rejected', reason: known.includes(error.message) ? error.message : 'unavailable' }))
  }
}
