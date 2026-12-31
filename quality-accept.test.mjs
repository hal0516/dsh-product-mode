import test from 'node:test'
import assert from 'node:assert/strict'
import {qualityAcceptance as prepare,qualityAcceptanceRecord as inspect} from './quality-accept.mjs'

const uuid='12345678-1234-4321-8765-123456789abc'
function fixture(){
  return {scope:'operator-selected-files',baseline:'a'.repeat(64),fileCount:2,identityVerified:false,
    fullProjectVerified:false,version:'2.5.0',rootHash:'b'.repeat(64),revision:8,head:'c'.repeat(64),planHash:'d'.repeat(64),
    links:{revision:1,digest:'e'.repeat(64),blockers:[]},recordedCasesPassed:true,blockers:[],attemptHead:'f'.repeat(64),unarchived:[],reconciliationHead:null,reconciledCount:0,
    coverage:['1','2'].map(x=>({requirement:'PM-29',case:x.repeat(64),result:'pass',run:uuid+':'+x.repeat(64)})),
    assessmentScope:'archived-records-only',latestAttemptVerified:true,latestAttemptStatus:'passed',latestRunId:uuid,
    requires:['scope-review','identity-evidence','critical-scenarios','explicit-user-confirmation'],authorized:false,signed:false}
}
// Synthetic, deliberately unauthenticated records, never written to the project.
function pair(check){
  const {markdown,digest}=prepare(check)
  return [markdown.replace('未签收','本机已正式签收（2026-12-31，D-099）'),
    `## D-099 · 2026-12-31 · V2.5.0 本机正式签收\n\n- 签收证据包：V2.5.0 / ${digest}\n`]
}
test('PM-31 unsigned local packet is reproducible; matching documents never authenticate anyone',()=>{
  const check=fixture(),copy=structuredClone(check),packet=prepare(check)
  assert.deepEqual(check,copy);assert.deepEqual(prepare(copy),packet)
  assert.match(packet.markdown,/PM-29`：2\/2/);assert.match(packet.markdown,/用户签收：未签收\n$/)
  for(const key of ['version','rootHash','planHash','baseline','head','latestRunId'])assert.ok(packet.markdown.includes(check[key]))
  assert.equal(inspect(check,null,null).status,'missing')
  assert.equal(inspect(check,packet.markdown,null).status,'unsigned')
  const [report,entry]=pair(check)
  const log='# 产品决策与纠偏记录\n\n## D-020 · 另项\n\n记录\n\n'+entry+'\n## D-100 · 后续决定\n'
  const projected=inspect(check,report.replaceAll('\n','\r\n'),log)
  assert.equal(projected.status,'matched-unverified');assert.equal(projected.decision,'D-099')
  for(const result of [packet,projected])for(const key of ['authorized','signed','authenticated'])assert.equal(result[key],false)
  assert.ok(prepare({...check,links:null}).markdown.includes('无关联缺陷'))
})
test('PM-31 historical anomalies block even a matching report and decision',()=>{
  const c=fixture(),base=prepare(c),item={runId:'02345678-1234-4321-8765-123456789abc',status:'running'}
  assert.notEqual(base.digest,prepare({...c,attemptHead:'0'.repeat(64)}).digest)
  c.unarchived=[item];assert.throws(()=>prepare(c),/SCOPE/)
  c.requires.unshift('attempt-reconciliation');c.blockers.push('attempt-reconciliation')
  const [report,log]=pair(c)
  assert.match(report,/暂停验收/);assert.ok(report.includes(item.runId))
  assert.equal(inspect(c,report,log).status,'reconciliation-required')
  for(const rows of [[item,item],[{...item,status:'passed'}],[{...item,runId:uuid}],[{...item,status:'failed\nextra'}]])
    assert.throws(()=>prepare({...c,unarchived:rows}),/HISTORY/)
})
test('PM-31 reject partial, mismatched, interrupted, blocked and forged checks',()=>{
  const c=fixture(),row=c.coverage[0]
  for(const delta of [{latestRunId:'not-a-run'},{latestAttemptVerified:false},{latestAttemptStatus:'timeout'},
    {fileCount:1},{version:'2.5.0\n# bypass'},{head:undefined},{baseline:'BAD'},{revision:1},{planHash:null},
    {scope:'host'},{assessmentScope:'proposed-records-only'},{recordedCasesPassed:false},{requires:[]},
    {identityVerified:true},{authorized:true},{signed:true},{fullProjectVerified:true},{extra:true},
    {blockers:['case:X']},{links:{...c.links,blockers:['anchor:D1']}},{links:undefined},{coverage:[]},
    {coverage:[row,row]},{coverage:[{...row,result:'skip'}]},{coverage:[{...row,run:uuid+':'+c.coverage[1].case}]},
    {coverage:[{...row,requirement:'PM-29\n- override'}]}]){
    const bad={...c,...delta};assert.throws(()=>prepare(bad));assert.equal(inspect(bad,...pair(c)).status,'invalid')
  }
})
test('PM-31 previously bound packet goes stale on any evidence drift',()=>{
  const c=fixture(),records=pair(c),next=uuid.replace(/^1/,'2')
  for(const delta of [{rootHash:'6'.repeat(64)},{planHash:'7'.repeat(64)},{baseline:'8'.repeat(64)},
    {version:'2.5.1'},{revision:9},{head:'9'.repeat(64)},{links:null},{links:{...c.links,revision:2}},
    {latestRunId:next,coverage:c.coverage.map(r=>({...r,run:next+':'+r.case}))},
    {coverage:c.coverage.map(r=>({...r,requirement:'PM-30'}))}]){
    assert.equal(inspect({...c,...delta},...records).status,'stale')
  }
})
test('PM-31 reject edits, missing, ambiguous, hidden and contradictory decisions',()=>{
  const c=fixture(),[report,entry]=pair(c)
  for(const doc of ['',null,entry+entry,entry+'撤销\n',entry.replace('D-099','D-098'),entry.replaceAll('2.5.0','2.4.0'),
    entry.replace('2026','2027'),entry.replace(/.$/m,'!'),'```\n'+entry+'```\n','<!--\n'+entry+'-->\n',
    entry+'\n## D-099 · 其他决定\n',entry.replace('签收证据包','签\u200b收证据包'),
    '##   D-099\n\n'+entry,entry+'\n## D-100 · 撤销 D-099\n',entry+'\n## D-100 · V2.5.0 撤销签收\n',
    entry+'\n## D-100 · 别项\n\n- 签收证据包: V2.5.0 / 错误摘要\n']){
    assert.equal(inspect(c,report,doc).status,'invalid')
  }
  for(const doc of [report+report,report.replace('本机','异机'),report.replace('D-099','D-000'),report+'\n']){
    assert.equal(inspect(c,doc,entry).status,'invalid')
  }
  assert.equal(inspect(c,report.replace('12-31','02-30'),entry.replace('12-31','02-30')).status,'invalid')
})
