import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import {spawnSync} from 'node:child_process'
import {feedbackDraft} from './feedback-review.mjs'

const tool=name=>fileURLToPath(new URL(name,import.meta.url)),version='2.7.0'
function fixture(t){
  const parent=fs.realpathSync(tmpdir()),root=fs.mkdtempSync(join(parent,'fb-store-'))
  t.after(()=>{
    assert.equal(fs.realpathSync(root),root);assert.equal(dirname(root),parent);assert.match(basename(root),/^fb-store-\w{6}$/)
    fs.rmSync(root,{recursive:true})
  })
  const p=join(root,'.product'),d=join(p,'iterations','v'+version)
  fs.mkdirSync(d,{recursive:true})
  fs.writeFileSync(join(p,'PRODUCT.md'),'# Test')
  fs.writeFileSync(join(p,'STATUS.md'),'- 当前版本：2.5.0\n- 目标版本：2.7.0\n')
  fs.writeFileSync(join(d,'PLAN.md'),'编号|前置与操作|预期\n---|---|---\nPM-41|a|b')
  const invoke=(mode,args,input)=>spawnSync(process.execPath,[tool('feedback-store.mjs'),mode,...(args||[])],{cwd:root,input:JSON.stringify(input),encoding:'utf8'})
  const call=(mode,input,args,fail)=>{const r=invoke(mode,args,input);if(fail){assert.equal(r.status,1);assert.match(r.stderr,fail);return}r&&assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout)}
  return {root,call}
}
function review(){
  return {incident:'F1',owner:'dev',reviewAt:100,affected:['A'],preserved:[],missing:['A/counterexample','A/regression'],
    blockers:['incomplete-retest'],failures:0,next:'hold',authorized:false,unlocked:false,signed:false}
}
test('PM-41 store appends a bound draft and verifies the chain',t=>{
  const {root,call}=fixture(t)
  const draft=feedbackDraft(review())
  const packet={root,version,change:{kind:'feedback',draft}}
  const first=call('review',packet)
  assert.equal(first.authorized,false);assert.match(first.code,/^[0-9a-f]{64}$/)
  assert.deepEqual(first.added,draft)
  call('apply',packet,undefined,/REVIEW/)   // apply 无 code 拒绝
  const saved=call('apply',packet,[first.code])
  assert.equal(saved.revision,1);assert.equal(saved.signed,false)
  const status=call('status',{root,version})
  assert.equal(status.revision,1);assert.deepEqual(status.drafts,[draft]);assert.equal(status.head,saved.head)
  call('check',{root,version,head:status.head})
  // 同码重放冲突
  call('apply',packet,[first.code],/CONFLICT|REVIEW/)
  // 篡改记录 → 历史拒绝
  const file=join(root,'.product','iterations','v'+version,'feedback-local','000001.json')
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace('F1','F2'))
  call('status',{root,version},undefined,/HISTORY/)
})
test('PM-41 store rejects wrong root, version, malformed draft and drift',t=>{
  const {root,call}=fixture(t)
  const draft=feedbackDraft(review())
  call('review',{root:root+'x',version,change:{kind:'feedback',draft}},undefined,/ROOT/)
  call('review',{root,version:'2.6',change:{kind:'feedback',draft}},undefined,/VERSION/)
  call('review',{root,version,change:{kind:'feedback',draft:{...draft,next:'bad'}}},undefined,/DRAFT/)
  call('review',{root,version,change:{kind:'other'}},undefined,/REQUEST/)
  call('check',{root,version,head:'x'.repeat(64)},undefined,/CONFLICT/)
})
