import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {tmpdir} from 'node:os'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {pins,preflight} from './release-check.mjs'
const source=path.dirname(fileURLToPath(import.meta.url)),host='0.4.0-rc.2'
const {join}=path
function fixture(t,skip=''){
  const parent=fs.realpathSync(tmpdir()),base=fs.mkdtempSync(join(parent,'pm26-check-'))
  t.after(()=>{
    assert.equal(fs.realpathSync(base),base);assert.equal(path.dirname(base),parent)
    assert.match(path.basename(base),/^pm26-check-[a-zA-Z0-9]{6}$/)
    fs.rmSync(base,{recursive:true})
  })
  const copy=join(base,'runtime'),root=join(base,'synthetic')
  for(const sub of ['dashboard','preset'])fs.mkdirSync(join(copy,sub),{recursive:true})
  for(const name of Object.keys(pins))if(name!==skip)fs.copyFileSync(join(source,name),join(copy,name),fs.constants.COPYFILE_EXCL)
  fs.mkdirSync(join(root,'.product/iterations/v2.4.0'),{recursive:true})
  fs.writeFileSync(join(root,'.product/PRODUCT.md'),'Synthetic')
  fs.writeFileSync(join(root,'.product/STATUS.md'),'目标版本：2.4.0\n')
  fs.writeFileSync(join(root,'.product/iterations/v2.4.0/PLAN.md'),'Plan')
  return {base,root,copy,check:()=>preflight('copy',copy,host)}
}
test('PM-33 trusted source and standalone runtime: CLI, migration help, no profile or product writes',t=>{
  const expected=preflight('source',source,host)
  assert.equal(expected.preflightPassed,true);assert.equal(expected.matched.length,12)
  const {root,copy,check}=fixture(t),report=check()
  assert.deepEqual(report,{...expected,mode:'copy'})
  const opts={cwd:root,encoding:'utf8',timeout:5000,env:{PATH:'/usr/bin:/bin'}}
  const run=()=>spawnSync(process.execPath,[join(copy,'board-cli.mjs'),'team-status'],{
    ...opts,input:JSON.stringify({root,version:'2.4.0'})})
  const missing=run();assert.equal(missing.status,1);assert.match(missing.stderr,/DIRECTORY/)
  for(const name of ['board','dispatch-local'])fs.mkdirSync(join(root,'.product/iterations/v2.4.0',name))
  const before=fs.readdirSync(root,{recursive:true})
  const p=run()
  assert.equal(p.status,0,p.stderr);assert.equal(JSON.parse(p.stdout).revision,0)
  const help=spawnSync('/usr/bin/python3',['-IB',join(copy,'product.py'),'--help'],opts)
  assert.equal(help.status,0);assert.match(help.stdout,/export,import/)
  assert.deepEqual(fs.readdirSync(root,{recursive:true}),before);assert.deepEqual(check(),report)
  for(const key of ['releaseReady','authorized','installed','published'])assert.equal(report[key],false)
  assert.equal(report.expected.dashboard,'2.5.0')
  assert.equal(JSON.parse(fs.readFileSync(join(copy,'dashboard/package.json'))).version,report.expected.dashboard)
  assert.ok(['SOURCE_COMMIT_UNVERIFIED','RELEASE_ARTIFACT_UNVERIFIED','ROLLBACK_NOT_VERIFIED','CLEAN_INSTALL_NOT_VERIFIED','PUBLICATION_NOT_AUTHORIZED'].every(x=>report.releaseBlockers.includes(x)))
})
test('PM-33 full copy CLI report and package scope guard',t=>{
  const {base,copy,root,check}=fixture(t)
  const p=spawnSync(process.execPath,[join(source,'release-check.mjs'),'copy',copy,host],{cwd:root,encoding:'utf8'})
  assert.equal(p.status,0);assert.deepEqual(JSON.parse(p.stdout),check())
  fs.writeFileSync(join(base,'package.json'),'{"type":"module"}')
  assert.deepEqual(check().errors,['PACKAGE_SCOPE'])
})
test('PM-33 missing tool, incorrect host and unexpected manifest entry report separately',t=>{
  const {copy}=fixture(t,'dispatch.js')
  fs.appendFileSync(join(copy,'dashboard/package.json'),' ')
  const r=preflight('copy',copy,'0.5.0')
  assert.equal(r.preflightPassed,false)
  assert.deepEqual(r.errors.sort(),['DIFFERENT:dashboard/package.json','DSH_OUTSIDE_TESTED_MATRIX','MISSING:dispatch.js'])
})
test('PM-34 reject hidden additions, changed build and CLI arguments without echoing private names',t=>{
  const {root,copy,check}=fixture(t)
  fs.writeFileSync(join(copy,'preset','.private-example'),'do-not-echo')
  fs.mkdirSync(join(copy,'.product'))
  fs.appendFileSync(join(copy,'dashboard/client.js'),'do-not-echo')
  const r=check();assert.equal(r.preflightPassed,false);assert.equal(r.errors.length,3)
  assert.doesNotMatch(JSON.stringify(r),/private-example|do-not-echo/)
  const p=spawnSync(process.execPath,[join(source,'release-check.mjs'),'copy',copy,host,'publish'],{cwd:root,encoding:'utf8'})
  assert.equal(p.status,2);assert.equal(JSON.parse(p.stdout).published,false)
})
test('PM-34 reject linked roots, hard links, symlinks, source/copy confusion',t=>{
  const {base,copy,check}=fixture(t,'board.js')
  fs.symlinkSync(join(source,'board.js'),join(copy,'board.js'))
  fs.linkSync(join(copy,'dispatch.js'),join(base,'alias'))
  assert.deepEqual(check().errors,['UNSAFE:board.js','UNSAFE:dispatch.js'])
  const link=join(base,'link');fs.symlinkSync(copy,link)
  for(const [mode,root] of [['copy',link],['copy',source],['source',copy],['copy','/'],['copy','.']])
    assert.deepEqual(preflight(mode,root,host).errors,['ROOT'])
})
