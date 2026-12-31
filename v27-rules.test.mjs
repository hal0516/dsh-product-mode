import test from 'node:test'
import assert from 'node:assert/strict'
import {compose} from './build.mjs'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import {stageGate,approvalCheck,reconcile,feedbackReopen} from './v27-rules.js'
const head='a'.repeat(64),ctx={baseline:head,version:'2.7.0'},stage='review'
const proof={...ctx,stage,id:'E',kind:'test',level:2,summary:'checked',requirement:'A',actor:'qa'}
const gate={...ctx,stage,mode:'collaborative',requirements:[{id:'A',status:'pass'}],risks:[{id:'R',status:'closed',level:'R3'}],proofs:[proof]}
const scope={...ctx,id:'P',preview:'b'.repeat(64),root:'/p',action:'preview',revision:4,permission:'review'}
const approval={...scope,current:scope,used:false,issuedAt:10,expiresAt:20,now:15}
const receipt={id:'r',head,task:'A',state:'completed'},run={...receipt,id:'x',receipt:'r'}
const host={head,known:true,idle:true,observation:'obs',completed:['x']}
const data={head,plan:[{id:'A'}],board:[{task:'A'}],receipts:[receipt],runs:[run],host}
gate.proofs.push({...proof,stage:'design',id:'D'},{...proof,stage:'test',id:'T',actor:'dev'})
const feedback={id:'F',summary:'counterexample',affects:['A'],owner:'dev',reviewAt:20},item={id:'A',status:'passed'},risk={id:'R',status:'closed'}
const report={feedback,items:[item],risks:[risk],actor:'qa',at:12}
test('reject inherited roots and rows, sparse and duplicate lists',()=>{
  for(const [fn,obj] of [[stageGate,gate],[approvalCheck,approval],[reconcile,data],[feedbackReopen,report]]){
    assert.equal(fn(obj).authorized,false)
    assert.throws(()=>fn(Object.create(obj)),/INPUT/)
    for(const [k,v] of Object.entries(obj))if(Array.isArray(v)){
      for(const bad of [Array(1),[v[0],,],[Object.create(v[0])],[...v,...v]])assert.throws(()=>fn({...obj,[k]:bad}),/INPUT|DUPLICATE_ID/)
    }
  }
})
test('stage evidence must match each requirement, level and baseline',()=>{
  assert.equal(stageGate(gate).canAdvance,true)
  assert.equal(stageGate({...gate,mode:'guided'}).canAdvance,false)
  assert.equal(stageGate({...gate,mode:'guided',proofs:[proof]}).next,'resolve-blockers')
  assert.equal(stageGate({...gate,mode:'guided'}).next,'await-user-confirmation')
  assert.equal(stageGate({...gate,mode:'autonomous'}).signed,false)
  const {proofs,...bare}=gate
  assert.throws(()=>stageGate(bare),/PROOFS/)
  for(const patch of [{summary:''},{level:'2'},{level:2.5},{baseline:'x'},{kind:'static'},{requirement:'B'}])assert.throws(()=>stageGate({...gate,proofs:[{...proof,...patch}]}),/PROOFS/)
  for(const patch of [{proofs:[{...proof,kind:'static',level:1}]},{requirements:[...gate.requirements,{id:'B',status:'pass'}]},{risks:[{...gate.risks[0],status:'open'}]}])assert.equal(stageGate({...gate,...patch}).canAdvance,false)
})
test('approval compares both scopes but never consumes',()=>{
  assert.equal(approvalCheck(approval).valid,true)
  assert.equal(approvalCheck(approval).consumed,false)
  for(const patch of [{action:'write-request'},{root:'/q'},{id:'Q'},{version:'2.7.1'},{revision:5},{permission:'write'},{preview:head},{baseline:scope.preview}]){
    for(const delta of [patch,{current:{...scope,...patch}}])assert.equal(approvalCheck({...approval,...delta}).valid,false)
  }
  for(const delta of [{now:20},{now:9},{used:true},{action:'write',current:{...scope,action:'write'}}])assert.equal(approvalCheck({...approval,...delta}).valid,false)
  for(const delta of [{used:null},{current:Object.create(scope)},{root:'/p/../q'}])assert.throws(()=>approvalCheck({...approval,...delta}),/INPUT/)
})
test('cumulative stages require prior evidence and independent review',()=>{
  for(const p of gate.proofs)assert.equal(stageGate({...gate,proofs:gate.proofs.filter(x=>x!==p)}).canAdvance,false)
  assert.equal(stageGate({...gate,proofs:gate.proofs.map(x=>({...x,actor:'dev'}))}).canAdvance,false)
  const design={...gate,stage:'design',proofs:[gate.proofs[1]]}
  assert.equal(stageGate(design).canAdvance,false)
  assert.equal(stageGate({...design,mode:'autonomous'}).canAdvance,true)
  const proofs=[...gate.proofs,{...proof,id:'H',stage:'acceptance',kind:'end-to-end',level:4}]
  assert.equal(stageGate({...gate,stage:'acceptance',mode:'autonomous',proofs}).canAdvance,false)
})
test('feedback follows dependencies once, even across cycles and blocked items',()=>{
  const items=[item,{...item,id:'B',dependsOn:['A','R'],status:'blocked'},{...item,id:'C',dependsOn:['B']},{...item,id:'D'}]
  const r=feedbackReopen({...report,items,risks:[{...risk,dependsOn:['C']}]})
  assert.deepEqual(r.reopened.map(x=>x.id),['A','C']);assert.deepEqual(r.unchanged,['B','D'])
  assert.deepEqual(r.review.affected,['A','B','C','R']);assert.equal(r.review.verified,false)
  assert.equal(r.risks.length,1);assert.equal(r.review.owner,'dev');assert.equal(r.review.reviewAt,20)
  assert.throws(()=>feedbackReopen({...report,items:[{...item,dependsOn:['X']}]}),/DEPENDENCIES/)
  assert.throws(()=>feedbackReopen({...report,at:20}),/REVIEW/)
})
test('only complete correlated task rounds qualify for review',()=>{
  assert.equal(reconcile(data).canResume,true)
  for(const k of ['plan','board'])assert.throws(()=>reconcile({...data,[k]:[]}),/INPUT/)
  for(const k of ['receipts','runs']){
    const incomplete={...data};delete incomplete[k]
    assert.throws(()=>reconcile(incomplete),/INPUT/)
    assert.throws(()=>reconcile({...data,[k]:null}),/INPUT/)
  }
  const both={plan:[...data.plan,{id:'B'}],board:[...data.board,{task:'B'}]}
  for(const delta of [both,{...both,runs:[{...run,task:'B'}]},{board:both.board},{host:{known:true}},{host:{...host,idle:false}},{runs:[{...run,receipt:'other'}]},{receipts:[{...receipt,task:'B'}]},...['unknown','running','reserved','stopped'].map(state=>({runs:[{...run,state}]}))]){
    const r=reconcile({...data,...delta});assert.equal(r.canResume,false);assert.deepEqual(r.actions,[])
  }
})
test('PM-40 diagnose missing logs by task without permitting replay',()=>{
  const received={...receipt,state:'received'}
  const idle={...host,completed:[]}
  for(const [patch,expected] of [
    [{runs:[],receipts:[received],host:idle},['missing-run:A']],
    [{receipts:[]},['missing-receipt:A']],
    [{receipts:[],runs:[],host:idle},['missing-receipt:A','missing-run:A']],
    [{plan:[...data.plan,{id:'B'}],board:[...data.board,{task:'B'}],receipts:[receipt,{...received,id:'r2',task:'B'}]},['missing-run:B']]
  ]){
    const r=reconcile({...data,...patch})
    assert.deepEqual(r.diffs.map(d=>d.type+':'+d.id),expected)
    assert.equal(r.unknown,true);assert.equal(r.canResume,false);assert.equal(r.authorized,false);assert.deepEqual(r.actions,[])
  }
})
test('stop repeated failures even with different ids',()=>{
  for(const k of ['receipts','runs']){
    const failed={...data[k][0],state:'failed',cause:'same'}
    const r=reconcile({...data,[k]:[failed,{...failed,id:'other'}]})
    assert.equal(r.canResume,false);assert.ok(r.diffs.some(d=>d.type==='stop-path'))
  }
})
test('feedback cannot mix types, unblock or silently drop risks',()=>{
  for(const affects of [['X'],['A','A'],Array(1)])assert.throws(()=>feedbackReopen({...report,feedback:{...feedback,affects}}))
  assert.throws(()=>feedbackReopen({...report,risks:[{...risk,id:'A'}]}),/DUPLICATE_ID/)
  assert.equal(feedbackReopen({...report,items:[{...item,status:'blocked'}]}).reopened.length,0)
  const r=feedbackReopen({...report,feedback:{...feedback,affects:['R']}})
  assert.equal(r.requiresIndependentRetest,true);assert.equal(r.risks[0].to,'open');assert.deepEqual(r.unchanged,['A'])
  assert.deepEqual(feedbackReopen(report).reopened,[{id:'A',from:'passed',to:'open',reason:'F',actor:'qa',at:12}])
})
test('review request and five data paths only, never granted',()=>{
  const c=compose({candidate:true}),live=readFileSync(new URL('dashboard/client.js',import.meta.url),'utf8')
  assert.equal(c,live)
  assert.ok(c.includes('!hostId && data.definition && selected && h(ReviewPanel'))
  const legacy=compose({candidate:'2.5.0'})
  assert.ok(!legacy.includes('ReviewPanel')&&!legacy.includes('MigrationPanel'))
  const end=c.indexOf('function ReviewPanel'),start=c.indexOf('function migrationIntent')
  assert.ok(start>0&&end>start)
  const {reviewRequest,reviewSnapshot}=vm.runInNewContext(c.slice(start,end)+';({reviewRequest,reviewSnapshot})',{crypto:globalThis.crypto,boardLabels:{}})
  const payload={stage:gate,approval,feedback:report,incident:data,route:{root:'/p',history:{root:'/p'},risk:'R3'}}
  for(const [mode,d] of Object.entries(payload)){
    const req=reviewRequest('/p',ctx.version,mode)
    const show=(delta={},now=15)=>reviewSnapshot(req,JSON.stringify({...req,data:d,...delta}),now)
    for(const change of [{id:'old'},{mode:'other'},{root:'/q'},{version:'x'},{command:'run'},{data:{...d,root:'/q'}}])assert.throws(()=>show(change),/MISMATCH/)
    const r=show();assert.notEqual(r.authorized,true)
    assert.throws(()=>reviewSnapshot(req,'{',15),/JSON/)
    if(mode==='approval'){assert.equal(r.authorized,false);assert.equal(r.scope.action,'preview');assert.equal(r.expiresAt,20)}
    if(mode==='incident'){assert.equal(r.head,head);assert.equal(r.next,'manual-review-only')}
    if(mode==='incident'){
      const missing=show({data:{...d,receipts:[{...receipt,state:'received'}],runs:[],host:{known:false}}})
      assert.deepEqual(Array.from(missing.differences,x=>x.type),['missing-run','host-unknown'])
      assert.equal(missing.authorized,false);assert.equal(missing.unknown,true)
    }
    if(mode==='stage')assert.equal(r.next,'review-next-stage')
    if(mode==='approval'){assert.equal(r.requiresReapproval,false);assert.equal(show({},20).requiresReapproval,true)}
    if(mode==='incident')assert.equal(r.differences.length,0)
    if(mode==='feedback'){assert.equal(r.reopen[0].at,15);assert.throws(()=>show({},20),/REVIEW/)}
    if(mode==='route')assert.equal(r.reason,'RISK_REVIEW')
    assert.throws(()=>reviewSnapshot(req,' '.repeat(65537),15),/SIZE/)
  }
})
