// Local, trusted Linux workspace. Sequence, not wall time, orders concurrent starts.
// A damaged tail or abandoned lock requires reconciliation; never repair implicitly.
import fs from 'node:fs'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'

const {O_RDONLY,O_DIRECTORY,O_NOFOLLOW,O_NONBLOCK}=fs.constants
const hash=text=>createHash('sha256').update(text).digest('hex')
const check=(ok,reason='ATTEMPT_HISTORY')=>{if(!ok)throw Error(reason)}
const max=1024,bytes=1024
const file=n=>String(n).padStart(6,'0')+'.json'
const statuses=new Set(['passed','failed','skipped','incomplete','empty','timeout','interrupted','changed','limit','spawn','runner-error'])
let held=null

function directory(version,create,fn){
  const root=process.cwd(),fds=[]
  check(process.platform==='linux'&&root!=='/'&&root!==homedir()&&typeof version==='string'&&/^\d{1,6}\.\d{1,6}\.\d{1,6}$/.test(version),'ATTEMPT_PATH')
  let path=root
  try{
    for(const part of ['.product','iterations','v'+version,'attempt-local']){
      const target=path+'/'+part
      if(create&&part==='attempt-local'){
        try{fs.mkdirSync(target,{mode:0o700});fs.fsyncSync(fds.at(-1))}
        catch(e){if(e.code!=='EEXIST')throw e}
      }
      try{fds.push(fs.openSync(target,O_RDONLY|O_NOFOLLOW|O_DIRECTORY))}
      catch(e){
        if(!create&&part==='attempt-local'&&e.code==='ENOENT')return null
        throw Error('ATTEMPT_PATH')
      }
      path='/proc/self/fd/'+fds.at(-1)
    }
    const context={root,version,path,fd:fds.at(-1)}
    verifyPath(context)
    const result=fn(context)
    verifyPath(context)
    return result
  }finally{for(const fd of fds.reverse())fs.closeSync(fd)}
}
function verifyPath({root,version,path}){
  check(process.cwd()===root&&fs.realpathSync(path)===`${root}/.product/iterations/v${version}/attempt-local`,'ATTEMPT_PATH')
}
function verifyLock(ctx){
  verifyPath(ctx)
  const stat=fs.lstatSync(ctx.path+'/.lock',{bigint:true,throwIfNoEntry:false})
  const own=fs.fstatSync(ctx.lock,{bigint:true})
  check(stat?.isFile()&&stat.nlink===1n&&stat.dev===own.dev&&stat.ino===own.ino,'ATTEMPT_BUSY')
}
export function withLock(version,fn){
  check(!held,'ATTEMPT_BUSY')
  return directory(version,true,ctx=>{
    const lock=ctx.path+'/.lock'
    try{ctx.lock=fs.openSync(lock,'wx',0o600)}catch{throw Error('ATTEMPT_BUSY')}
    held=ctx
    try{
      fs.fsyncSync(ctx.fd)
      const result=fn()
      check(!result?.then,'ATTEMPT_SYNC')
      return result
    }finally{
      held=null
      try{verifyLock(ctx);fs.unlinkSync(lock);fs.fsyncSync(ctx.fd)}finally{fs.closeSync(ctx.lock)}
    }
  })
}

function count(ctx){
  if(ctx===held)verifyLock(ctx)
  const dir=fs.opendirSync(ctx.path)
  let n=0,item
  try{
    while((item=dir.readSync())){
      if(item.name==='.lock'){check(ctx===held,'ATTEMPT_BUSY');continue}
      check(++n<=max,'ATTEMPT_LIMIT')
      check(item.isFile()&&/^\d{6}\.json$/.test(item.name))
    }
  }finally{dir.closeSync()}
  return n
}
function read(path){
  const before=fs.lstatSync(path,{bigint:true,throwIfNoEntry:false})
  check(before?.isFile()&&before.nlink===1n&&before.size>0n&&before.size<=BigInt(bytes))
  const fd=fs.openSync(path,O_RDONLY|O_NONBLOCK|O_NOFOLLOW)
  try{
    const buf=Buffer.alloc(bytes+1),size=fs.readSync(fd,buf)
    const stat=fs.fstatSync(fd,{bigint:true})
    check(stat.dev===before.dev&&stat.ino===before.ino&&stat.ctimeNs===before.ctimeNs&&BigInt(size)===before.size)
    try{
      const row=JSON.parse(buf.toString('utf8',0,size))
      check(buf.subarray(0,size).equals(Buffer.from(JSON.stringify(row)+'\n')))
      return row
    }catch{throw Error('ATTEMPT_HISTORY')}
  }finally{fs.closeSync(fd)}
}
const isHash=x=>typeof x==='string'&&/^[a-f0-9]{64}$/.test(x)
function validate(row,state){
  const {runId,startedAt,digest,head,project,status,reportHash}=row??{}
  const key={runId,startedAt,digest,head,project}
  check(typeof runId==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(runId))
  check(typeof startedAt==='string'&&Number.isFinite(Date.parse(startedAt))&&new Date(startedAt).toISOString()===startedAt)
  check([digest,head,project].every(isHash))
  if(status==='running'){
    check(reportHash===null&&!state.ids.has(runId))
    state.ids.add(runId)
  }else{
    check(statuses.has(status)&&isHash(reportHash))
    check(state.last?.status==='running'&&Object.keys(key).every(k=>state.last[k]===key[k]),'ATTEMPT_SUPERSEDED')
  }
  const attempt={...key,status,reportHash}
  check(JSON.stringify(attempt)===JSON.stringify(row))
  const body={root:state.root,version:state.version,seq:++state.n,previous:state.head,attempt}
  state.head=hash(JSON.stringify(body));state.last=attempt
  return {...body,checksum:state.head}
}
function replay(ctx){
  const n=count(ctx),state={root:hash(ctx.root),version:ctx.version,n:0,head:null,last:null,ids:new Set()}
  const runs=new Map()
  for(let i=1;i<=n;i++){
    const record=read(ctx.path+'/'+file(i))
    check(JSON.stringify(validate(record?.attempt,state))===JSON.stringify(record))
    runs.set(state.last.runId,state.last)
  }
  check(count(ctx)===n,'ATTEMPT_BUSY')
  return {...state,runs:[...runs.values()]}
}
export function attemptHistory(version){
  const snapshot=ctx=>{
    const {head,runs}=replay(ctx)
    return {head,runs}
  }
  return (held&&held.version===version?snapshot(held):directory(version,false,snapshot))??{head:null,runs:[]}
}
export function latest(version){
  return attemptHistory(version).runs.at(-1)??null
}
function append(version,{runId,startedAt,baseline},status,reportHash){
  const ctx=held
  check(ctx&&ctx.version===version,'ATTEMPT_LOCK')
  const state=replay(ctx)
  check(state.n+(status==='running'?2:1)<=max,'ATTEMPT_LIMIT')
  const row=validate({runId,startedAt,digest:baseline?.digest,head:baseline?.binding?.head,project:baseline?.binding?.project,status,reportHash},state)
  const text=JSON.stringify(row)+'\n',path=ctx.path+'/'+file(state.n)
  check(Buffer.byteLength(text)<=bytes,'ATTEMPT_LIMIT')
  verifyLock(ctx)
  const fd=fs.openSync(path,'wx',0o600)
  try{fs.writeFileSync(fd,text);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  fs.fsyncSync(ctx.fd)
  verifyLock(ctx)
  check(JSON.stringify(read(path))===JSON.stringify(row))
  return row.attempt
}
export function start(version,run){return append(version,run,'running',null)}
export function finish(version,report){
  check(statuses.has(report?.status))
  return append(version,report,report.status,hash(JSON.stringify(report)))
}
