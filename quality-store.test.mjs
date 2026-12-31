import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import {tmpdir} from 'node:os'
import {join,dirname,basename} from 'node:path'
import {fileURLToPath} from 'node:url'
import vm from 'node:vm'
import {compose} from './build.mjs'
import {planIds} from './quality-baseline.mjs'
import {spawn,spawnSync} from 'node:child_process'
import {once} from 'node:events'
import {createHash} from 'node:crypto'
const tool=name=>fileURLToPath(new URL(name,import.meta.url)),version='2.5.0'
function fixture(t){
  const parent=fs.realpathSync(tmpdir()),root=fs.mkdtempSync(join(parent,'quality-check-'))
  t.after(()=>{
    assert.equal(fs.realpathSync(root),root);assert.equal(dirname(root),parent);assert.match(basename(root),/^quality-check-\w{6}$/)
    fs.rmSync(root,{recursive:true})
  })
  const p=join(root,'.product'),d=join(p,'iterations','v'+version),folder=join(d,'quality-local')
  fs.mkdirSync(d,{recursive:true});fs.writeFileSync(join(p,'PRODUCT.md'),'# Test')
  fs.writeFileSync(join(p,'STATUS.md'),'- 当前版本：2.4.0\n- 目标版本：2.5.0\n');fs.writeFileSync(join(d,'PLAN.md'),'编号|前置与操作|预期\n---|---|---\nPM-29|a|b')
  fs.writeFileSync(join(root,'lib.mjs'),'export const n=1')
  fs.writeFileSync(join(root,'two.test.mjs'),"import test from 'node:test';import {n} from './lib.mjs';test('a',()=>{});test('b',()=>{})")
  const sources=['--sources','lib.mjs','two.test.mjs']
  const invoke=(file,args,input)=>spawnSync(process.execPath,[tool(file),...args],{cwd:root,timeout:10000,input:JSON.stringify(input),encoding:'utf8'})
  function call(mode,packet={root,version},code,fail){
    const r=invoke('quality-store.mjs',[mode,...(code?[code]:[]),...(mode==='suite-preview'?[]:sources)],packet)
    if(fail){assert.equal(r.status,1);assert.match(r.stderr,fail);return}
    assert.equal(r.status,0,r.stderr);return JSON.parse(r.stdout)
  }
  const apply=packet=>call('apply',packet,call('review',packet).code)
  const packet={root,version,baseline:call('baseline').baseline,base:0,change:{kind:'init',requirements:[{id:'PM-29',cases:['empty']}]}}
  return {root,call,folder,packet,apply,d,invoke,sources}
}
const src=f=>fs.readFileSync(tool(f),'utf8')
const {readQuality,qualityRunIntent,qualityDraft,qualityLatest}=vm.runInNewContext(['quality.js','quality-history.js','quality-reader.js','quality-view.js','overview.js'].map(src).join('\n')+';({readQuality,qualityRunIntent,qualityDraft,qualityLatest})',{boardLabels:{},TextEncoder,crypto:globalThis.crypto})
function loader(root){return async p=>{
  const path=join(root,p)
  if(!fs.existsSync(path))return null
  return fs.statSync(path).isDirectory()?{entries:fs.readdirSync(path).map(name=>({name,type:'file'}))}:fs.readFileSync(path,'utf8')
}}
function candidateData(){
  const built=compose({candidate:'2.5.0'})
  assert.match(built,/t\('qPlanNote'\)\),h\('span',null,qualityDisplayNote/)
  assert.match(built,/writable&&!busy&&q\?\.precheck/)
  assert.match(built,/writable&&q&&!q\.mismatch&&!q\.planChanged/)
  // Evaluate only bundled declarations, never invoke React or mount a client.
  const start=built.indexOf('const modelScopes ='),end=built.indexOf("inject: ['slots'")
  assert.ok(start>0&&end>start)
  const data=built.slice(start,built.lastIndexOf('return {',end))
  assert.match(built,/qualityPlanLoader\(readSelected,selected,selected===target\?data.plan:undefined\)/)
  return vm.runInNewContext(data+';({qualitySnapshot,readProduct,wbLatest,qualityDisplayNote,qualityPlanLoader})',{TextEncoder,TextDecoder,crypto:globalThis.crypto})
}
test('PM-31 historical notes preserve the six selected versions without granting approval',async()=>{
  const {qualityDisplayNote:note,qualityPlanLoader:guard,qualitySnapshot:snapshot}=candidateData()
  const legacy='2026-12-30 本机已签收，未发布'
  const expected=[legacy,legacy,legacy,'本机已签收（2026-12-30，D-007，不发布）','本机已正式签收（2026-12-31，D-015）','未签收']
  for(const [i,value] of expected.entries()){
    const v=`2.${i}.0`,path=`.product/iterations/v${v}/PLAN.md`,plan=src(path)
    const load=guard(async p=>p===path?plan:null,v)
    const result=await snapshot(load,v,'/local',new AbortController().signal,false)
    assert.equal(note(plan,v),value);assert.equal(result.q.planNote,value);assert.equal(result.current,false)
    assert.equal(result.q.assessment,null);assert.ok(!result.q.precheck)
    assert.equal(!!result.q.unsupportedFormat,i<4)
    assert.equal(note(plan,'1.0.0'),null)
    assert.equal(note('\n'+plan,'1.0.0'),null)
    assert.equal(note('\n'+plan,v),value)
    assert.equal(note('# V1.0.0\n'+plan,v),null)
    if(i<5)assert.equal(note(plan.slice(plan.indexOf('\n')),v),null)
    const line='- 用户签收：'+value
    for(const bad of [line+'\n'+line,'    '+line,'```\n'+line+'\n```',line+'\u202e',line+'\n- 用户签收：',line+' 执行命令'])assert.equal(note(plan.replace(line,bad),v),null)
    if(i<5)assert.equal(note(plan.replaceAll(/2026-12-3[01]/g,'2026-02-30'),v),null)
  }
})
test('PM-31 one selection refuses a different plan across reads and resets on reload',async()=>{
  const {qualityPlanLoader:guard,qualitySnapshot:snapshot}=candidateData()
  const path='.product/iterations/v2.5.0/PLAN.md',plan=src(path),signal=new AbortController().signal
  let text=plan
  const read=async p=>p===path?text:p==='.product/STATUS.md'?'目标版本：2.5.0':null
  const target=guard(read,version,plan),history=guard(read,version)
  assert.equal(await history(path,signal),plan)
  text=plan+'\n'
  for(const load of [target,history]){
    const stale=await snapshot(load,version,'/local',signal,true)
    assert.equal(stale.current,false);assert.equal(stale.qError,'PLAN_SNAPSHOT');assert.equal(stale.q,undefined)
  }
  const fresh=await snapshot(guard(read,version,text),version,'/local',signal,true)
  assert.equal(fresh.current,true);assert.equal(fresh.q.planNote,'未签收')
  for(const wrong of ['\n'+src('.product/iterations/v2.4.0/PLAN.md'),'# V2.4.0\n'+plan]){
    const result=await snapshot(p=>p===path?wrong:read(p),version,'/local',signal,true)
    assert.equal(result.qError,'PLAN_SNAPSHOT');assert.equal(result.current,false)
  }
  let reads=0
  const racing=guard(async p=>p===path&&++reads===2?null:read(p),version,text)
  const blocked=await snapshot(racing,version,'/local',signal,true)
  assert.equal(blocked.qError,'PLAN_SNAPSHOT');assert.equal(blocked.current,false)
  const aborted=new AbortController();aborted.abort()
  await assert.rejects(history(path,aborted.signal),{name:'AbortError'})
})
test('PM-31 compiled data path limits local access and rechecks target on evidence refresh',async t=>{
  const {root,apply,packet}=fixture(t),saved=apply(packet)
  const {qualitySnapshot,readProduct,wbLatest}=candidateData()
  const signal=new AbortController().signal,ok=value=>({ok:true,value})
  let calls=0
  const check=(id,loc,s)=>{calls++;assert.equal(id,'session');assert.equal(s,signal);assert.ok(loc.path.startsWith(root+'/.product'));return loc.path}
  const api={stat(id,loc,s){const p=check(id,loc,s);return {ok:false,error:fs.existsSync(p)?{code:'workspace-file/not-regular-file',details:{kind:'directory'}}:{code:'workspace-file/not-found'}}},
    list(id,loc,s){return ok({entries:fs.readdirSync(check(id,loc,s)).map(name=>({name,type:'file'}))})},
    readBytes(id,loc,options,s){assert.equal(options.range.length,262144);return ok({data:fs.readFileSync(check(id,loc,s)),eof:true})}}
  const read=(p,s,hostId)=>readProduct({remote:{workspaceFiles:api}},'session',{path:root,signal:s,hostId},p)
  const folder='.product/iterations/v2.5.0/quality-local'
  for(const p of [folder,folder+'/000001.json'])await assert.rejects(read(p,signal,'remote'),/invalid-product-location/)
  for(const p of [folder+'/x.json',folder+'/../PLAN.md',folder+'/000001.json.bak'])await assert.rejects(read(p,signal),/invalid-product-location/)
  assert.equal(calls,0)
  assert.equal((await wbLatest(read,version,signal)).board.revision,0)
  const snap=(load=read,editable=true)=>qualitySnapshot(load,version,root,signal,editable)
  const live=await snap();assert.equal(live.current,true);assert.equal(live.q.head,saved.head);assert.equal(live.m.groups.length,0)
  assert.equal((await snap(read,false)).current,false)
  for(const text of [null,'目标版本：2.4.0','目标版本：2.5.0\n目标版本：2.5.0',new Error('unavailable')]){
    let reads=0
    const changed=await snap((p,s)=>{if(p==='.product/STATUS.md'&&++reads===2){if(text instanceof Error)throw text;return text}return read(p,s)})
    assert.equal(changed.current,false);assert.equal(changed.q.head,saved.head)
  }
  fs.writeFileSync(join(root,'.product/STATUS.md'),'目标版本：2.4.0')
  assert.equal((await snap()).current,false)
})
test('PM-31 version-specific plan notes are read-only even without quality history',async()=>{
  const root=dirname(tool('quality-reader.js'))
  const load=async p=>p.endsWith('/PLAN.md')?src(p):null
  const old=await readQuality(load,'2.4.0',root),target=await readQuality(load,version,root)
  assert.match(old.planNote,/D-015/);assert.equal(target.planNote,'未签收')
  for(const q of [old,target]){assert.equal(q.assessment,null);assert.ok(!q.precheck)}
  const note='- 用户签收：未签收'
  for(const header of ['',note+'\n'+note,note+'\n- 用户签收：','```\n'+note+'\n```','    '+note,note+'\u202e','- 用户签收：已验证',
    note+'\n- 用户\u200b签收：未签收','- 用户签收：本机已正式签收（2026-02-30，D-015）']){
    const q=await readQuality(async p=>p.endsWith('/PLAN.md')?header+'\n\n编号|前置与操作|预期\n---|---|---\nPM-29|a|b':null,version,root)
    assert.equal(q.planNote,null)
  }
})
test('PM-31 untested cases block despite a signed-looking field; read-only check rejects replay and drift',async t=>{
  const {root,call,packet,apply,d,folder}=fixture(t),file=join(d,'PLAN.md')
  const note='- 用户签收：本机已正式签收（2026-12-31，D-015）'
  fs.writeFileSync(file,note+'\n\n'+fs.readFileSync(file,'utf8'))
  apply({...packet,baseline:call('baseline').baseline})
  const q=await readQuality(loader(root),version,root),input=q.precheck
  assert.match(q.planNote,/D-015/)
  const report=call('check',input)
  assert.equal(report.recordedCasesPassed,false);assert.ok(report.blockers.length)
  assert.equal(report.signed,false);assert.equal(report.authorized,false)
  for(const [delta,reason] of [[{signed:true},/REQUEST/],[{head:null},/CONFLICT/],[{revision:0},/CONFLICT/],[{version:'2.4.0'},/TARGET/],[{planHash:'x'},/PLAN_CHANGED/],[{root:root+'x'},/ROOT/]])call('check',{...input,...delta},null,reason)
  fs.writeFileSync(file,fs.readFileSync(file,'utf8').replace(note,'- 用户签收：未签收'))
  call('check',input,null,/PLAN_CHANGED/)
  const changed=await readQuality(loader(root),version,root)
  assert.equal(changed.planNote,'未签收');assert.equal(changed.assessment,null);assert.equal(changed.precheck,null)
  assert.deepEqual(fs.readdirSync(folder),['000001.json'])
})
test('PM-29 isolated build matches installed 2.5.0; preview only relative test paths',()=>{
  assert.equal(compose({candidate:'2.5.0'}),src('dashboard/client.js'))
  const candidate=compose({candidate:'2.5.0'})
  assert.doesNotMatch(candidate,/MigrationPanel|ReviewPanel|routeDiagnostics|reviewRules/)
  assert.throws(()=>compose({candidate:'2.5'}),/UNKNOWN_CANDIDATE/)
  assert.ok(candidate.includes('localQuality:!hostId')&&candidate.includes('localQuality && !trialCache && h(QualityPanel')&&candidate.includes('board|quality-local|dispatch-local'))
  assert.ok(candidate.includes('h(QualityHandoff')&&!compose().includes('h(QualityHandoff'))
  const ctx={version,root:'/local',revision:0,head:null}
  for(const invalid of ['','a.js','/x.test.mjs','../a.test.mjs','a.test.mjs\na.test.mjs','a;exit.test.mjs'])assert.throws(()=>qualityRunIntent(ctx,invalid))
  assert.equal(qualityRunIntent(ctx,'tests/a.test.mjs').kind,'quality.preview.v1')
})
test('PM-29 panel to CLI: proposed files not executed, changed history and extra commands refused',t=>{
  const {root,call,folder,apply,packet}=fixture(t)
  const intent=qualityRunIntent({version,root,revision:0,head:null},'unsafe.test.mjs')
  fs.writeFileSync(join(root,'unsafe.test.mjs'),"import fs from 'node:fs';fs.writeFileSync('unexpected','ran')")
  const result=call('suite-preview',intent)
  assert.equal(result.executed,false);assert.equal(result.authorized,false);assert.equal(result.scope.length,1)
  assert.equal(fs.existsSync(folder),false);assert.equal(fs.existsSync(join(root,'unexpected')),false)
  call('suite-preview',{...intent,command:'run'},null,/REQUEST/)
  call('suite-preview',{...intent,files:['../outside.test.mjs']},null,/FILES/)
  apply(packet);call('suite-preview',intent,null,/CONFLICT/)
})
test('PM-29 legacy suite keeps unknown exit, rejects inconsistent metadata and excludes raw fields',()=>{
  const baseline='a'.repeat(64),id='11111111-2222-4444-8888-555555555555'
  const events=['pass','skip','fail'].map((result,i)=>({kind:'test',result,seq:i+1,case:'c'+i,run:id+':c'+i,baseline,evidence:'b'.repeat(64),actor:'qa',startedAt:'2026-01-01T00:00:00.000Z',endedAt:'2026-01-01T00:00:01.000Z',stdout:'private-text'}))
  const data={events,baseline,requirements:[{cases:['c0','c1','c2']}]}
  const legacy=qualityLatest(data)
  assert.equal(legacy.exitCode,null);assert.equal(legacy.skipped,1);assert.equal(legacy.failed,1);assert.equal(legacy.passed,1)
  assert.ok(!JSON.stringify(legacy).includes('private-text'))
  assert.equal(qualityLatest({...data,baseline:'c'.repeat(64)}).stale,true)
  for(const patch of [{evidence:'other'},{actor:'dev'},{endedAt:'fake'},{exitCode:0},{run:'other:c0'},{seq:7}]){
    assert.throws(()=>qualityLatest({...data,events:[{...events[0],...patch},...events.slice(1)]}),/HISTORY/)
  }
  assert.throws(()=>qualityLatest({...data,events:events.map(e=>({...e,exitCode:0}))}),/HISTORY/)
})
test('PM-31 reject truncated stories even without any linked tests',async t=>{
  const {root,d}=fixture(t)
  fs.appendFileSync(join(d,'PLAN.md'),'\n|PM-30|do|')
  const q=await readQuality(loader(root),version,root)
  assert.equal(q.mismatch,true);assert.equal(q.comparison.length,0);assert.equal(q.assessment,null)
})
test('PM-29 replay checks older reports before a valid last suite, including legacy snapshots',async t=>{
  const {root,folder,call,packet,apply}=fixture(t)
  const hash=s=>createHash('sha256').update(s).digest('hex')
  const id='a'.repeat(64);packet.change.requirements[0].cases=[id];apply(packet)
  const {checksum,...init}=JSON.parse(fs.readFileSync(join(folder,'000001.json')))
  const time=n=>`2025-01-01T00:00:0${n}.000Z`
  function write(delta){
    const data=structuredClone(init.data);let previous=null
    for(let i=1;i<=3;i++){
      if(i>1)data.events.push({seq:i-1,kind:'test',version,baseline:data.baseline,actor:'qa',evidence:id,case:id,startedAt:time(i*2-1),endedAt:time(i*2),run:`11111111-2222-4444-8888-55555555555${i}:`+id,result:'pass',...(i===2?delta:{exitCode:0})})
      const body={...init,revision:i,at:time(i*2),previous,data}
      const raw=JSON.stringify({...body,checksum:hash(JSON.stringify(body))})+'\n'
      fs.writeFileSync(join(folder,`00000${i}.json`),raw);previous=hash(raw)
    }
  }
  write({});assert.equal((await readQuality(loader(root),version,root)).latest.exitCode,0);assert.ok(call('status').assessment.readyForReview)
  for(const patch of [{exitCode:1},{startedAt:time(2)},{endedAt:'2099-01-01T00:00:00.000Z'}]){
    write(patch);await assert.rejects(readQuality(loader(root),version,root),/HISTORY/)
    call('status',{root,version},null,/HISTORY/)
  }
})
test('PM-31 empty, partial plan, malicious project, truncated, concurrent and damaged history',async t=>{
  const {root,folder,apply,packet,d,call}=fixture(t),load=loader(root)
  const empty=await readQuality(load,version,root)
  assert.equal(empty.revision,0);assert.equal(empty.comparison[0].expected,'b');assert.equal(empty.comparison[0].cases.length,0)
  apply(packet)
  const initial=await readQuality(load,version,root)
  assert.equal(initial.comparison[0].cases[0].result,'missing');assert.equal(initial.latest,null)
  fs.writeFileSync(join(d,'PLAN.md'),'编号|前置与操作|预期\n---|---|---\nPM-29|a|b\nPM-30|c|d')
  assert.equal(call('status').assessment,null)
  const drift=await readQuality(load,version,root)
  assert.equal(drift.missing[0],'PM-30');assert.equal(drift.comparison.length,0);assert.equal(drift.latest,null)
  await assert.rejects(readQuality(load,version,root+'-other'),/PROJECT/)
  await assert.rejects(readQuality(async()=>({truncated:true}),version,root),/LIST/)
  let count=0
  await assert.rejects(readQuality(p=>p.endsWith('quality-local')&&++count===2?null:load(p),version,root),/CONFLICT/)
  const file=join(folder,'000001.json'),row=JSON.parse(fs.readFileSync(file));row.checksum='bad';fs.writeFileSync(file,JSON.stringify(row))
  await assert.rejects(readQuality(load,version,root),/HISTORY/)
})
test('PM-29 archived pass is not proof of the latest attempt on unchanged sources',async t=>{
  const {root,call,packet,apply,invoke,sources}=fixture(t)
  // External fault selector is deliberately outside the selected source files.
  fs.writeFileSync(join(root,'two.test.mjs'),`import fs from 'node:fs';import test from 'node:test';import {n} from './lib.mjs'
    const fault=fs.readFileSync('fault','utf8')
    if(fault==='incomplete')process.exit(0)
    if(fault==='interrupted')fs.writeFileSync('ready','1')
    if(fault)setInterval(()=>{},500)
    test('a',()=>{});test('b',()=>{})`)
  const inject=value=>fs.writeFileSync(join(root,'fault'),value)
  inject('');packet.baseline=call('baseline').baseline
  const cli='quality-run.mjs',files=['--trust','two.test.mjs']
  const preview=args=>JSON.parse(invoke(cli,['preview',version,...args]).stdout).baseline.digest
  const discover=JSON.parse(invoke(cli,['run',version,preview(files),...files]).stdout)
  packet.change.requirements[0].cases=discover.cases.map(c=>c.id)
  const argsFor=head=>['--timeout-ms','1500','--after',head,packet.baseline,'qa',...sources,...files]
  const args=argsFor(apply(packet).head),key=preview(args)
  const passed=JSON.parse(invoke(cli,['run',version,key,...args]).stdout)
  assert.equal(passed.status,'passed')
  const upload=(base,report)=>({...packet,base,change:{kind:'report',digest:report.baseline.digest,actor:'qa',report}})
  const saved=apply(upload(1,passed)),bound=argsFor(saved.head),digest=preview(bound)
  const {qualitySnapshot}=candidateData()
  for(const fault of ['timeout','interrupted','incomplete']){
    inject(fault)
    const watcher=fs.watch(root,(_,file)=>{if(file==='ready'){watcher.close();child.kill('SIGINT')}})
    const child=spawn(process.execPath,[tool(cli),'run',version,digest,...bound],{cwd:root})
    let text='';child.stdout.on('data',b=>{text+=b})
    try{assert.deepEqual(await once(child,'close'),[1,null])}finally{watcher.close()}
    const report=JSON.parse(text)
    assert.equal(report.status,fault);assert.equal(report.baseline.binding.project,packet.baseline)
    assert.notEqual(report.runId,passed.runId)
    call('review',upload(2,report),null,/INCOMPLETE/)
    const {q}=await qualitySnapshot(loader(root),version,root,new AbortController().signal,true)
    assert.equal(q.head,saved.head);assert.equal(q.latest.id,passed.runId)
    const check=call('check',q.precheck)
    assert.equal(check.recordedCasesPassed,true);assert.equal(check.authorized,false);assert.equal(check.signed,false)
    assert.equal(q.assessment.readyForReview,true);assert.deepEqual(check.blockers,['attempt-reconciliation','latest-attempt-evidence'])
    assert.deepEqual(check.unarchived.at(-1),{runId:report.runId,status:fault})
    if(fault==='incomplete')assert.deepEqual(check.unarchived.map(a=>a.status),['timeout','interrupted','incomplete'])
    assert.ok(check.requires.includes('latest-attempt-evidence'))
    for(const result of [check,call('status')]){
      assert.equal(result.assessmentScope,'archived-records-only')
      assert.equal(result.latestAttemptVerified,false);assert.equal(result.latestAttemptStatus,fault)
      assert.equal(result.latestRunId,report.runId)
    }
    const built=compose({candidate:version})
    assert.match(built,/归档用例通过；最新执行未核实/);assert.match(built,/q\?\.precheck&&h\('p',null,t\('qAttempt'\)\)/)
  }
})
test('PM-29 lost report: same-head old packet and code fail; rerun restores evidence',async t=>{
  const {root,call,packet,apply,invoke,sources}=fixture(t)
  const fault=join(root,'fault'),file='two.test.mjs',cli='quality-run.mjs'
  fs.writeFileSync(join(root,file),`import fs from 'node:fs';import test from 'node:test';import {n} from './lib.mjs'
    test('a',()=>{if(fs.readFileSync('fault','utf8')){fs.writeFileSync('reached','yes');throw Error('injected')}})
    test('b',()=>{})`)
  fs.writeFileSync(fault,'');packet.baseline=call('baseline').baseline
  const command=head=>{
    const args=[...(head?['--after',head,packet.baseline,'qa',...sources]:[]),'--trust',file]
    return ['run',version,JSON.parse(invoke(cli,['preview',version,...args]).stdout).baseline.digest,...args]
  }
  const pass=head=>{
    const result=invoke(cli,command(head));assert.equal(result.status,0,result.stderr)
    const report=JSON.parse(result.stdout);assert.equal(report.status,'passed');return report
  }
  packet.change.requirements[0].cases=pass().cases.map(c=>c.id)
  const upload=(base,report)=>({...packet,base,change:{kind:'report',digest:report.baseline.digest,actor:'qa',report}})
  const archived=pass(apply(packet).head),saved=apply(upload(1,archived))
  const pending=pass(saved.head),draft=upload(2,pending),before=call('review',draft)
  fs.writeFileSync(fault,'fail')
  const lost=spawnSync(process.execPath,[tool(cli),...command(saved.head)],{cwd:root,stdio:['ignore','ignore','pipe'],timeout:10000})
  assert.equal(lost.status,1);assert.equal(lost.stdout,null);assert.equal(fs.readFileSync(join(root,'reached'),'utf8'),'yes')
  call('review',{...draft,change:{...draft.change,report:null}},null,/SCOPE/)
  call('review',upload(2,archived),null,/BINDING/)
  call('review',draft,null,/ATTEMPT_MISMATCH/)
  call('apply',draft,before.code,/ATTEMPT_MISMATCH/)
  assert.equal(before.assessmentScope,'proposed-records-only');assert.equal(before.latestAttemptVerified,false)
  assert.equal(before.latestAttemptStatus,'passed');assert.ok(before.requires.includes('latest-attempt-evidence'))
  assert.equal(before.authorized,false)
  const read=()=>readQuality(loader(root),version,root),prior=await read()
  assert.equal(prior.head,saved.head);assert.equal(prior.latest.id,archived.runId)
  const check=call('check',prior.precheck)
  assert.equal(check.latestAttemptVerified,false);assert.ok(check.requires.includes('latest-attempt-evidence'))
  assert.equal(check.latestAttemptStatus,'failed');assert.deepEqual(check.blockers,['attempt-reconciliation','latest-attempt-evidence'])
  assert.deepEqual(check.unarchived,[{runId:check.latestRunId,status:'failed'}])
  call('acceptance',prior.precheck,null,/BLOCKED/)
  // Discard the pending preview. Only use output captured directly from a new run.
  fs.writeFileSync(fault,'')
  const fresh=pass(saved.head),next=upload(2,fresh)
  assert.equal(fresh.baseline.digest,pending.baseline.digest);assert.notEqual(fresh.runId,pending.runId)
  call('apply',next,before.code,/REVIEW/)
  const restored=apply(next),current=await read()
  assert.equal(restored.assessmentScope,'archived-records-only');assert.equal(restored.latestAttemptVerified,true)
  assert.equal(restored.authorized,false);assert.equal(restored.signed,false)
  assert.equal(current.revision,3);assert.equal(current.head,restored.head);assert.equal(current.latest.id,fresh.runId)
  call('review',upload(3,pending),null,/BINDING/);call('check',prior.precheck,null,/CONFLICT/)
  const result=call('check',current.precheck)
  assert.equal(result.recordedCasesPassed,true);assert.equal(result.latestAttemptVerified,true)
  assert.equal(result.latestRunId,fresh.runId);assert.deepEqual(result.blockers,['attempt-reconciliation'])
  assert.deepEqual(result.unarchived,check.unarchived);assert.notEqual(result.attemptHead,check.attemptHead)
  const proof=call('acceptance',current.precheck)
  assert.equal(proof.record.status,'reconciliation-required');assert.equal(proof.signed,false)
  assert.ok(proof.markdown.includes(check.latestRunId));assert.ok(proof.markdown.includes(result.attemptHead))
  const path=join(root,'.product','iterations','v'+version,'ACCEPTANCE.md')
  fs.writeFileSync(path,proof.markdown,{flag:'wx'})
  assert.equal(call('acceptance',current.precheck).record.status,'reconciliation-required')
  const evidenceDir=join(dirname(path),'reconciliation-evidence'),evidencePath=join(evidenceDir,check.latestRunId+'.md')
  fs.mkdirSync(evidenceDir)
  const note=`# ${check.latestRunId} / injected-fault\n\nfixture fault selector injected; removed and retested`
  fs.writeFileSync(evidencePath,note)
  const evidence=createHash('sha256').update(note).digest('hex')
  const reconcile={...packet,base:3,change:{kind:'reconcile',runId:check.latestRunId,author:'lead',reviewer:'qa',cause:'injected-fault',evidence}}
  for(const [delta,reason] of [[{reviewer:'Lead'},/RECONCILE_REVIEWER/],[{runId:fresh.runId},/RECONCILE_RUN/],[{evidence:''},/RECONCILE_EVIDENCE/]])
    call('review',{...reconcile,change:{...reconcile.change,...delta}},null,reason)
  const review=call('review',reconcile)
  assert.equal(review.row.retest,fresh.runId)
  call('apply',{...reconcile,change:{...reconcile.change,reviewer:'other'}},review.code,/REVIEW/)
  fs.appendFileSync(evidencePath,'!');call('apply',reconcile,review.code,/RECONCILE_EVIDENCE/)
  fs.writeFileSync(evidencePath,note)
  const savedAudit=call('apply',reconcile,review.code)
  assert.equal(savedAudit.remaining,0);assert.equal(savedAudit.identityVerified,false)
  call('apply',reconcile,review.code,/RECONCILE_RUN/)
  const reviewed=call('check',current.precheck)
  assert.equal(reviewed.head,current.head);assert.equal(reviewed.attemptHead,result.attemptHead)
  assert.equal(reviewed.reconciliationHead,savedAudit.reconciliationHead);assert.deepEqual(reviewed.blockers,[])
  const revised=call('acceptance',current.precheck)
  assert.equal(revised.record.status,'stale');assert.match(revised.markdown,/已对账异常：1/)
  assert.equal(revised.signed,false);assert.equal(revised.authorized,false)
  assert.equal(call('status').pendingReconciliations,0)
  fs.appendFileSync(evidencePath,'!');call('check',current.precheck,null,/RECONCILE_EVIDENCE/)
  fs.writeFileSync(evidencePath,note)
  const row=join(dirname(path),'reconciliation-local','000001.json')
  fs.appendFileSync(row,' ');call('check',current.precheck,null,/RECONCILE_HISTORY/)
  assert.equal(result.authorized,false);assert.equal(result.signed,false)
})
test('PM-30 fresh multi-case report persists only after exact review, plan drift blocks',async t=>{
  const {root,call,folder,packet,apply,d,invoke,sources}=fixture(t)
  const run=(...args)=>JSON.parse(invoke('quality-run.mjs',[...args,'--trust','two.test.mjs']).stdout)
  const digest=run('preview',version).baseline.digest,report=run('run',version,digest)
  packet.change.requirements[0].cases=report.cases.map(r=>r.id)
  const {code,authorized}=call('review',packet);assert.equal(authorized,false);assert.equal(fs.existsSync(folder),false)
  call('apply',{...packet,baseline:'c'.repeat(64)},code,/BASELINE/)
  const first=apply(packet);assert.equal(first.revision,1);call('apply',packet,code,/CONFLICT/)
  const upload=(digest,report)=>({...packet,base:1,change:{kind:'report',digest,report,actor:'qa'}})
  call('review',upload(digest,report),null,/BINDING/)
  const binding=['--after',first.head,packet.baseline,'qa',...sources]
  const key=run('preview',version,...binding).baseline.digest
  const newer=run('run',version,key,...binding)
  const corrupt=structuredClone(newer);corrupt.baseline.scope[0].sha256='b'.repeat(64)
  call('review',upload(key,corrupt),null,/DIGEST/)
  call('review',upload(key,{...newer,startedAt:'2001-01-01T00:00:00.000Z'}),null,/STALE_RUN/)
  const approval=call('review',upload(key,newer));assert.equal(approval.added[0].startedAt,newer.startedAt)
  assert.equal(apply(upload(key,newer)).revision,2)
  call('review',{...packet,base:2,change:{kind:'event',event:{kind:'fix',id:'D',actor:'dev',evidence:'ok',seq:999}}},null,/FIELDS/)
  const r=call('status');assert.equal(r.assessment.coverage.length,2);assert.equal(r.assessment.readyForReview,true);assert.equal(r.assessment.signed,false)
  const snapshot=await readQuality(loader(root),version,root)
  assert.equal(snapshot.mismatch,false);assert.deepEqual(JSON.parse(JSON.stringify(snapshot.assessment)),r.assessment)
  const {latest,comparison}=snapshot
  const verified=call('check',snapshot.precheck)
  assert.equal(verified.recordedCasesPassed,true);assert.equal(verified.signed,false);assert.equal(verified.authorized,false)
  assert.equal(verified.identityVerified,false);assert.equal(verified.fullProjectVerified,false)
  assert.deepEqual(verified.coverage,r.assessment.coverage)
  assert.equal(latest.id,newer.runId);assert.equal(latest.evidence,key);assert.equal(latest.exitCode,0)
  assert.equal(latest.startedAt,newer.startedAt);assert.equal(latest.endedAt,newer.endedAt)
  assert.equal(latest.total,2);assert.equal(latest.passed,2);assert.equal(latest.stale,false)
  assert.equal(comparison[0].operation,'a');assert.equal(comparison[0].expected,'b')
  assert.deepEqual(JSON.parse(JSON.stringify(comparison[0].cases)),r.assessment.coverage)
  fs.appendFileSync(join(root,'lib.mjs'),'\n// drift')
  call('check',snapshot.precheck,null,/SOURCE_CHANGED/)
  const stale=call('status');assert.equal(stale.sourceChanged,true);assert.equal(stale.assessment,null)
  assert.equal(stale.fullProjectVerified,false);assert.notEqual(stale.baseline,packet.baseline)
  fs.appendFileSync(join(d,'PLAN.md'),' changed');assert.equal(call('status').assessment,null)
  assert.equal((await readQuality(loader(root),version,root)).assessment,null)
  call('review',{...packet,base:2},null,/PLAN_CHANGED/)
})
test('PM-31 strict IDs and quality comparisons agree on all four working plans',async()=>{
  for(const [minor,first,count] of [[4,19,7],[5,29,4],[6,33,5],[7,38,5]]){
    const ver=`2.${minor}.0`,plan=src(`.product/iterations/v${ver}/PLAN.md`)
    const expected=Array.from({length:count},(_,i)=>'PM-'+(first+i))
    assert.deepEqual(planIds(plan),expected)
    const view=await readQuality(async p=>p.endsWith('PLAN.md')?plan:null,ver,'/fixture')
    assert.equal(view.mismatch,false);assert.deepEqual(Array.from(view.comparison,r=>r.id).sort(),expected)
  }
})
test('PM-31 isolated CLI registers the V2.4 plan only with all seven stories',async t=>{
  const {root,call,packet,apply}=fixture(t),ver='2.4.0',p=join(root,'.product')
  fs.writeFileSync(join(p,'STATUS.md'),'- 当前版本：2.3.0\n- 目标版本：2.4.0\n')
  const d=join(p,'iterations','v'+ver),plan=src('.product/iterations/v2.4.0/PLAN.md')
  fs.mkdirSync(d);fs.writeFileSync(join(d,'PLAN.md'),plan)
  const scope={root,version:ver},base=call('baseline',scope)
  assert.deepEqual(base.requirements,Array.from({length:7},(_,i)=>'PM-'+(19+i)))
  packet.version=ver;packet.baseline=base.baseline
  packet.change.requirements=base.requirements.slice(0,6).map(id=>({id,cases:['case-'+id]}))
  call('review',packet,null,/COVERAGE/)
  packet.change.requirements.push({id:'PM-25',cases:['case-PM-25']})
  assert.equal(apply(packet).revision,1)
  const view=await readQuality(loader(root),ver,root)
  assert.equal(view.comparison.length,7);assert.equal(view.assessment.readyForReview,false)
  assert.equal(call('status',scope).assessment.readyForReview,false)
  fs.appendFileSync(join(d,'PLAN.md'),'\n\n|PM-26|partial|')
  call('baseline',scope,null,/PLAN_FORMAT/)
  assert.equal((await readQuality(loader(root),ver,root)).assessment,null)
})
test('PM-31 prose never hides malformed requirements or ambiguous fences',async()=>{
  const table='编号|前置与操作|预期\n---|---|---\nPM-29|a|b'
  const cmd="`node --test --test-name-pattern='a|b' suite.mjs`"
  const block='```text\nA → B\n```'
  assert.deepEqual(planIds([block,table,cmd].join('\r\n\r\n')),['PM-29'])
  for(const suffix of ['```text','```text\nPM-30|x|y\n```','```text\n~~~\n```','~~~','|','|PM-30|',cmd+'|PM-30|x',cmd.slice(0,-1),'`'+cmd+'`','PM-30|'+cmd+'|y']){
    const plan=table+'\n\n'+suffix
    assert.throws(()=>planIds(plan),/PLAN_FORMAT/)
    const view=await readQuality(async p=>p.endsWith('PLAN.md')?plan:null,version,'/fixture')
    assert.equal(view.mismatch,true);assert.equal(view.comparison.length,0)
  }
})
test('PM-31 reject detached rows and separators inside code in either table',async()=>{
  const table='编号|前置与操作|预期\n---|---|---\nPM-29|a|b',cmd='`node --test x|y`'
  const results='\n\n编号|实际与证据|结论\n---|---|---\nPM-29|'
  assert.deepEqual(planIds(table+'\nPM-30|`ok`|pass'),['PM-29','PM-30'])
  for(const suffix of ['\n\nPM-30','\n\nPM-30 '+cmd,'\n\n\\'+cmd,'\n\n'+cmd+cmd,'\nPM-30|'+cmd,results+cmd,results+'x\\|y','\nPM-30|x\\|y']){
    const plan=table+suffix
    assert.throws(()=>planIds(plan),/PLAN_FORMAT/)
    const view=await readQuality(async p=>p.endsWith('PLAN.md')?plan:null,version,'/fixture')
    assert.equal(view.mismatch,true);assert.equal(view.assessment,null)
  }
})
test('PM-31 strict plan rejects partial, duplicate, empty and broken rows; complete mapping succeeds',t=>{
  const {call,packet,d,apply}=fixture(t)
  const plan=join(d,'PLAN.md'),text=fs.readFileSync(plan,'utf8')
  for(const suffix of ['\nPM-29|a|c','\nPM-30|c|','\nPM-31|only','\nPM-A|x|y','\n\nPM-30|x|y','\n\n'+text])
    assert.throws(()=>planIds(text+suffix),/PLAN_FORMAT/)
  fs.appendFileSync(plan,'\nPM-30|c|d')
  packet.baseline=call('baseline').baseline
  call('review',packet,null,/COVERAGE/)
  packet.change.requirements.push({id:'PM-31',cases:['other']})
  call('review',packet,null,/COVERAGE/)
  packet.change.requirements[1].id='PM-30'
  assert.equal(apply(packet).revision,1)
  assert.equal(call('status').assessment.readyForReview,false)
})
test('PM-29 source paths are independent, bounded, local and never inferred from a packet',t=>{
  const {root,invoke,packet,call}=fixture(t)
  fs.symlinkSync(join(root,'lib.mjs'),join(root,'alias.mjs'))
  fs.writeFileSync(join(root,'secret.js'),'NOT_FOR_OUTPUT')
  for(const name of ['alias.mjs','../lib.mjs','.env','secret.js','two.test.mjs','/lib.mjs']){
    const r=invoke('quality-store.mjs',['baseline','--sources',name,'two.test.mjs'],{root,version})
    assert.equal(r.status,1);assert.equal(r.stdout,'');assert.doesNotMatch(r.stderr,/NOT_FOR_OUTPUT|secret.js/)
  }
  call('review',{...packet,sources:['secret.js']},null,/CONFLICT/)
  const code=call('review',packet).code
  fs.appendFileSync(join(root,'lib.mjs'),'\n')
  call('apply',packet,code,/BASELINE/);assert.equal(call('status').revision,0)
})
test('PM-29 import drift before, during or after execution cannot produce current evidence',t=>{
  const {root,invoke,packet,apply,sources,call}=fixture(t)
  const lib=join(root,'lib.mjs'),suite=join(root,'two.test.mjs')
  fs.appendFileSync(suite,";import fs from 'node:fs';fs.appendFileSync('lib.mjs','\\n// edit')")
  packet.baseline=call('baseline').baseline
  const head=apply(packet).head
  const run=(...args)=>JSON.parse(invoke('quality-run.mjs',[...args,'--after',head,packet.baseline,'qa',...sources,'--trust','two.test.mjs']).stdout)
  const key=run('preview',version).baseline.digest
  fs.appendFileSync(lib,'\n// drift')
  assert.equal(run('run',version,key).reason,'source-changed')
  fs.writeFileSync(lib,'export const n=1')
  assert.equal(run('run',version,key).reason,'source-changed')
  packet.baseline=call('baseline').baseline
  const fresh=run('preview',version).baseline.digest
  const changed=run('run',version,fresh);assert.equal(changed.status,'changed')
  call('review',{...packet,base:1,change:{kind:'report',actor:'qa',digest:fresh,report:changed}},null,/BASELINE/)
})
test('PM-29 bound test selection cannot omit a file or rewrite and restore an import',t=>{
  const {root,invoke,packet,apply,sources,call}=fixture(t)
  fs.appendFileSync(join(root,'two.test.mjs'),";import fs from 'node:fs';const original=fs.readFileSync('lib.mjs');fs.writeFileSync('lib.mjs','');fs.writeFileSync('lib.mjs',original)")
  packet.baseline=call('baseline').baseline
  const head=apply(packet).head
  const run=(...args)=>JSON.parse(invoke('quality-run.mjs',[...args,'--after',head,packet.baseline,'qa',...sources,'--trust','two.test.mjs']).stdout)
  const key=run('preview',version).baseline.digest
  assert.equal(run('run',version,key).status,'changed')
  assert.equal(fs.readFileSync(join(root,'lib.mjs'),'utf8'),'export const n=1')
  fs.writeFileSync(join(root,'more.test.mjs'),"throw Error('not executed')")
  sources.push('more.test.mjs');packet.baseline=call('baseline').baseline
  assert.equal(run('preview',version).reason,'sources')
})
test('PM-30 real failure, read-only handoff, repair, independent rerun, closure and recurrence',t=>defectLifecycle(t,false))
test('PM-30 unresolved attempts block close and recheck until individually reconciled',t=>defectLifecycle(t,true))
async function defectLifecycle(t,withGaps){
  const {root,call,packet,apply,invoke,sources,folder}=fixture(t)
  const read=()=>readQuality(loader(root),version,root)
  const fault=join(root,'fault')
  fs.writeFileSync(fault,'')
  fs.writeFileSync(join(root,'two.test.mjs'),`import test from 'node:test';import fs from 'node:fs';import {n} from './lib.mjs'
    const mode=fs.readFileSync('fault','utf8')
    if(mode==='incomplete')process.exit(0)
    test('a',()=>{if(n!==2||mode==='failed')throw Error('FAIL')})`)
  function execute(actor,head,baseline){
    const flags=actor?['--after',head,baseline,actor,...sources]:[]
    const run=(...args)=>JSON.parse(invoke('quality-run.mjs',[...args,...flags,'--trust','two.test.mjs']).stdout)
    const digest=run('preview',version).baseline.digest
    return run('run',version,digest)
  }
  function record(actor,expected){
    const {baseline,head,revision}=call('status'),report=execute(actor,head,baseline)
    assert.equal(report.status,expected)
    apply({root,version,base:revision,baseline,change:{kind:'report',actor,report,digest:report.baseline.digest}})
  }
  const fields={actor:'qa',id:'D1',task:'T1',owner:'dev',steps:'check return value',evidence:'ref-1'}
  const draft=async kind=>{
    const q=await read();assert.equal(q.actions.length,1);assert.equal(q.actions[0].kind,kind)
    return qualityDraft({...q,version,root},q.actions[0],fields)
  }
  const submit=intent=>{
    const before=fs.readdirSync(folder),p=call('event-preview',intent)
    assert.deepEqual(fs.readdirSync(folder),before);assert.equal(p.authorized,false);assert.equal(p.executed,false)
    assert.equal(p.needsReview,true);assert.equal(p.code,undefined)
    const change=JSON.parse(p.packet),review=call('review',change)
    assert.deepEqual(p.added,review.added);assert.deepEqual(p.result,review.result)
    assert.equal(JSON.stringify(change),p.packet)
    call('apply',change,review.code);assert.deepEqual(call('status').data.events.at(-1),p.added[0])
  }
  async function reconcileBefore(kind){
    if(!withGaps)return
    const intent=await draft(kind),old=JSON.parse(call('event-preview',intent).packet),code=call('review',old).code
    const {head,baseline,revision}=call('status'),before=await read()
    const gaps=['failed','incomplete'].map(status=>{
      fs.writeFileSync(fault,status)
      const report=execute('qa',head,baseline)
      assert.equal(report.status,status)
      call('apply',old,code,/ATTEMPT_MISMATCH/)
      return {status,runId:report.runId}
    })
    fs.writeFileSync(fault,'')
    assert.equal(call('status').head,head)
    assert.equal(before.assessment.issues[0].state,kind==='close'?'retest':'closed')
    assert.deepEqual(call('check',before.precheck).unarchived,gaps)
    record('qa','passed')
    const next=await read(),fresh=await draft(kind)
    assert.equal(next.revision,revision+1);assert.notEqual(fresh.event.run,intent.event.run)
    call('apply',old,code,/CONFLICT/)
    const direct={root,version,baseline,base:next.revision,change:{kind:'event',event:fresh.event}}
    const dir=join(dirname(folder),'reconciliation-evidence');fs.mkdirSync(dir,{recursive:true})
    for(const [i,{runId,status}] of gaps.entries()){
      const check=call('check',next.precheck)
      assert.equal(check.latestAttemptVerified,true);assert.deepEqual(check.unarchived,gaps.slice(i))
      assert.ok(check.blockers.includes('attempt-reconciliation'))
      assert.equal(call('status').pendingReconciliations,2-i)
      call('event-preview',fresh,null,/RECONCILE_REQUIRED/)
      call('review',direct,null,/RECONCILE_REQUIRED/);call('apply',direct,code,/RECONCILE_REQUIRED/)
      call('acceptance',next.precheck,null,/BLOCKED/)
      const note=`# ${runId} / fixture-fault\n\nInjected ${status} before ${kind}; selector cleared, verified ${next.latest.id}.`
      fs.writeFileSync(join(dir,runId+'.md'),note,{flag:'wx'})
      const evidence=createHash('sha256').update(note).digest('hex')
      const out=apply({...direct,change:{kind:'reconcile',runId,author:'lead',reviewer:'qa',cause:'fixture-fault',evidence}})
      assert.equal(out.remaining,1-i);assert.equal(out.signed,false)
    }
    const checked=call('check',next.precheck)
    assert.deepEqual(checked.unarchived,[]);assert.equal(checked.reconciledCount,kind==='close'?2:4)
    assert.equal(checked.head,next.head);assert.equal(checked.recordedCasesPassed,false)
    assert.ok(checked.blockers.includes(kind==='close'?'defect:D1':'recheck:D1'))
    call('apply',direct,code,/REVIEW/)
  }
  packet.baseline=call('baseline').baseline
  packet.change.requirements[0].cases=execute().cases.map(c=>c.id)
  apply(packet);record('qa','failed')
  const failed=await read();assert.equal(failed.latest.exitCode,1);assert.equal(failed.latest.failed,1)
  assert.equal(failed.comparison[0].cases[0].result,'fail')
  const initial=await draft('defect')
  const task={id:'T1',design:'D',owner:'dev',title:'Fix',criteria:'Pass',depends:'',status:'doing',evidence:''}
  let base=0
  function saveBoard(kind,item){
    const input={root,change:{version,base,kind,item}}
    const review=invoke('board-cli.mjs',['review'],input);assert.equal(review.status,0,review.stderr)
    const saved=invoke('board-cli.mjs',['apply',JSON.parse(review.stdout).code],input);assert.equal(saved.status,0,saved.stderr)
    assert.equal(JSON.parse(saved.stdout).revision,++base)
  }
  call('event-preview',initial,null,/TASK_LINK/)
  saveBoard('batch',[
    ...['PM-29','PM-30'].map(id=>({kind:'requirement',item:{id,title:'test',expected:'ok',status:'active',priority:'P0'}})),
    {kind:'design',item:{id:'D',requirement:'PM-29',title:'Spec',proposal:'test',review:''}},
    {kind:'design',item:{id:'E',requirement:'PM-30',title:'Other',proposal:'test',review:''}},
    {kind:'task',item:task},{kind:'task',item:{...task,id:'T2',design:'E'}}])
  for(const delta of [{task:'T3'},{task:'T2'},{owner:'other'}])call('event-preview',{...initial,event:{...initial.event,...delta}},null,/TASK_LINK/)
  const proposed=call('event-preview',initial),request=JSON.parse(proposed.packet),approval=call('review',request)
  assert.equal(proposed.links.revision,1);assert.deepEqual(approval.links,proposed.links)
  saveBoard('scope','updated');call('apply',request,approval.code,/REVIEW/)
  saveBoard('restore',1)
  call('event-preview',{...initial,command:'run'},null,/REQUEST/)
  call('event-preview',{...initial,head:'b'.repeat(64)},null,/CONFLICT/)
  call('event-preview',{...initial,event:{...initial.event,requirement:'PM-30'}},null,/ACTION/)
  submit(initial);call('event-preview',initial,null,/CONFLICT/)
  const start=await draft('start');assert.equal(start.event.actor,'dev')
  call('event-preview',{...start,event:{...start.event,actor:'qa'}},null,/ACTION/)
  submit(start);const fix=await draft('fix');call('event-preview',fix,null,/FIX/)
  fs.writeFileSync(join(root,'lib.mjs'),'export const n=2');submit(fix)
  const fixed=await read();assert.equal(fixed.actions.length,0);assert.equal(fixed.latest.stale,true)
  assert.equal(fixed.comparison[0].cases[0].result,'stale')
  record('dev','passed');assert.equal((await read()).actions.length,0)
  record('qa','passed');const close=await draft('close')
  saveBoard('task',{...task,owner:'qa'})
  call('event-preview',close,null,/TASK_LINK/)
  saveBoard('task',task)
  call('event-preview',{...close,event:{...close.event,run:initial.event.run}},null,/ACTION/)
  const oldClose=JSON.parse(call('event-preview',close).packet),approvalCode=call('review',oldClose).code
  const pendingClose=call('status'),repeat=execute('qa',pendingClose.head,pendingClose.baseline)
  call('apply',oldClose,approvalCode,/ATTEMPT_MISMATCH/)
  call('event-preview',close,null,/ATTEMPT_MISMATCH/)
  apply({root,version,base:pendingClose.revision,baseline:pendingClose.baseline,change:{kind:'report',actor:'qa',report:repeat,digest:repeat.baseline.digest}})
  await reconcileBefore('close')
  submit(await draft('close'))
  const closed=(await read()).assessment
  assert.equal(closed.issues[0].state,'closed');assert.equal(closed.readyForReview,true);assert.equal(closed.signed,false)
  const checkInput=(await read()).precheck
  assert.deepEqual(call('check',checkInput).unarchived,[])
  assert.deepEqual(call('check',checkInput).blockers,[])
  assert.equal(call('acceptance',checkInput).record.status,'missing')
  saveBoard('task',{...task,design:'E'})
  const drift=call('check',checkInput)
  assert.equal(drift.recordedCasesPassed,false);assert.equal(call('status').assessment.readyForReview,false)
  assert.deepEqual(drift.blockers,['requirement:D1','anchor:D1']);assert.equal(drift.identityVerified,false)
  saveBoard('task',task)
  const last=join(root,'.product','iterations','v'+version,'board','000007.json'),original=fs.readFileSync(last,'utf8')
  const edited=JSON.parse(original);edited.board.tasks[0].owner='other';fs.writeFileSync(last,JSON.stringify(edited))
  call('check',checkInput,null,/BOARD_HISTORY/);fs.writeFileSync(last,original)
  fs.writeFileSync(join(root,'lib.mjs'),'export const n=2;');record('qa','passed')
  await reconcileBefore('recheck')
  submit(await draft('recheck'))
  const verified=call('acceptance',(await read()).precheck)
  assert.equal(verified.signed,false);assert.deepEqual(verified.blockers,[])
  if(withGaps)assert.match(verified.markdown,/已对账异常：4/)
  fs.writeFileSync(join(root,'lib.mjs'),'export const n=1');record('qa','failed')
  const reopened=await read();assert.equal(reopened.assessment.issues[0].state,'open');assert.equal(reopened.assessment.readyForReview,false)
  assert.equal(reopened.actions[0].kind,'start');assert.equal(reopened.revision,withGaps?14:12)
  assert.equal(call('status').pendingReconciliations,0)
  call('acceptance',reopened.precheck,null,/BLOCKED/)
  const again=await draft('start')
  saveBoard('task',{...task,title:'Different task'})
  call('event-preview',again,null,/TASK_LINK/)
  saveBoard('restore',0);saveBoard('restore',7)
  call('event-preview',again,null,/TASK_LINK/)
  assert.deepEqual(call('check',reopened.precheck).links.blockers,['anchor:D1'])
}
test('PM-30 wrong root, links, edited snapshots and incomplete append fail closed',t=>{
  const {root,call,folder,packet,apply}=fixture(t)
  call('review',{...packet,root:root+'2'},null,/ROOT/)
  apply(packet);fs.appendFileSync(join(folder,'000001.json'),'X');call('status',undefined,null,/INVALID/)
  fs.writeFileSync(join(folder,'.pending-x'),'');call('status',undefined,null,/HISTORY/)
  const b=fixture(t);fs.symlinkSync(folder,b.folder);b.call('review',b.packet,null,/ENOTDIR|ELOOP/)
})
