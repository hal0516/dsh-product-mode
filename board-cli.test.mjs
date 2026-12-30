import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import { tmpdir } from 'node:os'
import { join, dirname, basename } from 'node:path'
import { fileURLToPath } from 'node:url'
import { spawnSync, execFile } from 'node:child_process'
import vm from 'node:vm'
import boardModel from './board.js'

const cli = fileURLToPath(new URL('./board-cli.mjs',import.meta.url))
const version = '2.3.0'
const change = (base=0,item='范围',kind='scope') => ({version,base,kind,item})
const encode = data => typeof data === 'string' || Buffer.isBuffer(data) ? data : JSON.stringify(data)
function fixture(t) {
  const parent = fs.realpathSync(tmpdir())
  const cwd = fs.mkdtempSync(join(parent,'board-test-'))
  t.after(() => {
    assert.equal(fs.realpathSync(cwd),cwd)
    assert.equal(dirname(cwd),parent)
    assert.match(basename(cwd),/^board-test-\w{6}$/)
    fs.rmSync(cwd,{recursive:true,force:true})
  })
  const product = join(cwd,'.product')
  const plan = join(product,'iterations','v'+version)
  const folder = join(plan,'board')
  const status = join(product,'STATUS.md')
  fs.mkdirSync(plan,{recursive:true})
  fs.writeFileSync(join(product,'PRODUCT.md'),'# Test')
  fs.writeFileSync(status,'- 当前版本：2.2.0\n- 目标版本：2.3.0\n')
  fs.writeFileSync(join(plan,'PLAN.md'),'# Plan')
  const packet = data => typeof data==='string'||Buffer.isBuffer(data) ? data : encode({root:cwd,change:data})
  const run = (data,...args) => {
    const result = spawnSync(process.execPath,[cli,...args],{cwd,input:packet(data),encoding:'utf8',timeout:10000})
    assert.ifError(result.error)
    return result
  }
  function ok(data,...args) {
    const result = run(data,...args)
    assert.equal(result.status,0,result.stderr)
    return JSON.parse(result.stdout)
  }
  function fails(data,...args) {
    const result = run(data,...args)
    assert.equal(result.status,1)
    assert.equal(result.stdout,'')
    return result.stderr.trim()
  }
  const review = data => ok(data,'review')
  const apply = data => ok(data,'apply',review(data).code)
  const record = n => join(folder,String(n).padStart(6,'0')+'.json')
  return {cwd,product,plan,folder,status,ok,fails,review,apply,record,packet}
}

test('review writes nothing; apply requires exact project, request and explicit code', t => {
  const a = fixture(t), b = fixture(t)
  const input = change()
  const {before,after,code} = a.review(input)
  assert.equal(before.revision,0)
  assert.equal(after.scope,'范围')
  assert.match(code,/^[a-f0-9]{64}$/)
  for (const args of [[],['apply'],['apply','--yes'],['apply','0'.repeat(64)],['apply',code,'--force']]) a.fails(input,...args)
  a.fails(change(0,'伪造'),'apply',code)
  a.fails(a.packet(input)+'\n','apply',code)
  a.fails('\uFEFF'+a.packet(input),'apply',code)
  assert.equal(b.fails(a.packet(input),'review'),'PROJECT')
  assert.equal(a.fails(encode(input),'review'),'PROJECT')
  b.fails(input,'apply',code)
  for (const root of [a,b]) assert(!fs.existsSync(root.folder))
  assert.deepEqual(a.ok(input,'apply',code),{version,revision:1})
  a.fails(input,'apply',code)
  const saved = JSON.parse(fs.readFileSync(a.record(1),'utf8'))
  assert.deepEqual(saved,{board:after,change:input,at:new Date(saved.at).toISOString()})
})

test('batch is one reviewable revision; restore appends and can itself be undone', t => {
  const a = fixture(t)
  const batch = change(0,[{kind:'scope',item:'范围'}, {kind:'requirement',item:{id:'R1',title:'测试',priority:'P1',status:'open',expected:'完成'}}],'batch')
  const preview = a.review(batch)
  assert.deepEqual(preview.change,batch)
  assert.equal(preview.after.revision,1)
  a.apply(batch)
  const first = fs.readFileSync(a.record(1))
  for (const item of [-1,0.5,1,2,'0']) a.fails(change(1,item,'restore'),'review')
  a.fails({...change(1,0,'restore'),extra:true},'review')
  const undo = change(1,0,'restore')
  a.fails(undo,'apply',preview.code)
  a.apply(undo)
  assert.equal(JSON.parse(fs.readFileSync(a.record(2))).board.requirements.length,0)
  a.apply(change(2,1,'restore'))
  assert.deepEqual(JSON.parse(fs.readFileSync(a.record(3))).board,{...preview.after,revision:3})
  assert.deepEqual(fs.readFileSync(a.record(1)),first)
  assert.equal(a.review(change(3,'继续')).before.revision,3)
})

// Exercise the real timer controller only; no React or DOM substitutes.
const scheduleTrial=vm.runInNewContext(fs.readFileSync(new URL('./selftest.js',import.meta.url),'utf8')+'\nscheduleTrial',
  {boardLabels:{},AbortController,setTimeout,clearTimeout})
test('ST-02: immediate stop, mid-run cancellation and late progress cannot affect retry',{timeout:3000},async()=>{
  const events=[],started=Promise.withResolvers(),late=Promise.withResolvers()
  const progress=n=>events.push(n),end=key=>events.push(key)
  scheduleTrial(()=>events.push('should not run'),progress,end)()
  const cancel=scheduleTrial(async(signal,report)=>{
    report(1);started.resolve(signal);await late.promise;report(2)
  },progress,end)
  const signal=await started.promise
  cancel();assert.equal(signal.aborted,true)
  const done=Promise.withResolvers()
  scheduleTrial(async(_,report)=>{late.resolve();report(3)},progress,key=>{end(key);done.resolve()})
  await done.promise
  assert.deepEqual(events,[1,3,'stPassed'])
})
test('ST-02: timeout aborts work once, suppresses late error and permits clean retry',{timeout:3000},async()=>{
  const events=[],late=Promise.withResolvers(),timed=Promise.withResolvers()
  let active
  scheduleTrial(async signal=>{active=signal;await late.promise;throw Error('late')},()=>{},
    (key,code)=>{events.push([key,code]);timed.resolve()},40)
  await timed.promise;assert.equal(active.aborted,true);late.resolve()
  await new Promise(resolve=>scheduleTrial(async()=>{},()=>{},key=>{events.push([key]);resolve()}))
  assert.deepEqual(events,[['stFailed','timeout'],['stPassed']])
})

test('parallel writers: exactly one winner on new directory and on existing baseline', async t => {
  const a = fixture(t)
  for (const base of [0,1]) {
    const attempts = ['A','B','C','D'].map(label => change(base,label+base))
    const codes = attempts.map(input => a.review(input).code)
    const results = await Promise.all(attempts.map((input,i) => new Promise(resolve => {
      const child = execFile(process.execPath,[cli,'apply',codes[i]],{cwd:a.cwd,timeout:10000},error=>resolve(error?.code ?? 0))
      child.stdin.end(a.packet(input))
    })))
    assert.deepEqual(results.slice().sort(),[0,1,1,1])
    assert.deepEqual(JSON.parse(fs.readFileSync(a.record(base+1))).change,attempts[results.indexOf(0)])
    assert.equal(fs.readdirSync(a.folder).length,base+1)
  }
})

test('valid but changed baseline invalidates review; tampering, gaps and unknown files halt replay', t => {
  const a = fixture(t)
  a.apply(change())
  const input = change(1,'next')
  const { code } = a.review(input)
  const saved = JSON.parse(fs.readFileSync(a.record(1)))
  const replacement = {...saved,board:{...saved.board,scope:'other'},change:change(0,'other')}
  fs.writeFileSync(a.record(1),encode(replacement))
  assert.equal(a.fails(input,'apply',code),'REVIEW')
  for (const invalid of ['{', {...saved,extra:1}, {...saved,at:'bad'}, {...saved,board:replacement.board}, {...saved,change:change(5)}, Buffer.alloc(256*1024+1)]) {
    fs.writeFileSync(a.record(1),encode(invalid))
    a.fails(input,'review')
  }
  fs.writeFileSync(a.record(1),encode(saved))
  fs.writeFileSync(a.record(3),encode(saved))
  assert.equal(a.fails(input,'review'),'GAP')
  assert(!fs.existsSync(a.record(2)))
  fs.writeFileSync(join(a.folder,'000000.json'),'{}')
  a.fails(input,'review')
})

test('missing root markers, ambiguous targets and traversal fail closed', t => {
  const a = fixture(t)
  for (const other of ['2.2.0','../2.3.0','v2.3.0','/tmp',null]) a.fails({...change(),version:other},'review')
  for (const bad of ['当前版本：2.3.0','目标版本：../2.3.0','目标版本：2.3.0\n目标版本：2.3.0','```\n目标版本：2.3.0\n```']) {
    fs.writeFileSync(a.status,bad)
    a.fails(change(),'review')
  }
  fs.writeFileSync(a.status,'目标版本：2.3.0')
  for (const path of [join(a.product,'PRODUCT.md'),a.status,join(a.plan,'PLAN.md')]) {
    const data = fs.readFileSync(path)
    assert.equal(dirname(path).startsWith(a.cwd),true)
    fs.unlinkSync(path)
    a.fails(change(),'review')
    fs.writeFileSync(path,data)
  }
  assert(!fs.existsSync(a.folder))
})

test('links at every level including existing history are never followed', t => {
  const a = fixture(t)
  a.apply(change())
  const input = change(1,'next')
  const code = a.review(input).code
  for (const path of [a.product,join(a.product,'PRODUCT.md'),a.status,dirname(a.plan),a.plan,join(a.plan,'PLAN.md'),a.folder,a.record(1)]) {
    const other = join(a.cwd,'original')
    assert.equal(fs.realpathSync(path),path)
    assert(path.startsWith(a.cwd+'/'))
    fs.renameSync(path,other)
    fs.symlinkSync(other,path)
    a.fails(input,'apply',code)
    assert.equal(fs.readlinkSync(path),other)
    fs.unlinkSync(path)
    fs.renameSync(other,path)
  }
  fs.linkSync(a.record(1),join(a.cwd,'alias'))
  a.fails(input,'review')
  assert(!fs.existsSync(a.record(2)))
})

test('failed publication cleans staging file and leaves previous record byte-for-byte intact', t => {
  const a = fixture(t)
  a.apply(change())
  const first = fs.readFileSync(a.record(1))
  const input = change(1,'next')
  const {code} = a.review(input)
  const mock = `import fs from 'node:fs'; fs.linkSync = () => { throw Error('DISK_FULL') }`
  const result = spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),cli,'apply',code],{cwd:a.cwd,input:a.packet(input),encoding:'utf8',timeout:10000})
  assert.equal(result.status,1)
  assert.match(result.stderr,/DISK_FULL/)
  assert.deepEqual(fs.readdirSync(a.folder),['000001.json'])
  assert.deepEqual(fs.readFileSync(a.record(1)),first)
  a.ok(input,'apply',code)
})

test('retargeting STATUS during staging cancels publication', t => {
  const a = fixture(t)
  const input = change()
  const {code} = a.review(input)
  const mock = `import fs from 'node:fs'; const sync = fs.fsyncSync; fs.fsyncSync = fd => {
    sync(fd); fs.writeFileSync('.product/STATUS.md','目标版本：2.4.0')
  }`
  const result = spawnSync(process.execPath,['--import','data:text/javascript,'+encodeURIComponent(mock),cli,'apply',code],{cwd:a.cwd,input:a.packet(input),encoding:'utf8',timeout:10000})
  assert.equal(result.status,1)
  assert.match(result.stderr,/TARGET/)
  assert.deepEqual(fs.readdirSync(a.folder),[])
})

test('UTF-8 byte bounds: reject invalid JSON/encoding, accept exactly 40 KiB stdin and 256 KiB record', t => {
  const a = fixture(t)
  const raw = a.packet(change())
  const exact = raw + ' '.repeat(40*1024-Buffer.byteLength(raw))
  for (const bad of ['', '{', 'null', Buffer.from([0xff]), exact+' ']) a.fails(bad,'review')
  a.apply(exact)
  const size = fs.statSync(a.record(1)).size
  fs.appendFileSync(a.record(1),' '.repeat(256*1024-size))
  a.review(change(1,'next'))
  fs.appendFileSync(a.record(1),' ')
  a.fails(change(1,'next'),'review')
})

// Pure view-model functions only. Real CLI and filesystem, not a browser test.
const ui=vm.runInNewContext(['workbench.js','overview.js'].map(name=>fs.readFileSync(new URL(name,import.meta.url),'utf8')).join('\n')+'\n;({wbStats,wbPacket,wbGaps,wbLatest,wbRequest,wbPreview,wbDraftState,wbTrace,wbRestoreDiff})',{boardModel,TextEncoder})
function loadFor(a){
  return async name=>{
    const path=join(a.cwd,name)
    if(!fs.existsSync(path)) return null
    if(path===a.folder) return {entries:fs.readdirSync(path).map(name=>({name,type:'file'})),truncated:false}
    return fs.readFileSync(path,'utf8')
  }
}
test('PM-11 to 17: draft → CLI review → real snapshot → refresh → restore → re-open',async t=>{
  const a=fixture(t),load=loadFor(a)
  const base=(await ui.wbLatest(load,version)).board
  const risk={id:'RISK-1',title:'失败',owner:'QA',review:'保存后',level:'R3',status:'verify',action:'复测',evidence:''}
  const steps=[{kind:'scope',item:'C04'},
    {kind:'requirement',item:{id:'PM-16',title:'受控编辑',expected:'不覆盖',status:'active',priority:'P0'}},
    {kind:'design',item:{id:'D-1',requirement:'PM-16',title:'预览',proposal:'核对版本',review:'待用户审查'}},
    {kind:'task',item:{id:'T-1',design:'D-1',owner:'QA',title:'复测',criteria:'并发仅一次',status:'done',evidence:'隔离复测',depends:''}},
    {kind:'risk',item:risk}]
  const input=ui.wbPacket(a.cwd,ui.wbRequest(base,steps))
  const draft={board:base,steps,editor:null,restore:null}
  const preview=ui.wbPreview(base,steps)
  assert.equal(ui.wbStats(preview).done,1);assert.ok(ui.wbStats(preview).high)
  const review=a.review(input)
  assert.deepEqual(review.after,JSON.parse(JSON.stringify(preview)))
  assert.equal(review.root,a.cwd);assert.equal(fs.existsSync(a.folder),false)
  a.ok(input,'apply',review.code)
  const stored=await ui.wbLatest(load,version)
  assert.equal(ui.wbDraftState(draft,stored,true),'saved')
  assert.equal(ui.wbDraftState({...draft,editor:{}},stored,true),'stale')
  assert.equal(ui.wbDraftState(draft,{board:base},false),'stale')
  assert.equal(ui.wbDraftState({...draft,steps:steps.slice(1)},stored,true),'stale')
  const close={...risk,status:'closed'}
  assert.equal(a.fails(change(1,close,'risk'),'review'),'EVIDENCE')
  a.apply(change(1,{...close,evidence:'复验通过；后续监控'},'risk'))
  assert.equal(ui.wbStats((await ui.wbLatest(load,version)).board).open,0)
  a.apply(change(2,{...risk,status:'open',action:'出现新反例'},'risk'))
  assert.equal(ui.wbStats((await ui.wbLatest(load,version)).board).open,1)
  a.apply(ui.wbPacket(a.cwd,change(3,1,'restore')))
  assert.equal((await ui.wbLatest(load,version)).board.risks[0].status,'verify')
})
test('PM-16 reject mismatched snapshot, extra file, partial index and oversized envelope',async t=>{
  const a=fixture(t),load=loadFor(a)
  a.apply(change())
  const saved=JSON.parse(fs.readFileSync(a.record(1)))
  fs.writeFileSync(a.record(1),JSON.stringify({...saved,board:{...saved.board,scope:'错值'}}))
  await assert.rejects(ui.wbLatest(load,version),/history/)
  fs.writeFileSync(a.record(1),JSON.stringify(saved))
  fs.writeFileSync(join(a.folder,'stray'),'')
  await assert.rejects(ui.wbLatest(load,version),/gap/)
  await assert.rejects(ui.wbLatest(()=>({truncated:true}),version),/partial/)
  assert.throws(()=>ui.wbPacket(a.cwd,change(0,'测'.repeat(14000))),/TOO_LARGE/)
})
test('PM-18 coverage gaps are not signoff, explicit targets only',()=>{
  const plan=fs.readFileSync(new URL('./.product/iterations/v2.3.0/PLAN.md',import.meta.url),'utf8')
  const base=boardModel.emptyBoard(version)
  const gaps=ui.wbGaps(base,plan)
  assert.equal(gaps.wbGap.length,9);assert.ok(gaps.wbGap.includes('PM-18'))
  assert.ok(ui.wbGaps(base,null).wbUnclear)
  assert.equal(boardModel.boardTarget('目标版本：2.3.0（提案）'),null)
  assert.equal(boardModel.boardTarget('当前版本：2.2.0；目标：2.3.0'),null)
})

test('PM-11/14: rc.1 history, pending reviews, recheck after change, restore and stale draft',async t=>{
  const a=fixture(t), load=loadFor(a)
  const first=fs.readFileSync(new URL('./.product/iterations/v2.3.0/board/000001.json',import.meta.url))
  fs.mkdirSync(a.folder);fs.writeFileSync(a.record(1),first)
  const old=(await ui.wbLatest(load,version)).board
  assert.equal(old.decisions,undefined);assert.equal(ui.wbStats(old).pending,0)
  const design={id:'D-16',requirement:'PM-16',title:'审核',proposal:'先展示差异',review:'待审'}
  const task={id:'T-16',design:'D-16',title:'核对差异',owner:'QA',criteria:'一致',depends:'',status:'done',evidence:'E3 复测'}
  const row={id:'Q-1',subject:'D-16',title:'评审',owner:'产品',status:'pending',basis:''}
  const edits=[{kind:'design',item:design},{kind:'task',item:task},{kind:'decision',item:row}]
  a.apply(ui.wbPacket(a.cwd,ui.wbRequest(old,edits)))
  const second=(await ui.wbLatest(load,version)).board
  assert.equal(ui.wbStats(second).pending,1)
  assert.equal(ui.wbTrace(second,'PM-16').map(r=>r.id).join(','),'D-16,T-16,Q-1')
  assert.equal(ui.wbTrace(second,'PM-16')[1].evidence,'E3 复测')
  assert.equal(ui.wbGaps(second,'').wbReviewGap[0],'D-16')
  for (const status of ['recorded','changes']) assert.equal(a.fails(change(2,{...row,status},'decision'),'review'),'BASIS')
  assert.equal(a.fails(change(2,{...row,subject:'PM-16'},'decision'),'review'),'REFERENCE')
  a.apply(change(2,{...row,status:'recorded',basis:'会议纪要'},'decision'))
  const third=(await ui.wbLatest(load,version)).board
  assert.equal(ui.wbStats(third).pending,0);assert.equal(ui.wbGaps(third,'').wbReviewGap.length,0)
  assert.equal(ui.wbDraftState({board:second,steps:edits,restore:null},{board:third},true),'stale')
  a.apply(change(3,{...design,proposal:'改变方案'},'design'))
  const fourth=(await ui.wbLatest(load,version)).board
  assert.equal(ui.wbStats(fourth).pending,1);assert.equal(fourth.decisions[0].basis,'')
  assert.deepEqual([...ui.wbRestoreDiff(fourth,old).ids],['D-16','T-16','Q-1'])
  a.apply(change(4,1,'restore'))
  assert.deepEqual((await ui.wbLatest(load,version)).board.requirements[0].id,'PM-16')
  assert.equal(a.review(change(5,'下一轮')).before.decisions,undefined)
  assert.deepEqual(fs.readFileSync(a.record(1)),first)
})

test('PM-12: extra, changed, absent and unrelated requirements remain distinct',()=>{
  const plan='编号|前置与操作|预期\n---|---|---\nR-1|操作|原标准\nR-2|测试|预期'
  const board=boardModel.emptyBoard(version)
  board.requirements=[{id:'R-1',expected:'新标准'},{id:'R-3',expected:'补充'}]
  const gaps=ui.wbGaps(board,plan)
  assert.equal(gaps.wbGap.join(','),'R-2');assert.equal(gaps.wbChanged.join(','),'R-1');assert.equal(gaps.wbExtra.join(','),'R-3')
})

function copyFirst(t){
  const a=fixture(t)
  fs.mkdirSync(a.folder)
  fs.copyFileSync(new URL('./.product/iterations/v2.3.0/board/000001.json',import.meta.url),a.record(1))
  return a
}
test('PM-16: two independent drafts, stale approval rejected, explicit reconciliation preserves both edits',async t=>{
  const a=copyFirst(t),load=loadFor(a)
  const left=(await ui.wbLatest(load,version)).board,right=(await ui.wbLatest(load,version)).board
  const edit=(b,fields)=>[{kind:'requirement',item:{...b.requirements[0],...fields}}]
  const first=ui.wbRequest(left,edit(left,{priority:'P0'}))
  const steps=edit(right,{status:'active'}),second=ui.wbRequest(right,steps)
  const one=a.review(first),two=a.review(second)
  a.ok(first,'apply',one.code)
  assert.equal(a.fails(second,'apply',two.code),'CONFLICT')
  const current=await ui.wbLatest(load,version)
  assert.equal(ui.wbDraftState({board:right,steps,restore:null},current,true),'stale')
  assert.equal(current.board.requirements[0].priority,'P0')
  assert.equal(current.board.requirements[0].status,'open')
  assert.equal(fs.existsSync(a.record(3)),false)
  const revised=ui.wbRequest(current.board,edit(current.board,{status:'active'}))
  const next=a.review(revised);assert.notEqual(next.code,two.code)
  a.ok(revised,'apply',next.code)
  const final=(await ui.wbLatest(load,version)).board
  assert.equal(final.revision,3)
  assert.deepEqual(structuredClone(final.requirements[0]),{...right.requirements[0],priority:'P0',status:'active'})
})
test('PM-13: Q-16 draft counts 1→0→1, trace, criteria change and undo',async t=>{
  const a=copyFirst(t),load=loadFor(a),base=(await ui.wbLatest(load,version)).board
  const item={id:'Q-16',subject:'PM-16',title:'受控编辑',owner:'QA',status:'pending',basis:''}
  const steps=[{kind:'decision',item}],preview=()=>ui.wbPreview(base,steps)
  assert.equal(ui.wbStats(preview()).pending,1)
  assert.equal(ui.wbTrace(preview(),'PM-16')[0].id,'Q-16')
  steps.push({kind:'decision',item:{...item,status:'recorded',basis:' '}})
  assert.throws(preview,/BASIS/)
  steps[1].item.basis='核对差异'
  assert.equal(ui.wbStats(preview()).pending,0)
  steps.push({kind:'requirement',item:{...base.requirements[0],expected:'临时新标准'}})
  assert.equal(ui.wbStats(preview()).pending,1)
  assert.equal(preview().decisions[0].basis,'')
  assert.deepEqual(a.review(ui.wbRequest(base,steps)).after,structuredClone(preview())) // normalize VM prototypes
  steps.pop();assert.equal(ui.wbStats(preview()).pending,0)
  steps.length=0;assert.deepEqual(preview(),base)
  assert.deepEqual((await ui.wbLatest(load,version)).board,base)
})
test('PM-16/17: close, reopen, discard, inspect restore #0 without writing #2',async t=>{
  const a=copyFirst(t),load=loadFor(a),base=(await ui.wbLatest(load,version)).board
  const item={id:'RK-16',title:'误投',owner:'QA',level:'R3',action:'复核',review:'提交前',status:'closed',evidence:''}
  const steps=[{kind:'risk',item}],preview=()=>ui.wbPreview(base,steps)
  assert.throws(preview,/EVIDENCE/)
  item.evidence='隔离复测';assert.equal(ui.wbStats(preview()).open,0)
  steps.push({kind:'risk',item:{...item,status:'open'}})
  assert.equal(ui.wbStats(preview()).open,1);assert.equal(ui.wbStats(preview()).high,true)
  steps.length=0;assert.deepEqual(preview(),base)
  const {after}=a.review(change(1,0,'restore'))
  assert.deepEqual([...ui.wbRestoreDiff(base,after).ids],['PM-16'])
  assert.equal(after.requirements.length,0)
  assert.deepEqual(fs.readdirSync(a.folder),['000001.json'])
  assert.deepEqual((await ui.wbLatest(load,version)).board,base)
})

test('ST-01/02: trial data replays without project reads, cache sharing or valid handoff',async t=>{
  const source=fs.readFileSync(new URL('./selftest.js',import.meta.url),'utf8')
  const make=vm.runInNewContext(source.slice(0,source.indexOf('async function trialSteps'))+'\ntrialFixture',{boardLabels:{},boardModel})
  const one=make(),two=make(),a=fixture(t)
  assert.notEqual(one.record.board,two.record.board)
  one.trialCache.set('sample',1);assert.equal(two.trialCache.size,0)
  assert.equal(await one.load('.product/STATUS.md'),null)
  assert.equal(await one.load('.product/iterations/v2.3.0/board/000001.json'),null)
  const {board,change}=one.record
  assert.deepEqual(board,boardModel.applyChange(boardModel.emptyBoard(board.version),change))
  assert.equal(JSON.parse(await one.load('.product/iterations/v0.0.0/board/000001.json')).board.requirements[0].id,'PM-16')
  assert.equal(a.fails(ui.wbPacket(one.root,change),'review'),'PROJECT')
  assert.equal(fs.existsSync(a.folder),false)
})

test('PM-15/17: stale evidence rejected for new requests, old snapshots still replay',async t=>{
  const a=copyFirst(t),load=loadFor(a)
  const design={id:'D',requirement:'PM-16',title:'设计',proposal:'A',review:''}
  const task={id:'T',design:'D',title:'实现',owner:'QA',criteria:'A',depends:'',status:'done',evidence:'A通过'}
  const risk={id:'R',title:'故障',owner:'QA',review:'上线前',level:'R1',action:'验证X',status:'closed',evidence:'X通过'}
  a.apply(change(1,[{kind:'design',item:design},{kind:'task',item:task},{kind:'risk',item:risk}],'batch'))
  const base=(await ui.wbLatest(load,version)).board
  const changed=[{kind:'task',item:{...task,criteria:'B',evidence:' A通过 '}},{kind:'risk',item:{...risk,level:'R4'}},{kind:'risk',item:{...risk,action:'验证Y'}}]
  for(const step of changed){
    assert.throws(()=>ui.wbPreview(base,[step]),/STALE_EVIDENCE/)
    assert.equal(a.fails(ui.wbRequest(base,[step]),'review'),'STALE_EVIDENCE')
    assert.equal(a.fails(ui.wbRequest(base,[step]),'apply','0'.repeat(64)),'STALE_EVIDENCE')
    assert.doesNotThrow(()=>ui.wbPreview(base,[{kind:step.kind,item:{...step.item,evidence:'复测新条件'}}]))
  }
  const reopen={kind:'risk',item:{...risk,status:'open',level:'R4',evidence:''}}
  assert.equal(ui.wbStats(ui.wbPreview(base,[reopen])).high,true)
  assert.throws(()=>ui.wbPreview(base,[reopen,changed[1]]),/STALE_EVIDENCE/)
  const verify={kind:'risk',item:{...risk,id:'R2',status:'verify',evidence:'复测已完成'}}
  assert.doesNotThrow(()=>ui.wbPreview(base,[verify,{kind:'risk',item:{...verify.item,status:'closed'}}]))
  const legacy=ui.wbRequest(base,changed.slice(0,2))
  const board=boardModel.applyChange(base,legacy)
  fs.writeFileSync(a.record(3),JSON.stringify({board,change:legacy,at:new Date().toISOString()}),{flag:'wx'})
  assert.equal((await ui.wbLatest(load,version)).board.revision,3)
  assert.equal(a.review(change(3,'继续')).before.revision,3)
})
