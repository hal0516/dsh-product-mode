import test from 'node:test'
import assert from 'node:assert/strict'
import {createHash} from 'node:crypto'
import {feedbackReview,feedbackBatch,feedbackDraft,feedbackUnlock} from './feedback-review.mjs'

const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
function fixture(){
  const scope={root:'/fixture',version:'2.7.0',plan:hash('plan'),incident:'F1'}
  const opening={actor:'reporter',at:1,feedback:{id:'F1',summary:'new evidence',affects:['A'],owner:'dev',reviewAt:100},
    items:[{id:'A',status:'passed'},{id:'B',status:'blocked',dependsOn:['A']},{id:'C',status:'passed'}],
    risks:[{id:'R',status:'closed',dependsOn:['B']}]}
  const origin={...scope,baseline:hash(0),opening,evidence:hash('failure'),implementers:['dev','peer']}
  const events=[],head=()=>hash(events.at(-1)??origin)
  let fix
  function append(fields){
    const seq=events.length+1
    const e={id:'e'+seq,seq,previous:head(),at:seq+1,actor:'qa',evidence:hash('proof'+seq),...fields}
    events.push(e);return e
  }
  const repair=(n=1,patch={})=>fix=append({kind:'fix',actor:'dev',baseline:hash(n),...patch})
  const run=(target='A',test='counterexample',patch={})=>append({kind:'retest',fix:fix.id,baseline:fix.baseline,target,test,result:'pass',run:'run'+events.length,startedAt:fix.at+1,...patch})
  function all(){for(const target of ['A','B','R'])for(const k of ['counterexample','regression'])run(target,k)}
  const current=()=>({...scope,baseline:fix?.baseline??origin.baseline,head:head()})
  const read=(patch={},now=50)=>feedbackReview(JSON.stringify({origin,events}),JSON.stringify({...current(),...patch}),now)
  return {origin,events,repair,run,all,read,current}
}

function incident(name,affects=['R'],{opened=1,fix=10,start=20,actor='qa',fail=false}={}){
  const f=fixture(),{origin,events}=f
  origin.incident=origin.opening.feedback.id=name
  origin.evidence=hash(name+'-original');origin.opening.at=opened;origin.opening.feedback.affects=affects
  if(fail){f.repair(2);f.run('R','regression',{result:'fail'})}
  if(fix){
    f.repair(1,{at:fix})
    const targets=affects.includes('A')?['A','B','R']:affects
    for(const target of targets)for(const kind of ['counterexample','regression'])
      f.run(target,kind,{actor,startedAt:start,at:start+events.length})
  }
  for(const e of events){e.evidence=hash([name,e.seq]);if(e.run)e.run=name+'-'+e.run}
  return {origin,events}
}
function inventory(rows){
  const heads=rows.map(({origin,events})=>{
    let head=hash(origin)
    for(const e of events){e.previous=head;head=hash(e)}
    return {incident:origin.incident,head}
  })
  return {root:'/fixture',version:'2.7.0',plan:hash('plan'),baseline:hash(1),heads,
    graph:hash([[['A',[]],['B',['A']],['C',[]]],[['R',['B']]]])}
}
const batch=(rows,index=inventory(rows))=>feedbackBatch(JSON.stringify(rows),JSON.stringify(index),90)
test('PM-41 inventory rejects omitted, repeated, stale and inconsistent histories',()=>{
  const a=incident('F1'),b=incident('F2'),index=inventory([a,b])
  for(const rows of [[],[a],[b],[b,b],[a,b,a]])assert.throws(()=>batch(rows,index),/INVENTORY/)
  assert.throws(()=>batch([]),/INVENTORY/)
  assert.throws(()=>batch([a,b],{...index,heads:[index.heads[0],index.heads[0]]}),/INVENTORY/)
  assert.throws(()=>batch([a,b],{...index,plan:hash(8)}),/SCOPE/)
  b.events.pop();assert.throws(()=>batch([a,b],index),/STALE_HEAD/)
  b.origin.opening.risks[0].dependsOn=[];assert.throws(()=>batch([a,b]),/GRAPH/)
})
test('PM-41 indirect overlap holds the whole component but not independent work',()=>{
  const a=incident('F1',['A']),b=incident('F2',['C']),bridge=incident('F3',['R','C'],{fix:null})
  const alone=batch([a,b]);assert.equal(alone.groups.length,2)
  assert.ok(alone.groups.every(g=>g.next==='manual-review-only'))
  a.events.pop()
  assert.deepEqual(batch([a,b]).groups.map(g=>g.next),['hold','manual-review-only'])
  for(const rows of [[a,b,bridge],[b,bridge,a],[bridge,a,b]]){
    const {groups,details,...flags}=batch(rows)
    assert.equal(groups.length,1);assert.deepEqual(groups[0].affected,['A','B','C','R'])
    assert.deepEqual(groups[0].incidents,['F1','F2','F3']);assert.equal(groups[0].next,'hold')
    assert.deepEqual(flags,{authorized:false,unlocked:false,signed:false});assert.ok(details.every(d=>!('next'in d)))
  }
})
test('PM-41 latest overlapping feedback, failure and fix invalidate earlier observations',()=>{
  const a=incident('F1',['A'])
  const check=(opts,code)=>assert.ok(batch([a,incident('F2',['R'],opts)]).groups[0].blockers.includes(code))
  check({opened:10,fix:12},'new-fix-required');check({fix:20,start:21},'stale-retest')
  const b=incident('F2',['R'],{fail:true})
  assert.equal(batch([a,b]).groups[0].next,'manual-review-only')
  b.events[1].at=11;b.events[2].at=12
  assert.ok(batch([a,b]).groups[0].blockers.includes('new-fix-required'))
  assert.ok(batch([incident('F1',['R'],{fail:true}),b]).groups[0].blockers.includes('stop-path'))
})
test('PM-41 cross-incident implementers, runs and evidence cannot certify a group',()=>{
  const a=incident('F1',['A']),b=incident('F2',['R'],{actor:'peer2'})
  a.origin.implementers.push('peer2')
  assert.deepEqual(batch([a,b]).groups[0].blockers,['shared-implementer'])
  const c=incident('F3');c.events[1].run=a.events[1].run
  assert.throws(()=>batch([c,a]),/SHARED_RUN/)
  for(const proof of [a.origin.evidence,a.events[0].evidence,a.events[2].evidence]){
    const d=incident('F4');d.events[1].evidence=proof
    assert.throws(()=>batch([d,a]),/SHARED_EVIDENCE/)
  }
  // opening↔opening：同一份开案证据不能开启两个事故。
  const e=incident('F5');e.origin.evidence=a.origin.evidence
  assert.throws(()=>batch([e,a]),/SHARED_EVIDENCE/)
})
test('PM-41 requires both checks per affected object without releasing any blockers',()=>{
  const f=fixture();assert.equal(f.read().missing.length,6)
  f.repair();f.run();const partial=f.read()
  assert.equal(partial.next,'hold');assert.deepEqual(partial.missing,['A/regression','B/counterexample','B/regression','R/counterexample','R/regression'])
  f.repair(2);assert.equal(f.read().missing.length,6);f.all()
  const result=f.read();assert.deepEqual(result.affected,['A','B','R']);assert.deepEqual(result.preserved,['B'])
  assert.equal(result.next,'manual-review-only');assert.deepEqual(result.blockers,[])
  for(const flag of ['authorized','unlocked','signed'])assert.equal(result[flag],false)
  assert.ok(f.read({},100).blockers.includes('deadline'))
  assert.ok(f.read({baseline:hash(3)}).blockers.includes('baseline-changed'))
})
test('PM-41 late failure invalidates all earlier greens and stale checkpoints',()=>{
  const f=fixture();f.repair();f.all();const old=f.current()
  f.run('R','regression',{actor:'peer',result:'fail'})
  assert.throws(()=>f.read(old),/STALE_HEAD/)
  assert.equal(f.read().missing.length,6);assert.equal(f.read().next,'hold')
  f.run();assert.throws(()=>f.read(),/NEW_FIX_REQUIRED/)
})
test('PM-41 evidence must start after repair and never reuse a prior run',()=>{
  for(const startedAt of [0,1,2,4,null]){
    const f=fixture();f.repair();f.run('A','counterexample',{startedAt});assert.throws(()=>f.read(),/RUN/)
  }
  const f=fixture();f.repair();f.all();f.repair(2);f.run('R','regression',{run:'run1'})
  assert.throws(()=>f.read(),/RUN/)
})
test('PM-41 second failed repair keeps the path stopped after later green data',()=>{
  const f=fixture();f.repair();f.run('B','regression',{result:'fail'});f.repair(2);f.all()
  assert.equal(f.read().next,'manual-review-only')
  f.run('B','regression',{result:'fail'});f.repair(3);f.all()
  assert.equal(f.read().failures,2);assert.deepEqual(f.read().blockers,['stop-path']);assert.equal(f.read().next,'hold')
})
test('PM-41 initial evidence cannot be recycled; two failed runs stop even within one repair',()=>{
  for(const evidence of [hash('failure'),hash('summary')]){
    const f=fixture();f.origin.opening.feedback.summary=' '+hash('summary')+' ';f.repair();f.run('A','regression',{evidence})
    assert.throws(()=>f.read(),/EVIDENCE/)
  }
  const f=fixture();f.repair()
  for(let i=0;i<2;i++)f.run('A','counterexample',{result:'fail'})
  f.repair(2);f.all();assert.deepEqual(f.read().blockers,['stop-path'])
})
test('PM-41 risk-only feedback requires independent proof and does not reopen unrelated work',()=>{
  const f=fixture();f.origin.opening.feedback.affects=['R'];f.repair();f.run('R')
  assert.deepEqual(f.read().missing,['R/regression']);f.run('R','regression')
  assert.deepEqual(f.read().affected,['R']);assert.equal(f.read().next,'manual-review-only')
})
test('PM-41 draft is a bound snapshot; unlock requires independent re-verification',()=>{
  const f=fixture()
  const hold=f.read()
  const draft=feedbackDraft(hold)
  assert.equal(draft.kind,'feedback.draft.v1');assert.equal(draft.next,'hold')
  assert.match(draft.digest,/^[0-9a-f]{64}$/)
  assert.deepEqual(feedbackDraft(hold).digest,draft.digest)
  assert.equal(draft.authorized,false);assert.equal(draft.unlocked,false);assert.equal(draft.signed,false)
  assert.equal(feedbackUnlock(hold,{actor:'qa',at:100,evidence:'e'.repeat(64)}).unlocked,false)  // hold
  assert.throws(()=>feedbackUnlock(hold,{actor:'qa',at:99,evidence:'e'.repeat(64)}),/UNLOCK/)   // 早于 reviewAt
  f.repair();f.all()
  const ready=f.read();assert.equal(ready.next,'manual-review-only')
  assert.equal(feedbackUnlock(ready,{actor:'qa',at:100,evidence:'e'.repeat(64)}).unlocked,true)
  assert.equal(feedbackUnlock(ready,{actor:'dev',at:100,evidence:'e'.repeat(64)}).unlocked,false)  // 非独立
  assert.equal(feedbackUnlock(ready,{actor:'qa',at:100,evidence:'e'.repeat(64)}).authorized,false)
  assert.throws(()=>feedbackDraft({...ready,affected:'x'}),/DRAFT/)
  assert.throws(()=>feedbackUnlock(ready,{actor:'qa',at:1,evidence:'bad'}),/UNLOCK/)
})
test('PM-41 rejects scope drift, history rewrite, duplicate evidence and self review',()=>{
  const f=fixture();f.repair();f.all()
  for(const p of [{root:'/other'},{version:'2.6.0'},{plan:hash('other')},{incident:'F2'}])assert.throws(()=>f.read(p),/SCOPE/)
  assert.throws(()=>f.read({},7),/TIME/)
  f.origin.opening.feedback.summary='different';assert.throws(()=>f.read(),/CHAIN/)
  for(const patch of [{actor:'dev'},{actor:'peer'},{target:'C'},{id:'e1'},{evidence:hash('proof1')},{at:2},{baseline:hash(7)},{fix:'old'},{seq:4},{previous:hash('x')},{authorized:true},{result:'skip'}]){
    const g=fixture();g.repair();g.run('A','counterexample',patch);assert.throws(()=>g.read())
  }
  for(const patch of [{actor:'other'},{baseline:hash(0)}]){
    const g=fixture();g.repair(1,patch);assert.throws(()=>g.read(),/FIX/)
  }
})
