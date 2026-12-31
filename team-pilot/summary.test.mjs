import test from 'node:test'
import assert from 'node:assert/strict'
import {summary} from './summary.mjs'

const a={id:'A',owner:'pilot-a',attempt:2}
const b={id:'B',owner:'pilot-b',attempt:1}
const done={...a,status:'done',reviewer:'qa',review:'passed',evidence:'checks'}
const state=reports=>summary([a],reports)[0].state

test('PM-19/22: preserve assignment order, no success inferred from inactivity',()=>{
  assert.deepEqual(summary([a,b],[{...b,status:'inactive'},done]),[{...a,state:'done'},{...b,state:'pending'}])
  assert.equal(state([]),'missing')
  assert.equal(state([{...a,status:'failed'}]),'failed')
  assert.equal(state([done,done]),'conflict')
})
test('PM-21: missing reviewer is blocking, receiving a reviewer is not approval',()=>{
  for(const reviewer of [undefined,null,false,0,[],{},'','  ']) assert.equal(state([{...a,status:'review',reviewer}]),'blocked')
  assert.equal(state([{...a,status:'review',reviewer:'qa'}]),'pending')
  assert.equal(state([{...done,missingInput:true}]),'blocked')
  assert.equal(state([{...a,status:'blocked'}]),'blocked')
})
test('PM-22: late results cannot complete or conflict with the current assignment',()=>{
  for(const delta of [{attempt:1},{attempt:3},{attempt:'2'},{owner:'prior'},{id:'X'}]){
    const stale={...done,...delta}
    assert.equal(state([stale]),'missing')
    assert.equal(state([stale,done]),'done')
    assert.equal(state([{...a,status:'blocked'},stale]),'blocked')
  }
})
test('PM-23: reject self review, missing evidence and changes requested',()=>{
  for(const delta of [{reviewer:' pilot-a '},{reviewer:''},{review:'changes'},{evidence:' '},{evidence:42}])
    assert.equal(state([{...done,...delta}]),'pending')
})
test('PM-22: invalid or ambiguous assignment must not inflate totals',()=>{
  for(const attempt of [undefined,0,-1,1.5,'2'])assert.throws(()=>summary([{...a,attempt}],[]),/ASSIGNMENT/)
  assert.throws(()=>summary([a,a],[done]),/ASSIGNMENT/)
})
