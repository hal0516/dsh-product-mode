import {test} from 'node:test'
import assert from 'node:assert/strict'
import {readFileSync} from 'node:fs'
import vm from 'node:vm'
const source = readFileSync('overview.js','utf8')
const {snapshot,parseStatus,recordBlocks,requirements,filterRequirements} = vm.runInNewContext(source+';({snapshot,parseStatus,recordBlocks,requirements,filterRequirements})')
const plan = version => readFileSync(`.product/iterations/v${version}/PLAN.md`,'utf8')
const {versions,versionOf} = vm.runInNewContext(source+';({versions,versionOf})')
test('PM-07 numeric ordering, target fallback and strict directory filtering',()=>{
  const entries=['v2.9.0','v2.10.0','v2.9.0','v2.2.0-beta','v../bad','backup'].map(name=>({name,type:'directory'}))
  entries.push({name:'v9.9.9',type:'file'},{name:'v8.8.8',type:'other'})
  assert.equal(versions({entries},'2.2.0').join(','),'2.10.0,2.9.0,2.2.0')
  assert.equal(versions(null,'2.1.0').join(','),'2.1.0')
  assert.equal(versionOf('v2.1.0（本机）'),'2.1.0')
})
test('PM-08 three real iterations have distinct requirements and explicit signoff',()=>{
  for(const [v,id] of [['2.0.0','PM-01'],['2.1.0','PM-04'],['2.2.0','PM-07']]) {
    const text=plan(v)
    assert.equal(requirements(text)[0].id,id)
    assert.ok(parseStatus(text).signoff)
  }
  assert.equal(parseStatus('技术验证：通过\n用户表示已签收').signoff,undefined)
})
test('PM-09 directory RPC guards, signal, missing and partial results',async()=>{
  const read=vm.runInNewContext(readFileSync('reader.js','utf8')+';readProduct',{TextDecoder})
  const signal=new AbortController().signal
  const seen=[]
  const api={stat:async(id,loc)=>{seen.push(loc.path);return {ok:false,error:{code:'workspace-file/not-regular-file',details:{kind:'directory'}}}},
    list:async(id,loc,s)=>{assert.equal(s,signal);assert.equal(id,'abc');assert.equal(loc.hostId,'demo');assert.equal(loc.path,'/root/.product/iterations');return {ok:true,value:{entries:[],truncated:true}}}}
  const load=(f='.product/iterations')=>read({remote:{workspaceFiles:api}},'abc',{path:'/root',hostId:'demo',signal},f)
  assert.equal((await load()).truncated,true)
  assert.deepEqual(seen,['/root/.product','/root/.product/iterations'])
  await assert.rejects(load('.product/iterations/other/PLAN.md'))
  api.list=async()=>({ok:false,error:{code:'workspace-file/not-found'}})
  assert.equal(await load(),null)
  api.stat=async()=>({ok:false,error:{code:'workspace-file/not-regular-file',details:{kind:'symlink'}}})
  await assert.rejects(load(),{diagnostic:'iterations · stat · workspace-file/not-regular-file'})
})
test('PM-04 join stories with results from current target',()=>{
  const items=requirements(plan('2.1.0'))
  assert.equal(items.map(row=>row.id).join(','),'PM-04,PM-05,PM-06')
  assert.ok(items.every(row=>row.operation && row.expected && row.evidence && row.conclusion && !row.conflict))
  assert.equal(items[1].title,'筛选与核对')
})
test('PM-05 exact ID, keyword, no results, clear',()=>{
  const items=requirements(plan('2.1.0'))
  items[0].evidence='see PM-05'
  assert.equal(filterRequirements(items,' pm-05 ').length,1)
  assert.equal(filterRequirements(items,'筛选与核对')[0].id,'PM-05')
  assert.equal(filterRequirements(items,'ZZ-999').length,0)
  assert.equal(filterRequirements(items,' ').length,3)
})
test('PM-06 historical tables, absent results and ambiguous IDs',()=>{
  const old=requirements(plan('2.0.0'))
  assert.equal(old.length,3);assert.ok(old.every(row=>row.conflict && !row.conclusion))
  assert.equal(requirements('No structured plan').length,0)
  const story='编号|预期|前置与操作\n---|---|---\nAB-1|ok|run\n'
  assert.equal(requirements(story)[0].conclusion,undefined)
  const duplicate=story+'ab-1|ok|wait\n\n编号|结论|实际与证据\n---|---|---\nAB-1|通过|ok'
  assert.ok(requirements(duplicate).every(row=>row.conflict && !row.conclusion))
})
test('PM-01 real plan has structured tables, headings, prototype and steps',()=>{
  const blocks=recordBlocks(readFileSync('.product/iterations/v2.0.0/PLAN.md','utf8'))
  assert.equal(blocks[0].type,'h3')
  const table=blocks.find(b=>b.type==='table')
  assert.equal(table.rows[0].length,4)
  assert.equal(table.rows[1][0],'PM-01')
  assert.ok(blocks.some(b=>b.type==='pre' && b.text.includes('[刷新]')))
  assert.ok(blocks.some(b=>b.type==='ol' && b.items.length===3))
})
test('PM-01 HTML and images remain text, fenced tables remain code',()=>{
  const sample='<img src=x> ![image](url)'
  const parsed=recordBlocks(sample+'\n```\n|a|b|\n|---|---|\n```')
  assert.equal(parsed[0].text,sample);assert.equal(parsed[1].type,'pre');assert.equal(parsed.length,2)
})
test('PM-02 ignore examples and conflicting acceptance',()=>{
  assert.equal(parseStatus('用户签收：未签收\n```md\n用户签收：已签收\n```').signoff,'未签收')
  assert.equal(parseStatus('用户签收：未签收\n用户签收：通过').signoff,undefined)
})
test('PM-01 real project and plan',async()=>{
  const model=await snapshot(f=>readFileSync(f,'utf8'))
  assert.match(model.name,/Product Mode/)
  for(const key of ['version','target','phase','mode','owner','blocker','next']) assert.ok(model.fields[key],key)
  assert.equal(model.plan,plan(model.fields.target))
})
test('legacy fields and unsafe target ignored for plan path',async()=>{
  assert.equal(parseStatus('- 当前版本：1.0.0；目标：2.0.0（提案）').target,'2.0.0（提案）')
  const paths=[]
  await snapshot(f=>{paths.push(f);return '目标版本：../../bad'})
  assert.equal(paths.length,2)
})
test('PM-03 missing, partial, denied, plan failure',async()=>{
  assert.equal((await snapshot(()=>null)).state,'empty')
  assert.equal((await snapshot(()=>'' )).fields.phase,undefined)
  await assert.rejects(snapshot(()=>Promise.reject(Error('denied'))))
  assert.equal((await snapshot(f=>{if(f.includes('PLAN'))throw Error();return '当前版本：2.0.0'})).planError,true)
})
// Minimal hook harness: run component lifecycle without a browser or third-party dependencies.
function mount(readProduct){
  let index,values=[],dispose,dirty=true
  const React={createElement:(type,props,...children)=>({type,props,children}),Fragment:'fragment',
    useState(initial){const i=index++;if(!(i in values))values[i]=initial;return [values[i],v=>{values[i]=typeof v==='function'?v(values[i]):v;if(i===0)dirty=true}]},
    useEffect(fn){if(dirty){dispose?.();dispose=fn();dirty=false}}}
  const {Overview,messages}=vm.runInNewContext(source+';({Overview,messages})',{React,readProduct,AbortController})
  const ctx={locale:{bind:()=>key=>messages.zh[key]}}
  return {render(){index=0;return Overview({ctx,sessionId:'a',cwd:'/demo'})},close:()=>dispose()}
}
const flush=()=>new Promise(r=>setImmediate(r))
const click=view=>view.children[1].children[0].children[1].props.onClick()
test('PM-02 refresh, independent acceptance, retry',async()=>{
  let record='阶段：测试'
  const ui=mount(async()=>{if(!record)throw Error();return record})
  assert.match(JSON.stringify(ui.render()),/正在读取/);await flush()
  assert.match(JSON.stringify(ui.render()),/测试/)
  record='技术验证：通过\n用户签收：未签收';click(ui.render());ui.render();await flush()
  const refreshed=JSON.stringify(ui.render());assert.match(refreshed,/通过/);assert.match(refreshed,/未签收/)
  record=null;click(ui.render());ui.render();await flush();assert.match(JSON.stringify(ui.render()),/重试/)
  record='阶段：恢复';click(ui.render());ui.render();await flush();assert.match(JSON.stringify(ui.render()),/恢复/)
})
test('PM-03 stale results ignored after unmount',async()=>{
  const delayed=Promise.withResolvers();const a=mount(()=>delayed.promise);a.render();a.close()
  const b=mount(()=>null);b.render();delayed.resolve('# old-project');await flush()
  assert.doesNotMatch(JSON.stringify(a.render()),/old-project/)
  assert.match(JSON.stringify(b.render()),/未初始化/)
})
test('built factory: localized session view, project keys and cleanup',()=>{
  let bundle,view,dictionary,dispose
  const window={__ModuleLoader__:{load(value){bundle=value}}}
  vm.runInNewContext(readFileSync('dashboard/client.js','utf8'),{window})
  const plugin=bundle.factory(()=>({createElement:(type,props)=>props,useSyncExternalStore(){}}))
  plugin.apply({effect(fn){dispose=fn()},locale:{register(ns,dict){dictionary=dict;return ()=>{dictionary=null}},bind:()=>k=>dictionary.zh[k]},
    slots:{inject(name,fn){fn()},register(meta,component){assert.equal(meta.label(),'产品概览');view=component}}})
  const open=(sessionId,cwd,projections={})=>view({sessionId,useSession:select=>select({cwd}),useProjection:k=>projections[k]})
  const local=open('a','/project',{workingDirectory:'/tree'})
  assert.equal(local.cwd,'/tree')
  const remote=open('a','/project',{workingDirectoryHost:{id:'remote',cwd:'/tree'}})
  assert.equal(remote.hostId,'remote');assert.notEqual(local.key,remote.key)
  assert.notEqual(open('a','/project').key,open('b','/project').key)
  assert.notEqual(open('a','/project').key,open('a','/other').key)
  dispose();assert.equal(dictionary,null)
})
test('session reader: real records, missing, denied, symlink and size limits',async()=>{
  const read=vm.runInNewContext(readFileSync('reader.js','utf8')+';readProduct',{TextDecoder})
  const root=process.cwd()
  let kind='directory',eof=true
  const ctx={remote:{workspaceFiles:{
    async stat(id,{path}){assert.equal(id,'sid');assert.ok(path.startsWith(root+'/.product'));return {ok:false,error:{code:'workspace-file/not-regular-file',details:{kind}}}},
    async readBytes(id,{path}){return {ok:true,value:{data:readFileSync(path),eof}}}
  }}}
  const open=(f='.product/STATUS.md')=>read(ctx,'sid',root,f)
  assert.equal(await open(),readFileSync('.product/STATUS.md','utf8'))
  assert.match(await open('.product/iterations/v2.0.0/PLAN.md'),/PM-01/)
  await assert.rejects(open('.product/../other'))
  eof=false;await assert.rejects(open(),/too-large/)
  kind='symlink';await assert.rejects(open())
  ctx.remote.workspaceFiles.stat=async()=>({ok:false,error:{code:'gateway/denied'}})
  await assert.rejects(open(),{diagnostic:'STATUS.md · stat · gateway/denied'})
  ctx.remote.workspaceFiles.stat=async()=>({ok:false,error:{code:'workspace-file/not-found'}})
  assert.equal(await open(),null)
})
test('PM-03 bounded remote reads, missing record, failure and recovery',async()=>{
  const read=vm.runInNewContext(readFileSync('reader.js','utf8')+';readProduct',{TextDecoder})
  const controller=new AbortController()
  let reply={ok:false,error:{code:'workspace-file/not-found'}}
  const api={
    async stat(){return {ok:false,error:{code:'workspace-file/not-regular-file',details:{kind:'directory'}}}},
    async readBytes(id,location,options,signal){
      assert.equal(location.hostId,'demo');assert.equal(signal,controller.signal)
      assert.equal(options.range.length,262144);return reply
    }
  }
  const open=()=>read({remote:{workspaceFiles:api}},'sid',{path:'/project',hostId:'demo',signal:controller.signal},'.product/STATUS.md')
  assert.equal(await open(),null)
  const bytes=data=>({ok:true,value:{eof:true,data}})
  reply=bytes(Buffer.alloc(262145,65));await assert.rejects(open(),/too-large/)
  reply=bytes(Buffer.from([255]));await assert.rejects(open(),{diagnostic:'STATUS.md · utf8 · error'})
  reply=bytes(Buffer.alloc(262144,65));assert.equal((await open()).length,262144)
})
