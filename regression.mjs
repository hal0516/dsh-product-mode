// Developer-only regression for this trusted checkout. Does not invoke the GUI.
import {spawnSync} from 'node:child_process'
import {realpathSync,readFileSync} from 'node:fs'
import {fileURLToPath} from 'node:url'
import {evaluate} from './quality-run.mjs'
import {planIds} from './quality-baseline.mjs'
import {createHash} from 'node:crypto'
import assert from 'node:assert/strict'
import vm from 'node:vm'
const cwd=realpathSync(fileURLToPath(new URL('.',import.meta.url)))
assert.equal(process.cwd(),cwd,'Run from the Product Mode development root')
const suites=['board.test.mjs','board-cli.test.mjs','dispatch.test.mjs','team-pilot/summary.test.mjs','monitor.test.mjs','run-reader.test.mjs','quality.test.mjs','quality-run.test.mjs','quality-stats.test.mjs','quality-report.test.mjs','quality-store.test.mjs','route-advice.test.mjs','release-check.test.mjs']
suites.push('v27-rules.test.mjs','feedback-review.test.mjs')
suites.push('bundle-install.test.mjs')
const read=f=>readFileSync(f,'utf8')
const client=()=>createHash('sha256').update(readFileSync('dashboard/client.js')).digest('hex')
const original=client()
function run(...args){
  const proc=spawnSync(process.execPath,args,{cwd,encoding:'utf8',timeout:args[0]==='--test'?120000:135000,maxBuffer:3*1024*1024})
  if(proc.error)throw proc.error
  if(proc.status!==0){
    let failure={}
    try{const r=JSON.parse(proc.stdout);failure={status:r.status,reason:r.reason,counts:r.counts,failed:r.cases?.filter(c=>c.status!=='pass').map(c=>c.id)}}catch{}
    throw Error(`Regression failed (${args[0]}, exit ${proc.status}): ${JSON.stringify(failure)}`)
  }
  return proc.stdout
}
run('--check','dashboard/client.js')
const {requirements,parseStatus}=vm.runInNewContext(read('overview.js')+';({requirements,parseStatus})')
const plans=[]
for(let minor=4;minor<=8;minor++){
  const version=`2.${minor}.0`,source=read(`.product/iterations/v${version}/PLAN.md`),rows=requirements(source)
  assert.ok(rows.length>0&&rows.every(r=>!r.conflict&&r.operation&&r.expected))
  assert.deepEqual(planIds(source),Array.from(rows,r=>r.id).sort(),version)
  plans.push({version,requirements:rows.length,signoff:parseStatus(source).signoff})
}
// test.mjs also contains three obsolete simulated-UI tests. Only select named non-UI tests.
const legacy=run('--test','--test-reporter=spec','--test-skip-pattern=PM-02 refresh|PM-03 stale|built factory','test.mjs')
const metric=k=>Number(legacy.match(new RegExp(`^ℹ ${k} (\\d+)`,'m'))?.[1])
assert.ok(metric('pass')>=14&&metric('pass')===metric('tests')&&metric('skipped')===0&&metric('fail')===0,'legacy test coverage incomplete')
// Independent, unarchived developer runs. Keep the timeout and every suite.
const groups=[['board-cli.test.mjs'],suites.filter(f=>f.startsWith('quality')),suites.filter(f=>f!=='board-cli.test.mjs'&&!f.startsWith('quality'))]
assert.deepEqual(groups.flat().sort(),[...suites].sort())
const ids=new Set(),runs=[]
const preview=files=>{
  const r=JSON.parse(run('quality-run.mjs','preview','2.5.0','--timeout-ms','120000','--trust',...files))
  assert.equal(r.status,'preview');assert.deepEqual(r.files,files);return r.baseline
}
const plansToRun=groups.map(preview)
// Only this development suite is sharded. Require a one-to-one partition of
// its static top-level tests. A filtered run can NEVER be archived as evidence.
function boardShards(file,baseline){
  const source=read(file),names=Array.from(source.matchAll(/^test\('([^'\n]+)'/gm),m=>m[1])
  assert.equal(names.length,38);assert.equal(new Set(names).size,names.length)
  assert.equal(source.match(/^test\(/gm).length,names.length)
  const reporter=new URL('quality-run.mjs',import.meta.url).href
  for(let i=0;i<names.length;i+=6){
    const start=Date.now(),slice=names.slice(i,i+6)
    const pattern='^(?:'+slice.map(s=>s.replace(/[.*+?^${}()|[\]\\]/g,'\\$&')).join('|')+')$'
    const report=JSON.parse(run('--test','--test-name-pattern='+pattern,'--test-reporter='+reporter,'--',file))
    const evidence=evaluate(baseline,{exitCode:0,signal:null,report})
    assert.equal(evidence.status,'passed');assert.equal(evidence.complete,true)
    assert.equal(evidence.counts.passed,slice.length)
    const before=ids.size
    for(const row of report.cases)ids.add(row.id)
    assert.equal(ids.size-before,slice.length)
    const ms=Date.now()-start
    console.error('Board cases',i+1,'to',i+slice.length,'passed in',ms,'ms')
    runs.push({developmentShard:i/6+1,baseline:baseline.digest,passed:slice.length,ms})
  }
}
for(const [i,files] of groups.entries()){
  const start=Date.now(),baseline=plansToRun[i]
  if(i===0){boardShards(files[0],baseline);continue}
  console.error('Running',files.join(', '))
  const r=JSON.parse(run('quality-run.mjs','run','2.5.0',baseline.digest,'--timeout-ms','120000','--trust',...files))
  assert.equal(r.status,'passed');assert.equal(r.complete,true);assert.deepEqual(r.baseline,baseline)
  const before=ids.size
  for(const c of r.cases)ids.add(c.id)
  assert.equal(r.counts.passed,ids.size-before)
  runs.push({run:r.runId,baseline:baseline.digest,passed:r.counts.passed,ms:Date.now()-start})
  console.error('Passed',r.counts.passed,'in',runs.at(-1).ms,'ms')
}
assert.deepEqual(groups.map(preview),plansToRun)
assert.equal(client(),original)
console.log(JSON.stringify({scope:'non-ui only',client:original,plans,legacy:metric('pass'),structured:ids.size,passed:metric('pass')+ids.size,runs,signoffGranted:false},null,2))
