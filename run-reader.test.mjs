import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {createHash,webcrypto} from 'node:crypto'
import vm from 'node:vm'
import * as runModel from './team-run.mjs'
import boardModel from './board.js'
import dispatchModel from './dispatch.js'

const source=file=>readFileSync(new URL(file,import.meta.url),'utf8')
const {readTeamLog,readProduct}=vm.runInNewContext(source('reader.js')+'\n'+source('run-reader.js')+'\n;({readTeamLog,readProduct})',
  {TextEncoder,TextDecoder,crypto:webcrypto,runModel,boardModel,dispatchModel})
const root='/fixture',version='2.4.0',dir='.product/iterations/v2.4.0/dispatch-local/runs'
const sha=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
function fixture(){
  const board={...boardModel.emptyBoard(version),revision:1,
    requirements:[{id:'R',title:'req',priority:'P0',status:'open',expected:'ok'}],
    designs:[{id:'D',title:'design',requirement:'R',proposal:'ok',review:''}],
    tasks:[{id:'T',title:'task',design:'D',owner:'one',criteria:'pass',depends:'',status:'todo',evidence:''}]}
  const packet={root,version,kind:'team.plan.v2',requestId:'12345678-1234-4000-a000-012345678912',base:1,parallel:2,retries:1,
    assignments:[{task:'T',role:'dev',agent:'one',reviewer:'two',scope:'src',complexity:'L2',risk:'R1',model:'auto',effort:'auto'}]}
  const state=runModel.ledger(),records=[]
  for(const action of ['reserve','running','blocked']){
    const event={action,task:'T',attempt:1,actor:action==='reserve'?'':'session:42',run:state.items[0]?.run||'',evidence:'check'}
    const entry={raw:JSON.stringify(packet),event,id:String(records.length+1).repeat(32),previous:sha(state),at:new Date().toISOString()}
    entry.checksum=sha(entry);records.push(entry);runModel.observe(state,packet,event,entry.id)
  }
  const listing={entries:records.map((_,i)=>({name:`00000${i+1}.json`,type:'file'})).reverse()}
  const load=async path=>{
    if(path===dir)return listing
    if(path==='.product/iterations/v2.4.0/board/000001.json')return JSON.stringify({board,change:{version,base:0}})
    assert.ok(path.startsWith(dir+'/')&&/^00000[123]\.json$/.test(path.split('/').at(-1)))
    return JSON.stringify(records[Number(path.slice(-6,-5))-1])
  }
  return {records,state,load,listing,board}
}
test('T03 read-only log: replay matches CLI state using WebCrypto; missing folder is empty',async()=>{
  const {load,state}=fixture()
  assert.deepEqual(structuredClone(await readTeamLog(load,version,root)),state)
  assert.deepEqual(await readTeamLog(async()=>null,version,root),runModel.ledger())
  const ctrl=new AbortController();ctrl.abort()
  await assert.rejects(readTeamLog(load,version,root,ctrl.signal),{name:'AbortError'})
  await assert.rejects(readTeamLog(load,version+'/..',root),/PROJECT/)
})
test('T03 read-only log: reject missing, corrupt, inconsistent or cross-project data',async()=>{
  for(const edit of [r=>{r.event.evidence='changed'},r=>{r.previous='wrong'},r=>{r.event.run='old'},r=>{r.raw=r.raw.replace('/fixture','/foreign')},
    r=>{r.raw=r.raw.replace('"scope":"src"','"scope":"../outside"')},r=>{r.raw=r.raw.replace('"base":1','"base":"../../../"')}]){
    const {records,load}=fixture(),entry=records[1]
    edit(entry)
    if(entry.event.evidence!=='changed'){const {checksum,...body}=entry;entry.checksum=sha(body)}
    await assert.rejects(readTeamLog(load,version,root),/HISTORY|PROJECT|SCOPE|ATTEMPT|RECEIPT/)
  }
  for(const data of [null,'broken','x'.repeat(262145)]){
    const {load}=fixture()
    await assert.rejects(readTeamLog(path=>path===dir?load(path):data,version,root),/JSON|MISSING|LIMIT/)
  }
  const {load,board}=fixture();board.tasks[0].status='doing'
  await assert.rejects(readTeamLog(load,version,root),/TASK/)
})
test('T03 read-only log: refuse ambiguous listings and concurrent appends',async()=>{
  for(const listing of [{truncated:true,entries:[]},{entries:Array(129).fill({})},...['000002.json','../../elsewhere','..','.pending-test'].map(name=>({entries:[{name,type:'file'}]})),{entries:[{name:'000001.json',type:'symlink'}]}]){
    await assert.rejects(readTeamLog(async path=>{assert.equal(path,dir);return listing},version,root),/PARTIAL|LIMIT|GAP/)
  }
  const {load}=fixture();let calls=0
  await assert.rejects(readTeamLog(path=>path===dir&&calls++?{entries:[]}:load(path),version,root),/CONFLICT/)
})
test('T03 reader: local only, known paths only, reject linked parents',async()=>{
  const ctx={remote:{workspaceFiles:{stat:async()=>({ok:false,error:{code:'workspace-file/not-regular-file',details:{kind:'symlink'}}})}}}
  for(const p of [dir,dir+'/000001.json']){
    await assert.rejects(readProduct(ctx,'s',root,p),/not-regular-file/)
    await assert.rejects(readProduct(ctx,'s',{path:root,hostId:'remote'},p),/invalid-product-location/)
  }
  for(const p of [dir+'/../a',dir+'/1.json',dir+'/000001.json/extra',dir.replace('/runs','')])
    await assert.rejects(readProduct(ctx,'s',root,p),/invalid-product-location/)
})
