// Only paths independently supplied by the local operator, never a project packet.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
const hash=v=>createHash('sha256').update(v).digest('hex')
const check=(ok,code='SOURCES')=>{if(!ok)throw Error(code)}

export {planIds} from './quality-history.js'

function readSource(root,name,budget){
  const parts=name.split('/'),fds=[]
  let dir=root
  const {O_RDONLY,O_DIRECTORY,O_NONBLOCK,O_NOFOLLOW}=fs.constants
  try{
    for(const part of parts.slice(0,-1)){
      const fd=fs.openSync(dir+'/'+part,O_RDONLY|O_DIRECTORY|O_NOFOLLOW)
      fds.push(fd);dir='/proc/self/fd/'+fd
    }
    const p=dir+'/'+parts.at(-1),before=fs.lstatSync(p,{bigint:true})
    check(before.isFile()&&before.nlink===1n&&before.size<=1048576n&&Number(before.size)<=budget)
    const fd=fs.openSync(p,O_RDONLY|O_NONBLOCK|O_NOFOLLOW);fds.push(fd)
    const same=()=>{
      const live=fs.fstatSync(fd,{bigint:true})
      check(live.dev===before.dev&&live.ino===before.ino&&live.ctimeNs===before.ctimeNs&&live.nlink===1n,'SOURCE_CHANGED')
    }
    same()
    const buf=Buffer.alloc(Number(before.size)+1);let n,size=0
    while(size<buf.length&&(n=fs.readSync(fd,buf,size,buf.length-size)))size+=n
    same();check(size===Number(before.size),'SOURCE_CHANGED')
    const epoch=hash([before.dev,before.ino,before.ctimeNs,before.mtimeNs].join(':'))
    return {id:hash(path.join(root,name)),sha256:hash(buf.subarray(0,size)),size,epoch,test:name.endsWith('.test.mjs')}
  }finally{for(const fd of fds.reverse())fs.closeSync(fd)}
}

export function projectScope(version,names){
  const root=process.cwd()
  check(process.platform==='linux'&&root!=='/'&&root!==homedir()&&fs.realpathSync('.')===root&&/^\d+\.\d+\.\d+$/.test(version))
  check(Array.isArray(names)&&names.length>0&&names.length<=256&&new Set(names).size===names.length)
  const sorted=[...names].sort()
  for(const name of sorted)check(typeof name==='string'&&name.length<=240&&/\.(?:[cm]?[jt]sx?|py|css|html|vue|svelte)$/.test(name)&&
    !/(?:secret|credential|password|private|token|node_modules|id_rsa|id_ed25519)/i.test(name)&&
    name.split('/').every(p=>/^[\p{L}\p{N}_][\p{L}\p{N}_.-]*$/u.test(p)))
  check(sorted.some(n=>n.endsWith('.test.mjs'))&&sorted.some(n=>!n.endsWith('.test.mjs')))
  function sample(){
    let remaining=16*1024*1024
    const files=sorted.map(n=>{const file=readSource(root,n,remaining);remaining-=file.size;return file})
    const plan=readSource(root,`.product/iterations/v${version}/PLAN.md`,262144)
    const policy=hash(Buffer.concat([fs.readFileSync(new URL(import.meta.url)),fs.readFileSync(new URL('./quality-attempt.mjs',import.meta.url))]))
    const runner=hash(fs.readFileSync(new URL('./quality-run.mjs',import.meta.url)))
    const data={root:hash(root),version,node:process.version,policy,runner,plan:plan.sha256,planEpoch:plan.epoch,files}
    return {...data,digest:hash(JSON.stringify(data))}
  }
  const first=sample();check(first.digest===sample().digest,'SOURCE_CHANGED')
  return first
}
