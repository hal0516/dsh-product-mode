// Manual, local CLI only. A review digest detects stale/mismatched input;
// it is not a credential or a substitute for human authorization.
import fs from 'node:fs'
import path from 'node:path'
import { homedir } from 'node:os'
import { createRequire } from 'node:module'
import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
const { emptyBoard, validateBoard, applyChange, applyRequest, boardTarget } = createRequire(import.meta.url)('./board.js')
const LIMIT = 256 * 1024, INPUT = 40 * 1024
const flags = fs.constants
const dirs = []
const check = (ok, reason) => { if (!ok) throw new Error(reason) }
const exact = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k))

function readText(fd, limit) {
  const data = Buffer.allocUnsafe(limit + 1)
  let size = 0, n
  while ((n = fs.readSync(fd, data, size, data.length - size, null))) {
    size += n
    check(size <= limit, 'SIZE')
  }
  return new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(data.subarray(0,size))
}

// Walk only known components. On Linux pin each parent for subsequent operations.
function directory(name, optional = false) {
  const stat = fs.lstatSync(name,{throwIfNoEntry:false})
  if (!stat && optional) return null
  check(stat?.isDirectory(), 'DIRECTORY')
  if (process.platform !== 'linux') return name
  const fd = fs.openSync(name, flags.O_RDONLY | flags.O_DIRECTORY | flags.O_NOFOLLOW)
  dirs.push(fd)
  return `/proc/self/fd/${fd}`
}
function file(name) {
  const regular = s => s.isFile() && s.nlink === 1 && s.size <= LIMIT
  check(regular(fs.lstatSync(name)), 'FILE')
  const fd = fs.openSync(name, flags.O_RDONLY | flags.O_NOFOLLOW | flags.O_NONBLOCK)
  try {
    check(regular(fs.fstatSync(fd)), 'FILE')
    return readText(fd,LIMIT)
  } finally { fs.closeSync(fd) }
}
function project(version) {
  const root = process.cwd()
  check(root !== path.parse(root).root && root !== homedir() && fs.realpathSync('.') === root, 'ROOT')
  const product = directory('.product')
  file(path.join(product,'PRODUCT.md'))
  check(typeof version==='string' && version === boardTarget(file(path.join(product,'STATUS.md'))), 'TARGET')
  const iterations = directory(path.join(product,'iterations'))
  const plan = directory(path.join(iterations,`v${version}`))
  file(path.join(plan,'PLAN.md'))
  return path.join(plan,'board')
}

const filename = revision => String(revision).padStart(6,'0') + '.json'
function advance(board, change, dir) {
  if (change?.kind !== 'restore') return applyChange(board,change)
  const { version, base, item } = change
  check(exact(change,['version','base','kind','item']) && version === board.version && base === board.revision, 'CONFLICT')
  check(Number.isSafeInteger(item) && item >= 0 && item < base, 'RESTORE')
  // Earlier snapshots have already been replayed, including any earlier restore.
  const old = item ? JSON.parse(file(path.join(dir,filename(item)))).board : emptyBoard(version)
  check(old.version === version && old.revision === item, 'HISTORY')
  return validateBoard({...old, revision:base+1})
}
function replay(dir, version, hash, through=Infinity) {
  let board = emptyBoard(version)
  if (!dir) return board
  const names = fs.readdirSync(dir,{withFileTypes:true})
    .filter(entry => !(entry.isFile() && /^\.pending-[0-9a-f-]{36}$/.test(entry.name)))
    .map(entry => entry.name).sort()
  for (const name of names) {
    if(board.revision===through)break
    check(name === filename(board.revision+1) && /^\d{6}\.json$/.test(name), 'GAP')
    const text = file(path.join(dir,name))
    const record = JSON.parse(text)
    check(exact(record,['board','change','at']) && typeof record.at === 'string' &&
      new Date(record.at).toISOString() === record.at, 'HISTORY')
    check(Buffer.byteLength(JSON.stringify(record.change)) <= INPUT, 'SIZE')
    const next = advance(board,record.change,dir)
    check(isDeepStrictEqual(next,record.board), 'HISTORY')
    hash.update(text).update('\0')
    board = next
  }
  return board
}
function append(folder, dir, next, data, verify) {
  if (!dir) {
    // No recursive creation: another writer winning mkdir is a conflict.
    fs.mkdirSync(folder,{mode:0o700})
    dir = directory(folder)
  }
  const tmp = path.join(dir,`.pending-${randomUUID()}`)
  const fd = fs.openSync(tmp,'wx',0o600)
  let published = false
  try {
    try {
      fs.writeFileSync(fd,data)
      fs.fsyncSync(fd)
    } finally { fs.closeSync(fd) }
    verify(dir)
    check(file(tmp) === data, 'STAGING')
    fs.linkSync(tmp,path.join(dir,filename(next))) // atomic; never overwrite
    published = true
  } finally {
    try { fs.unlinkSync(tmp) } catch (e) {
      if (!published) throw e
      console.error('PUBLISHED: temporary link cleanup failed; inspect board before retrying')
    }
  }
}
// Independently supplied by the reviewing session, never read from the packet.
function currentPlan(packet,root,board){
  const rules=createRequire(import.meta.url)('./dispatch.js')
  check(packet.kind==='team.plan.v2','FORMAT')
  const raw=process.env.PM_TEAM_ROUTES
  check(raw&&raw.length<=65536,'CATALOG')
  const routes=rules.routesFrom(JSON.parse(raw))
  const plan=rules.validateDispatch(packet,root,board,routes)
  const canonical=routes.map(({key,efforts})=>JSON.stringify([key,[...efforts].sort()])).sort()
  return {...plan,routeDigest:hashChain(canonical)}
}
function historicalPlan(packet,root,board){
  const rules=createRequire(import.meta.url)('./dispatch.js')
  if(packet.kind!=='team.plan.v1')return rules.replayPlan(packet,root,board)
  // Frozen v1 byte format ONLY for previously issued receipt comparisons.
  const plan=rules.replayPlan({...packet,kind:'team.plan.v2'},root,board)
  for(const row of plan.assignments){
    const {tier,model,effort}=row.recommended
    row.recommended=model!=='auto'?{model,effort}:{
      model:['light','standard'].includes(tier)?'deepseek-account/deepseek-flash':'deepseek-account/deepseek-v4-pro',
      effort:tier==='reasoning'?'max':tier==='light'?'low':'high'}
  }
  return plan
}
// Serialize observations via a single append-only sequence per local version.
function runLog(mode,approval,input,request){
  const {ledger,observe}=createRequire(import.meta.url)('./team-run.mjs')
  const status=mode==='team-status'
  check(exact(request,status?['root','version']:['root','version','raw','event','revision']),'FORMAT')
  const {root,version}=request
  check(root===process.cwd(),'PROJECT')
  function inspect(){
    const folder=project(version)
    const inbox=directory(path.join(path.dirname(folder),'dispatch-local'))
    const log=path.join(inbox,'runs'),dir=directory(log,true)
    const state=ledger(),hash=createHash('sha256').update('team.run.v1\0').update(input)
    const boardDir=directory(folder),cache=new Map()
    const records=dir?fs.readdirSync(dir,{withFileTypes:true}).filter(e=>!(e.isFile()&&/^\.pending-[0-9a-f-]{36}$/.test(e.name))).map(e=>e.name).sort():[]
    function received(raw,current){
      check(typeof raw==='string','FORMAT')
      if(!current&&cache.has(raw))return cache.get(raw)
      const packet=JSON.parse(raw)
      check(packet.root===root&&packet.version===version,'PROJECT')
      check(['team.plan.v1','team.plan.v2'].includes(packet.kind),'FORMAT')
      const digest=createHash('sha256').update(packet.kind+'\0').update(raw).update('\0')
      const board=replay(boardDir,version,digest,current?Infinity:packet.base)
      const checkLive=current&&['reserve','retry','running'].includes(request.event?.action)
      const plan=checkLive?currentPlan(packet,root,board):historicalPlan(packet,root,board)
      const receipt=JSON.parse(file(path.join(inbox,packet.requestId.toLowerCase()+'.json')))
      if(checkLive)check(receipt.routeDigest===plan.routeDigest,'ROUTES_CHANGED')
      else if(receipt.routeDigest!==undefined)plan.routeDigest=receipt.routeDigest
      check(receipt.state==='received'&&receipt.started===false&&receipt.requestId===packet.requestId&&receipt.version===version&&receipt.base===packet.base&&receipt.code===digest.update(JSON.stringify(plan)).digest('hex'),'RECEIPT')
      cache.set(raw,packet)
      return packet
    }
    for(const name of records){
      check(name===filename(state.revision+1),'GAP')
      const text=file(path.join(dir,name)),entry=JSON.parse(text)
      const {checksum,...body}=entry
      check(checksum===hashChain(body)&&entry.previous===hashChain(state)&&typeof entry.id==='string'&&/^[a-f0-9]{32}$/.test(entry.id),'HISTORY')
      observe(state,received(entry.raw,false),entry.event,entry.id)
      hash.update(text)
    }
    if(status)return {state}
    check(request.revision===state.revision&&state.revision<999999,'CONFLICT')
    const reconcile=['stopped','release','late'].includes(request.event?.action)
    const packet=received(request.raw,!reconcile)
    const previous=hashChain(state)
    const code=hash.update(previous).digest('hex')
    const entry={raw:request.raw,event:request.event,id:code.slice(0,32),previous,at:new Date().toISOString()}
    entry.checksum=hashChain(entry)
    observe(state,packet,entry.event,entry.id)
    return {log,dir,state,code,entry}
  }
  const result=inspect()
  if(status)return result.state
  const {log,dir,state,code,entry}=result
  if(mode==='run-review')return {code,root,version,event:request.event,preview:state,provisional:true}
  check(code===approval,'REVIEW')
  append(log,dir,state.revision,JSON.stringify(entry),target=>{
    const fresh=inspect()
    check(fresh.code===code&&fresh.dir&&fs.realpathSync(fresh.dir)===fs.realpathSync(target),'CONFLICT')
  })
  const saved=JSON.parse(file(path.join(log,filename(state.revision))))
  check(isDeepStrictEqual(saved,entry),'RECEIPT')
  return {recorded:state,launched:false}
}
const hashChain=state=>createHash('sha256').update(JSON.stringify(state)).digest('hex')
// A local receipt is a duplicate guard, not authorization or proof of execution.
function dispatch(mode,approval,input,packet){
  const root=process.cwd()
  check(packet?.root===root,'PROJECT')
  check(packet.kind==='team.plan.v2','FORMAT')
  const {version,requestId,base}=packet
  function inspect(){
    const folder=project(version)
    const hash=createHash('sha256').update(packet.kind+'\0').update(input).update('\0')
    const board=replay(directory(folder,true),version,hash)
    const plan=currentPlan(packet,root,board)
    const code=hash.update(JSON.stringify(plan)).digest('hex')
    return {folder,plan,code}
  }
  const {folder,plan,code}=inspect()
  const receiptDir=path.join(path.dirname(folder),'dispatch-local')
  const name=requestId.toLowerCase()+'.json'
  let dir=directory(receiptDir,true)
  check(!dir || !fs.lstatSync(path.join(dir,name),{throwIfNoEntry:false}),'DUPLICATE')
  if(mode==='team-review')return {state:'preview',started:false,packet,plan,code}
  check(code===approval,'REVIEW')
  if(!dir){
    try{fs.mkdirSync(receiptDir,{mode:0o700})}catch(e){if(e.code!=='EEXIST')throw e}
    dir=directory(receiptDir)
  }
  const fresh=inspect()
  check(fresh.code===code && fs.realpathSync(dir)===fs.realpathSync(path.join(path.dirname(fresh.folder),'dispatch-local')),'CONFLICT')
  const receipt={state:'received',started:false,version,base,requestId,code,routeDigest:plan.routeDigest,at:new Date().toISOString(),tasks:packet.assignments.map(row=>row.task)}
  let fd
  try{fd=fs.openSync(path.join(dir,name),'wx',0o600)}catch(e){if(e.code==='EEXIST')throw Error('DUPLICATE');throw e}
  try{fs.writeFileSync(fd,JSON.stringify(receipt));fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  check(file(path.join(dir,name))===JSON.stringify(receipt),'RECEIPT')
  return receipt
}
// Read-only intent preview. A caller-supplied parent is not proof of lineage.
function intervention(input,packet){
  const keys=['kind','root','version','revision','request','task','run','attempt','actor','parent','action','note']
  check(exact(packet,keys)&&packet.kind==='team.intervene.v1'&&
    keys.every(k=>k==='revision'||k==='attempt'?Number.isSafeInteger(packet[k])&&packet[k]>0:typeof packet[k]==='string'),'FORMAT')
  const {root,version,revision,request,task,run,attempt,actor,parent,action,note}=packet
  const ref=/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/
  check(ref.test(actor)&&ref.test(parent)&&actor!==parent,'IDENTITY')
  check(/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(request)&&
    /^[A-Z][A-Z0-9-]{0,31}$/.test(task)&&/^[0-9a-f]{32}$/.test(run),'FORMAT')
  check(['supplement','pause','reassign'].includes(action),'ACTION')
  check(note.trim()&&note.length<=500&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(note),'NOTE')
  const snapshot=()=>runLog('team-status',undefined,input,{root,version})
  const state=snapshot()
  check(revision===state.revision,'CONFLICT')
  const item=state.items.find(row=>row.task===task)
  check(item&&item.request===request&&item.run===run&&item.attempt===attempt,'ATTEMPT')
  check(['running','blocked','returned'].includes(item.state),'TRANSITION')
  check(item.worker===actor,'IDENTITY')
  const board=replay(directory(project(version)),version,createHash('sha256'))
  check(board.revision===item.base&&isDeepStrictEqual(snapshot(),state),'CONFLICT')
  return {state:'preview',sent:false,executed:false,authorized:false,parentVerified:false,
    packet,current:item,warnings:['NOTE_IS_DATA','VERIFY_PARENT_CHILD_AND_RUN','RECHECK_LATEST_STATE','CONFIRM_BEFORE_ACTION','VERIFY_STOP_BEFORE_REASSIGN']}
}
function main(args) {
  const [mode,approval] = args
  check((['review','team-review','run-review','team-status','team-intervene'].includes(mode) && args.length === 1) ||
    (['apply','team-receive','run-record'].includes(mode) && args.length === 2 && /^[0-9a-f]{64}$/.test(approval)), 'Usage: review | apply <code> | team-review | team-receive <code> | team-status | team-intervene | run-review | run-record <code>')
  const input = readText(0,INPUT)
  const request = JSON.parse(input)
  if(mode==='team-intervene')return intervention(input,request)
  if(mode==='team-status'||mode.startsWith('run-'))return runLog(mode,approval,input,request)
  if(mode.startsWith('team-'))return dispatch(mode,approval,input,request)
  check(exact(request,['root','change']) && request.root===process.cwd(), 'PROJECT')
  const {change} = request
  const version = change?.version
  const folder = project(version)
  const dir = directory(folder,true)
  const digest = () => createHash('sha256').update(JSON.stringify([process.cwd(),version,input])).update('\0')
  const hash = digest()
  const before = replay(dir,version,hash)
  check(before.revision < 999999,'FULL')
  const after = change?.kind==='restore' ? advance(before,change,dir) : applyRequest(before,change)
  const data = JSON.stringify({board:after,change,at:new Date().toISOString()}) + '\n'
  check(Buffer.byteLength(data) <= LIMIT,'SIZE')
  const code = hash.update(JSON.stringify(after)).digest('hex')
  if (mode === 'review') return {root:process.cwd(),before,change,after,code}
  check(code === approval,'REVIEW')
  append(folder,dir,after.revision,data,staged => {
    const live = directory(project(version))
    const a = fs.statSync(staged), b = fs.statSync(live)
    check(a.dev === b.dev && a.ino === b.ino,'DIRECTORY')
    const current = digest()
    replay(live,version,current)
    check(current.update(JSON.stringify(after)).digest('hex') === code,'CONFLICT')
  })
  return {version,revision:after.revision}
}
try { console.log(JSON.stringify(main(process.argv.slice(2)),null,2)) }
catch (error) {
  console.error(error instanceof SyntaxError ? 'JSON' : error.code || error.message)
  process.exitCode = 1
} finally { for (const fd of dirs) fs.closeSync(fd) }
