import test from 'node:test'
import assert from 'node:assert/strict'
import quality from './quality.js'
const version='2.5.0',requirements=[{id:'PM-29',cases:['suite']}]
const evaluate=(rows=[],delta={})=>quality.qualityReview({version,baseline:'new',requirements,events:rows.map((e,i)=>({version,baseline:'new',seq:i+1,evidence:'local:ok',actor:'qa',...e})),...delta})
const run=(id,result='pass',extra={})=>({kind:'test',case:'suite',run:id,result,...extra})
const fail=run('r1','fail',{baseline:'old'})
const bug={kind:'defect',id:'D1',run:'r1',baseline:'old',owner:'dev',task:'T1',requirement:'PM-29',steps:'use empty file'}
const start={kind:'start',actor:'dev',id:'D1'},fix={...start,kind:'fix'},close={kind:'close',id:'D1',run:'r2'}
const source=[fail,bug,start,fix,run('r2'),close]
test('PM-30 parallel failures retain original failure baseline; refix resets independent review',()=>{
  const data={version,requirements:[{id:'PM-29',cases:['suite','other']}],events:[],baseline:'old'}
  function add(e,baseline=data.baseline){
    const row={version,actor:'qa',seq:data.events.length+1,evidence:'check',...e,baseline}
    const candidate={...data,baseline,events:[...data.events,row]}
    quality.qualityReview(candidate);Object.assign(data,candidate)
  }
  const actions=()=>quality.qualityActions(data)
  add(fail);add(run('b1','fail',{case:'other'}));add(bug);add(start);add(fix,'new')
  const action=actions().find(a=>a.kind==='defect')
  assert.equal(action.failureBaseline,'old')
  const late=quality.qualityDraft({version,root:'/example',head:'a'.repeat(64),revision:5},action,
    {id:'D2',owner:'second',actor:'qa',task:'T2',evidence:'B',steps:'second case'}).event
  assert.throws(()=>add({...late,failureBaseline:'new'}),/FAILURE/)
  add(late);add({...start,id:'D2',actor:'second'});add({...fix,id:'D2',actor:'second'},'both')
  add(run('r2'));add(run('b2','pass',{case:'other'}))
  assert.deepEqual(actions().map(a=>a.kind),['refix','close'])
  add({...close,id:'D2',run:'b2'})
  const again={...fix,kind:'refix'}
  assert.throws(()=>add({...again,actor:'second'}),/FIX/)
  add(again);assert.throws(()=>add(close),/RETEST/);assert.deepEqual(actions(),[])
  add(run('r3','pass',{actor:'dev'}));assert.deepEqual(actions(),[])
  assert.ok(quality.qualityReview(data).issues[0].selfTest)
  add(run('r4'));add({...close,run:'r4'})
  assert.equal(quality.qualityReview(data).readyForReview,true)
  add(run('r5','fail'));assert.ok(quality.qualityReview(data).issues[0].reopened)
})
test('PM-30 two developers on one delivery cannot cross-approve each other',()=>{
  const other={...bug,id:'D2',owner:'other'}
  assert.throws(()=>evaluate([fail,bug,other,start,fix,run('r2','pass',{actor:'other'}),{...close,actor:'other'}]),/REVIEWER/)
  assert.ok(evaluate([...source,{...other,owner:'qa'}]).blockers.includes('recheck:D1'))
})
test('PM-31 rollback invalidates prior closure until independently retested on target',()=>{
  const own=run('r3','pass',{actor:'dev',baseline:'old'}),again={kind:'recheck',id:'D1',baseline:'old',run:'r3'}
  assert.deepEqual(evaluate([...source,own],{baseline:'old'}).blockers,['recheck:D1'])
  assert.throws(()=>evaluate([...source,own,{...again,actor:'dev'}]),/REVIEWER/)
  const verified=[...source,{...own,actor:'qa'},again]
  assert.ok(evaluate(verified,{baseline:'old'}).readyForReview)
  assert.throws(()=>evaluate([...verified,again]),/RETEST/)
})
test('PM-30 replay: independent rerun closes, later failure reopens',()=>{
  for(const [n,state] of [[2,'open'],[3,'fixing'],[4,'retest'],[5,'retest'],[6,'closed']]){
    const r=evaluate(source.slice(0,n));assert.equal(r.issues[0].state,state);assert.equal(r.readyForReview,n===6);assert.equal(r.signed,false)
  }
  const r=evaluate([...source,run('r3','fail'),run('r4')]);assert.deepEqual(r.blockers,['defect:D1']);assert.equal(r.issues[0].state,'open')
})
test('PM-30 replay: reject self-review, stale, wrong evidence and premature approval',()=>{
  for(const rows of [ [fail,{...bug,requirement:'PM-31'}], [fail,bug,fix], [fail,bug,start,{...fix,baseline:'old'}],
    [fail,bug,start,run('r2'),fix,close], [fail,bug,start,fix,run('r2','pass',{actor:'dev'}),{...close,actor:'dev'}],
    [fail,bug,start,fix,run('r2','pass',{baseline:'old'}),close], [fail,bug,start,fix,run('r2'),run('r3','skip'),close],
    [fail,bug,start,fix,run('r2'),{...close,actor:'other'}] ])assert.throws(()=>evaluate(rows))
})
test('PM-31 missing coverage, skipped, interrupted, unknown defects block; never sign automatically',()=>{
  for(const result of ['skip','interrupted','fail'])assert.equal(evaluate([run('r',result)]).readyForReview,false)
  assert.deepEqual(evaluate([fail,run('new')]).blockers,['failure:r1'])
  assert.equal(evaluate().coverage[0].result,'missing');assert.equal(evaluate(source,{baseline:'other'}).coverage[0].result,'stale')
  assert.equal(evaluate([],{requirements:[]}).readyForReview,false)
  assert.throws(()=>evaluate([{kind:'sign'}]));assert.throws(()=>evaluate([run('id'),run('id')]))
  for(const delta of [{version:'2.4.0'},{case:'unknown'},{seq:4},{evidence:''}])assert.throws(()=>evaluate([run('id','pass',delta)]))
})
