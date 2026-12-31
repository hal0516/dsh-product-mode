import test from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
import dispatch from './dispatch.js'

const {validateDispatch,recommend}=dispatch
const root='/demo/team'
const board={version:'2.4.0',revision:17,tasks:[
  ...Array.from({length:6},(_,i)=>({id:`T-${i}`,title:`Item ${i}`,criteria:'Verify',status:'todo',depends:i===0?'D':''})),
  {id:'D',status:'done'},{id:'H',status:'blocked'},{id:'W',status:'doing'}
]}
const base={kind:'team.plan.v2',root,version:board.version,base:17,
  requestId:'31140000-0000-4000-8000-000000000000',parallel:2,retries:1}
const row=(i=0,delta={})=>({task:`T-${i}`,role:'开发',agent:`dev-${i}`,reviewer:'qa',scope:`src/${i}`,
  complexity:'L2',risk:'R1',model:'auto',effort:'auto',...delta})
const plan=(...assignments)=>({...base,assignments})
const routes=dispatch.routesFrom([{provider:'local',model:'custom',efforts:['brief','precise']},{provider:'corp',model:'custom',efforts:[]}])
const check=packet=>validateDispatch(packet,root,board,routes)
const fails=(code,packet)=>assert.throws(()=>check(packet),{message:code})
const badRow=(code,delta)=>fails(code,plan(row(0,delta)))

test('team.plan.v2: exact data, preview immutability and trusted baseline fields',()=>{
  const packet=plan(row()),copy=structuredClone(packet)
  const preview=check(packet)
  assert.deepEqual(preview,{assignments:[{...row(),taskTitle:'Item 0',criteria:'Verify',recommended:{model:'auto',effort:'auto',tier:'standard'}}],warnings:['ROUTE_CHECK']})
  preview.assignments[0].task='T-1'
  assert.deepEqual(packet,copy)
  for(const key of Object.keys(packet)) {
    const modified={...packet};delete modified[key];fails('FORMAT',modified)
  }
  for(const key of Object.keys(row())) badRow('FORMAT',{[key]:null})
  const sparse=Array(1)
  for(const packet of [null,[],{},plan(null),{...plan(row()),assignments:sparse},
    {...plan(row()),extra:1},{...plan(row()),kind:'batch'},plan({...row(),criteria:'injected'})]) fails('FORMAT',packet)
  for(const requestId of ['bad',base.requestId.replace('-4','-1'),base.requestId.replace('-8','-7')]) fails('FORMAT',{...packet,requestId})
  fails('PROJECT',{...packet,root:'/other'})
  assert.throws(()=>validateDispatch({...packet,root:' '},' ',board),/PROJECT/)
  for(const delta of [{base:16},{base:'17'},{version:'2.3.0'}]) fails('CONFLICT',{...packet,...delta})
  assert.throws(()=>validateDispatch({...packet,base:0},root,{...board,revision:0}),/CONFLICT/)
})

test('limits, unique tasks, pending and unresolved prerequisites',()=>{
  const rows=Array.from({length:6},(_,i)=>row(i))
  assert.equal(check({...plan(...rows),parallel:3,retries:0}).assignments.length,6)
  assert.doesNotThrow(()=>check({...plan(row()),parallel:1}))
  fails('LIMIT',plan());fails('LIMIT',plan(...rows,row()))
  for(const parallel of [-1,0,1.5,4,'2']) fails('LIMIT',{...plan(row()),parallel})
  for(const retries of [-1,0.5,2,'1']) fails('LIMIT',{...plan(row()),retries})
  for(const task of ['D','H','W','missing']) badRow('TASK',{task})
  fails('TASK',plan(row(),row()))
  for(const depends of ['H','absent','T-1']) {
    const changed=structuredClone(board);changed.tasks[0].depends=depends
    assert.throws(()=>validateDispatch(plan(row()),root,changed),/DEPENDENCY/)
  }
})

test('role and reviewer independence are checked across the whole batch',()=>{
  for(const role of ['','   ','x'.repeat(41),'dev\nops']) badRow('ROLE',{role})
  for(const name of ['','A','-abc','lead','other/sub','a'.repeat(33)]) {
    badRow('AGENT',{agent:name});badRow('REVIEWER',{reviewer:name})
  }
  badRow('REVIEWER',{reviewer:'dev-0'})
  fails('AGENT',plan(row(),row(1,{agent:'dev-0'})))
  fails('REVIEWER',plan(row(0,{reviewer:'dev-1'}),row(1)))
  assert.doesNotThrow(()=>check(plan(row(0,{agent:'a'.repeat(32),role:'x'.repeat(40)}),row(1))))
})

test('scope: read-only, portable relative paths and bidirectional exclusion',()=>{
  for(const scope of ['.','..','../x','a/../b','./x','/abs','x/','a//b','a\\b','C:/work','x%2fy','.GIT/config',
    'a/.Product/x','a/.git','foo.','a/aux.txt','~','a*','a\nb','a\0b','／','a'.repeat(256)]) badRow('SCOPE',{scope})
  const pair=(a,b)=>plan(row(0,{scope:a}),row(1,{scope:b}))
  for(const [a,b] of [['src','SRC'],['src','Src/A'],['Src/A','SRC']]) fails('OVERLAP',pair(a,b))
  for(const [a,b] of [['',''],['src','src2'],['资料/.gitignore','test.mjs']]) assert.doesNotThrow(()=>check(pair(a,b)))
})

test('balanced recommendations and explicit choices do not silently switch routes',()=>{
  for(const [complexity,risk,tier] of [['L1','R1','light'],['L2','R2','standard'],
    ['L3','R2','advanced'],['L4','R1','advanced'],['L5','R1','reasoning'],['L1','R3','advanced'],['L2','R4','reasoning']])
    assert.deepEqual(recommend(row(0,{complexity,risk})),{model:'auto',effort:'auto',tier})
  for(const {key:model,efforts} of routes) for(const effort of ['auto',...efforts]) {
    const result=check(plan(row(0,{model,effort,risk:'R4'})))
    assert.deepEqual(result.assignments[0].recommended,{model,effort,tier:'reasoning'})
    assert.deepEqual(result.warnings,['ROUTE_CHECK','HIGH_RISK','EXPLICIT'])
  }
  for(const delta of [{model:'other'},{effort:'low'},{model:'corp/custom',effort:'brief'},{model:'local/custom',effort:'xhigh'}]) badRow('MODEL',delta)
  for(const delta of [{risk:'R0'},{complexity:'L6'}]) badRow('FORMAT',delta)
})

test('same module embeds without importing host APIs',()=>{
  const source=readFileSync(new URL('./dispatch.js',import.meta.url),'utf8')
  const packet=plan(row())
  const result=vm.runInNewContext(`${source}\nvalidateDispatch(packet,root,board,routes)`,{packet,root,board,routes})
  assert.deepEqual(structuredClone(result),check(packet))
})

test('PM-24 regression: no development provider baked into shipped client or active rules',()=>{
  const client=readFileSync(new URL('dashboard/client.js',import.meta.url),'utf8')
  assert.match(client,/ctx\.inject\(\['remote','remote:settings','remote:models'\]/)
  for(const file of ['dispatch.js','team-view.js','dashboard/client.js']){
    assert.doesNotMatch(readFileSync(new URL(file,import.meta.url),'utf8'),/deepseek-account|deepseek-flash|deepseek-v4-pro|gpt-6\.3-astra/i,file)
  }
})
test('PM-24 dynamic discovery: active allowlist intersect routable models; no name inference',async()=>{
  const allowedModels=[{provider:'a',model:'m/b'},{provider:'a/m',model:'b'},{provider:'z',model:'missing'}]
  const policy={enabled:true,allowedModels}
  const catalog={groups:[{id:'a',models:[{id:'m/b',name:'Lite',reasoning:{efforts:[{id:'custom'}]}},{id:'private'}]},
    {id:'a/m',models:[{id:'b',name:'Lite'}]}],failures:[{id:'z'}],routableProviders:['a','a/m']}
  const remote={settings:{describe:async()=>({ok:true,value:{namespaces:[{ns:'subagent-model-selection-settings',value:policy}]}})},models:{catalog:async()=>({ok:true,value:catalog})}}
  const result=await dispatch.discover(remote)
  assert.throws(()=>dispatch.intersect(catalog,{enabled:true,allowedModels:[allowedModels[0],allowedModels[0]]}),/SETTINGS/)
  const long=dispatch.routesFrom([{provider:'corp',model:'甲'.repeat(60),efforts:[]}])
  const collision=dispatch.routesFrom([{provider:'corp',model:'v',efforts:['auto','~auto']}])
  assert.deepEqual(collision[0].efforts,['~auto','~~auto'])
  assert.doesNotThrow(()=>validateDispatch(plan(row(0,{model:long[0].key})),root,board,long))
  assert.deepEqual(result,{partial:true,routes:[{key:'a/m%2Fb',name:'Lite',efforts:['custom']},{key:'a%2Fm/b',name:'Lite',efforts:[]}]})
  const p=plan(row(0,{model:'a/m%2Fb',effort:'custom'}))
  assert.doesNotThrow(()=>validateDispatch(p,root,board,result.routes))
  catalog.groups[0].models[0].reasoning.efforts=[]
  const changed=await dispatch.discover(remote)
  assert.throws(()=>validateDispatch(p,root,board,changed.routes),/MODEL/)
  policy.allowedModels=allowedModels.slice(1)
  assert.equal((await dispatch.discover(remote)).routes.length,1)
  policy.enabled=false
  assert.deepEqual((await dispatch.discover(remote)).routes,[])
  for(const empty of [undefined,[]])assert.throws(()=>validateDispatch(plan(row()),root,board,empty),/CATALOG/)
  policy.enabled=true;remote.models.catalog=async()=>({ok:false});await assert.rejects(dispatch.discover(remote),/CATALOG/)
  remote.settings.describe=async()=>({ok:false});await assert.rejects(dispatch.discover(remote),/SETTINGS/)
  await assert.rejects(dispatch.discover({}),/POLICY_RPC/)
  await assert.rejects(dispatch.discover({settings:{describe:async()=>({ok:true,value:{namespaces:[]}})}}),/POLICY_NS/)
})
