import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import {runInNewContext} from 'node:vm'
import {routeAdvice,routeDiagnostics} from './route-advice.js'
import {compose} from './build.mjs'
import {qualityStats} from './quality-stats.js'
import {routesFrom} from './dispatch.js'

const root = '/work/example'
const provider = 'local/provider'
const routes = routesFrom([provider,provider,'local/provider2'].map((provider,i) =>
  ({provider, model:`model/${i}`, efforts:['auto','deep']})))
const [a,b,foreign] = routes.map(route => route.key)
function samples(actualModel, n, ms, rework=0, complexity='L2') {
  return Array.from({length:n}, (_,i) => {
    const row = {task:`${actualModel}-${i}`,attempt:1,review:1,actualModel,complexity,verdict:'passed',start:0,end:ms}
    return i < rework ? [{...row,verdict:'returned',end:1},{...row,review:2,start:1}] : [row]
  }).flat()
}
function request(rows=[...samples(a,5,30), ...samples(b,6,10,1), ...samples(foreign,20,2)]) {
  return {root, provider, history:{root,...qualityStats(rows)}, complexity:'L2',risk:'R2', model:'auto', effort:'auto',
    catalog:{routes, partial:false,revision:'v1',checkedAt:100,expiresAt:200}, revision:'v1',now:101}
}
function deny(data,reason) {
  const r=routeAdvice(data)
  assert.equal(r.recommendation,null)
  assert.equal(r.reason,reason)
  assert.ok(r.uncertainty)
  return r
}

test('plain script without Node globals agrees with CommonJS; repeatable without mutation',()=>{
  const input=request(), before=structuredClone(input)
  const source=readFileSync(new URL('./route-advice.js',import.meta.url),'utf8')
  const browser=runInNewContext(`${source}\nrouteAdvice(input)`,{input})
  assert.deepEqual(structuredClone(browser),routeAdvice(input))
  assert.deepEqual(input,before)
})
test('first-pass quality beats faster rework; foreign provider excluded even on prefix match',()=>{
  const r=routeAdvice(request())
  assert.deepEqual(r.recommendation,{model:a,effort:'auto'})
  assert.deepEqual(r.coverage.map(g=>[g.actualModel,g.total,g.returned,g.medianMs]),[[a,5,0,30],[b,6,1,10]])
  assert.equal(r.reason,'FIRST_PASS_THEN_MEDIAN')
  assert.ok(r.uncertainty)
})
test('equal rates use timed median; exact ties abstain',()=>{
  assert.equal(routeAdvice(request([...samples(a,5,20),...samples(b,10,10)])).recommendation.model,b)
  deny(request([...samples(a,5,20),...samples(b,5,20)]),'TIED_EVIDENCE')
})
test('unnamed, mismatched and ambiguous roots fail closed',()=>{
  const q=request()
  deny({...q,root:'/work/other'},'ROOT_MISMATCH')
  for (const root of [undefined,'',' ','/','/work/..','/a//b','relative'])
    deny({...q,root,history:{...q.history,root}},'ROOT_MISMATCH')
})
test('risk and complexity checked before historical performance',()=>{
  for (const risk of [null,'R3','R4','R0']) deny({...request(),risk},'RISK_REVIEW')
  deny({...request(),complexity:'unknown'},'UNKNOWN_COMPLEXITY')
})
test('fresh complete authorization required, no reuse after revocation',()=>{
  const q=request()
  for (const change of [{now:99},{now:200},{now:NaN},{revision:'v2'},{catalog:null}])
    deny({...q,...change},'STALE_CATALOG')
  deny({...q,catalog:{...q.catalog,partial:true}},'INCOMPLETE_CATALOG')
  deny({...q,catalog:{...q.catalog,routes:[routes[2]]}},'NO_LOCAL_ROUTE')
  deny({...q,catalog:{...q.catalog,routes:[]}},'NO_LOCAL_ROUTE')
  for (const key of [a,'bad%/id','local/provider/model','local%2Fprovider/'])
    deny({...q,catalog:{...q.catalog,routes:[...routes,{key,efforts:[]}]}},'INVALID_CATALOG')
})
test('explicit model and escaped effort stay pinned; no replacement on failure',()=>{
  const q={...request(),model:b,effort:'~auto'}
  assert.deepEqual(routeAdvice(q).recommendation,{model:b,effort:'~auto'})
  for (const change of [{model:foreign},{effort:'missing'},{catalog:{...q.catalog,routes:[routes[0]]}}])
    deny({...q,...change},'EXPLICIT_UNAVAILABLE')
  deny({...q,model:undefined},'UNKNOWN_SELECTION')
  deny({...q,history:request(samples(a,10,2)).history},'INSUFFICIENT_EVIDENCE')
})
test('small, wrong tier, absent actual model, mostly returned, pending or incomplete timings abstain',()=>{
  for (const rows of [[],samples(a,4,10),samples(a,5,10,0,'L1'),samples(null,6,10),samples(a,5,10,3),
    [...samples(a,5,10),{...samples(a,6,10)[5],verdict:'pending'}],samples(a,6,null)]) {
    const r=deny(request(rows),'INSUFFICIENT_EVIDENCE')
    assert.equal(r.coverage.length,2)
    assert.ok(r.coverage.every(g=>!g.sufficient))
  }
})
test('conflicts, duplicate groups and impossible counts never give advice',()=>{
  const q=request(), [g]=q.history.groups
  deny({...q,history:{...q.history,conflicts:1}},'UNVERIFIED_HISTORY')
  for (const groups of [[g,g],[{...g,passed:6}],[{...g,medianMs:NaN}],[{...g,durationSamples:9}]])
    deny({...q,history:{...q.history,groups}},'INVALID_GROUP')
})
test('PM-42 manual preview cannot turn claimed verified history into a model pick',()=>{
  const c=compose({candidate:true})
  const boardLabels={}
  const {reviewRequest,reviewSnapshot,reviewRules,routeHint}=runInNewContext(c.slice(c.indexOf('function migrationIntent'),c.indexOf('function ReviewPanel'))+';({reviewRequest,reviewSnapshot,reviewRules,routeHint})',{crypto:globalThis.crypto,boardLabels})
  for(const [reason,label] of Object.entries({UNVERIFIED_EXECUTION_SOURCE:'rvSource',STALE_CATALOG:'rvCatalog',RISK_REVIEW:'rvRisk',EXPLICIT_UNAVAILABLE:'rvSelection',INSUFFICIENT_EVIDENCE:'rvSamples',UNVERIFIED_HISTORY:'rvHistory'})){
    assert.equal(routeHint(reason),label);assert.equal(boardLabels[label].length,2)
  }
  assert.equal(reviewRules.routeAdvice,undefined)
  const envelope=reviewRequest(root,'2.7.0','route')
  const q=request(samples(a,5,1))
  assert.equal(routeAdvice(q).recommendation.model,a)
  for(const patch of [{},{model:a},{model:a,effort:'~auto'},{verified:true,authorized:true,diagnosticOnly:false,history:{...q.history,verified:true}}]){
    const data={...q,...patch}
    const result=reviewSnapshot(envelope,JSON.stringify({...envelope,data}),101)
    assert.deepEqual(structuredClone(result),routeDiagnostics(data))
    assert.equal(result.reason,'UNVERIFIED_EXECUTION_SOURCE')
    assert.equal(result.recommendation,null);assert.equal(result.authorized,false);assert.equal(result.executed,false)
    assert.ok(!JSON.stringify(result).includes(a))
  }
  const check=(patch,now=101)=>reviewSnapshot(envelope,JSON.stringify({...envelope,data:{...q,...patch}}),now).reason
  assert.equal(check({},200),'STALE_CATALOG')
  assert.equal(check({risk:'R3'}),'RISK_REVIEW')
  assert.equal(check({model:foreign}),'EXPLICIT_UNAVAILABLE')
  assert.equal(check({history:{...q.history,conflicts:1}}),'UNVERIFIED_HISTORY')
})
test('PM-32 to PM-42 five journal deliveries do not authenticate requested or self-declared model',()=>{
  const summarize=runInNewContext(readFileSync(new URL('./quality-reader.js',import.meta.url),'utf8')+';qualitySummarize',{qualityStats})
  const raw=JSON.stringify({assignments:[{task:'A',complexity:'L2',model:a,actualModel:a}]})
  const journal=Array.from({length:5},(_,i)=>['running','submitted','reviewed'].map((action,j)=>JSON.stringify({
    raw,at:new Date(100*i+j).toISOString(),event:{task:'A',attempt:1,run:'run'+i,action,actualModel:a,verified:true}
  }))).flat()
  const history={root,...summarize(journal)}
  assert.equal(history.unattributed,5);assert.equal(history.groups.length,1)
  assert.equal(history.groups[0].actualModel,null);assert.equal(history.groups[0].passed,5)
  const q={...request(),history}
  deny(q,'INSUFFICIENT_EVIDENCE');assert.equal(routeDiagnostics(q).recommendation,null)
})
