import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {basename,dirname,join} from 'node:path'
import {tmpdir} from 'node:os'
import {spawnSync} from 'node:child_process'
import {createHash,randomUUID} from 'node:crypto'
import {withLock,latest,start,finish,attemptHistory} from './quality-attempt.mjs'

const v='2.5.0',locked=fn=>withLock(v,fn)
const value=()=>({runId:randomUUID(),startedAt:new Date().toISOString(),baseline:{digest:'a'.repeat(64),binding:{head:'b'.repeat(64),project:'c'.repeat(64)}}})
function project(t){
  const cwd=process.cwd(),parent=fs.realpathSync(tmpdir()),root=fs.mkdtempSync(join(parent,'attempt-unit-'))
  t.after(()=>{
    process.chdir(cwd)
    assert.equal(fs.realpathSync(root),root);assert.equal(dirname(root),parent);assert.match(basename(root),/^attempt-unit-\w{6}$/)
    fs.rmSync(root,{recursive:true})
  })
  process.chdir(root)
  const version='.product/iterations/v'+v
  fs.mkdirSync(version,{recursive:true})
  return version+'/attempt-local'
}
test('PM-29 pending start supersedes previous reports, digest binds exact completion',t=>{
  const dir=project(t),a=value(),b=value()
  assert.equal(latest(v),null);assert.equal(fs.existsSync(dir),false)
  assert.throws(()=>start(v,a),/ATTEMPT_LOCK/)
  const first=locked(()=>start(v,a))
  assert.deepEqual(latest(v),first);assert.equal(first.status,'running');assert.equal(first.reportHash,null)
  locked(()=>start(v,b))
  const report={...b,status:'failed',details:'private test name'}
  locked(()=>{
    assert.throws(()=>finish(v,{...a,status:'passed'}),/SUPERSEDED/)
    assert.throws(()=>finish(v,{...report,baseline:{...b.baseline,digest:'f'.repeat(64)}}),/SUPERSEDED/)
    assert.equal(latest(v).runId,b.runId)
    finish(v,report)
  })
  const out=latest(v)
  assert.equal(out.status,'failed');assert.equal(out.reportHash,createHash('sha256').update(JSON.stringify(report)).digest('hex'))
  assert.doesNotMatch(fs.readFileSync(dir+'/000003.json','utf8'),/private test name/)
  assert.throws(()=>locked(()=>finish(v,report)),/SUPERSEDED/)
  assert.throws(()=>locked(()=>start(v,a)),/HISTORY/)
  const c=value();locked(()=>start(v,c));locked(()=>finish(v,{...c,status:'timeout'}))
  assert.equal(latest(v).status,'timeout')
  assert.deepEqual(attemptHistory(v).runs.map(r=>[r.runId,r.status]),[[a.runId,'running'],[b.runId,'failed'],[c.runId,'timeout']])
})
test('PM-29 interprocess lock, exception cleanup and abandoned lock fail closed',t=>{
  const dir=project(t),module=new URL('./quality-attempt.mjs',import.meta.url).href
  const child=body=>spawnSync(process.execPath,['--input-type=module','-e',`import {withLock,latest} from ${JSON.stringify(module)};${body}`],{encoding:'utf8',timeout:5000})
  locked(()=>{
    for(const s of [`withLock('${v}',()=>{})`,`latest('${v}')`]){
      const r=child(s);assert.equal(r.status,1);assert.match(r.stderr,/ATTEMPT_BUSY/)
    }
  })
  assert.throws(()=>locked(()=>{throw Error('stop')}),/stop/)
  assert.equal(latest(v),null)
  assert.equal(child(`withLock('${v}',()=>process.exit(3))`).status,3)
  assert.equal(fs.existsSync(dir+'/.lock'),true)
  assert.throws(()=>latest(v),/BUSY/);assert.throws(()=>locked(()=>start(v,value())),/BUSY/)
})
test('PM-29 reject malformed rows, overlong rows, changed checksum and hard links',t=>{
  const dir=project(t),file=dir+'/000001.json'
  locked(()=>start(v,value()))
  const data=fs.readFileSync(file,'utf8')
  for(const text of ['',data.trimEnd(),data.replace('running','skipped'),data.replace(/"checksum":"\w+"/,'"checksum":"bad"'),' '.repeat(1025)]){
    fs.writeFileSync(file,text)
    assert.throws(()=>latest(v),/HISTORY/);assert.throws(()=>locked(()=>start(v,value())),/HISTORY/)
  }
  fs.writeFileSync(file,data);fs.linkSync(file,'extra');assert.throws(()=>latest(v),/HISTORY/)
})
test('PM-29 reject path traversal and symlinked attempt directory',t=>{
  const dir=project(t)
  assert.throws(()=>latest('../2.5.0'),/PATH/)
  fs.mkdirSync('other');fs.symlinkSync(fs.realpathSync('other'),dir)
  assert.throws(()=>latest(v),/PATH/);assert.throws(()=>locked(()=>start(v,value())),/PATH/)
  assert.deepEqual(fs.readdirSync('other'),[])
})
for(const extra of ['000003.json','pending'])test('PM-29 fail closed on unexpected '+extra,t=>{
  const dir=project(t)
  locked(()=>start(v,value()));fs.writeFileSync(dir+'/'+extra,'{}')
  assert.throws(()=>latest(v),/HISTORY/)
})
