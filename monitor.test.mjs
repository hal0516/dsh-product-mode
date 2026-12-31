import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const {tmEvidence,tmChildren,tmSnapshot,tmRequest,tmHistory}=vm.runInNewContext(readFileSync(new URL('./monitor.js',import.meta.url),'utf8')+';({tmEvidence,tmChildren,tmSnapshot,tmRequest,tmHistory})',{boardLabels:{}})
const run='a'.repeat(32),parent='parent',worker='child:1',label='QA PM:'+run
const child={mode:'continuable',id:worker,name:'dev',label}
const row={worker,task:'T',run,base:3,attempt:2,request:'abc00000-0000-4000-8000-000000000000',requestedModel:'lab/m%2Fx',requestedEffort:'focus',state:'blocked'}
const log={items:[row],revision:7}
const lastUsed={provider:'lab',model:'m/x',reasoningEffort:'focus'}
const snapshot=(values={})=>tmSnapshot({ok:true,value:{kind:'sequenced',asOfSeq:23,values:{subagent:{mode:'continuable',label,seq:5},turnBoundary:{lastStepStartSeq:10},modelSelection:{lastUsed,next:{provider:'new',model:'q'}},subagentTiming:{lastTurnCompleted:true},...values}}})
const page=(seq=11,config=lastUsed,cursor=23)=>({ok:true,value:{cursor,records:[{type:'event',event:{type:'request/header',seq,data:{header:{config}}}}]}})
const evidence=(overrides={},rows=log,reply=page())=>tmEvidence(child,snapshot(overrides),rows,reply)
test('T03: projection envelope, direct IDs only; missing and duplicate fail closed',()=>{
  for(const result of [null,{ok:false},{ok:true,value:null},{ok:true,value:{kind:'migration-required',values:{}}}])assert.throws(()=>tmSnapshot(result),/PROJECTION/)
  const children=subagentCatalog=>tmChildren(snapshot({subagentCatalog}),parent)
  assert.equal(children([child,{mode:'external',id:'new'}]).length,1)
  for(const list of [[child,child],[{...child,id:parent}],null])assert.throws(()=>children(list))
  assert.throws(()=>evidence({subagent:{mode:'continuable',label:'same name',seq:4}}),/IDENTITY/)
})
test('T03: last request is distinct from next; no inherited or speculative route',()=>{
  const p=evidence();assert.equal(p.turn,'tmEnded');assert.equal(p.last.key,'lab/m%2Fx');assert.equal(p.next.key,'new/q');assert.equal(p.comparison,'tmMatch')
  for(const reply of [null,{ok:false},page(4),page(5),page(24),page(11,lastUsed,22),page(11,{...lastUsed,model:'wrong'})])assert.equal(evidence({},log,reply).last,null)
  assert.equal(evidence({subagent:{mode:'continuable',seq:10,label},turnBoundary:{lastStepStartSeq:11}},log,page(9)).comparison,'tmCheck')
  assert.equal(evidence({modelSelection:{next:lastUsed}}).comparison,'tmCheck')
  const other={...lastUsed,reasoningEffort:'brief'}
  assert.equal(evidence({modelSelection:{lastUsed:other}},log,page(11,other)).comparison,'tmConflict')
  assert.equal(evidence({modelSelection:{lastUsed:{...lastUsed,reasoningEffort:undefined}}}).comparison,'tmCheck')
  assert.equal(evidence({subagentTiming:{active:{since:1}}}).turn,'tmOpen')
  assert.equal(evidence({subagentTiming:{lastTurnCompleted:false}}).turn,'tmOther')
})
test('T03: both run tag and child ID required; no stale or ambiguous association',()=>{
  for(const reply of [null,{ok:false},page(11,lastUsed,21),{ok:true,value:{cursor:23,records:[]}}])assert.equal(evidence({},log,reply).bound,false)
  assert.equal(evidence().bound,true)
  for(const items of [[{...row,worker:'other'}],[{...row,run:'b'.repeat(32)}],[row,row],[]])assert.equal(evidence({},{items}).bound,false)
  const candidate=evidence({},{items:[{...row,state:'reserved',worker:''}]});assert.equal(candidate.candidate,true);assert.equal(candidate.bound,false)
})
test('T03: bounded header lookup follows continuous pages at one cursor only',async()=>{
  const calls=[],signal=new AbortController().signal
  const api={events:async({beforeSeq,throughSeq})=>{
    calls.push([beforeSeq,throughSeq]);const end=beforeSeq??24
    const records=Array.from({length:5},(_,i)=>({type:'event',event:{type:'step/start',seq:end-5+i}}))
    if(end===19)records[1]=page(15).value.records[0]
    return {ok:true,value:{records,cursor:23,hasMore:true}}
  }}
  const reply=await tmHistory(api,{},snapshot(),signal)
  assert.equal(evidence({},log,reply).last.seq,15);assert.deepEqual(calls,[[undefined,23],[19,23]])
  assert.equal(await tmHistory({events:async()=>page(11)}, {},snapshot(),signal),null)
  assert.equal(await tmHistory({events:async()=>({ok:false})}, {},snapshot(),signal),null)
})
test('T03: read-only intent preserves exact recipient; cannot hand off missing proof',()=>{
  const data={root:'/example',parent,log,proof:evidence(),base:{version:'2.4.0',revision:3},note:'补充说明',action:'supplement'}
  for(const action of ['supplement','pause','reassign']){
    const req=tmRequest({...data,action});assert.equal(req.actor,worker);assert.equal(req.run,run);assert.equal(req.revision,7);assert.equal(req.kind,'team.intervene.v1')
  }
  for(const delta of [{parent:worker},{base:{revision:4}},{note:'x\ny'},{action:'start'},{note:' '},{proof:evidence({},null)}])assert.throws(()=>tmRequest({...data,...delta}))
})
