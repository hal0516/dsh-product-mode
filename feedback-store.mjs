// Local feedback persistence. Read-only by default; apply is append-only.
// A checksum binds the draft and the chain; it is not authentication.
import fs from 'node:fs'
import path from 'node:path'
import {createHash} from 'node:crypto'
import {homedir} from 'node:os'
import {feedbackDraft} from './feedback-review.mjs'

const root=process.cwd(),hash=x=>createHash('sha256').update(x).digest('hex')
const check=(ok,code)=>{if(!ok)throw Error(code)}
const name=n=>String(n).padStart(6,'0')+'.json'
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
const limit=256*1024

function folder(input){
  const {version}=input
  check(process.platform==='linux'&&root!=='/'&&root!==homedir()&&root===input.root&&fs.realpathSync('.')===root,'ROOT')
  check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version),'VERSION')
  return path.join('.product','iterations','v'+version,'feedback-local')
}

function replay(input){
  const dir=folder(input)
  if(!fs.lstatSync(dir,{throwIfNoEntry:false}))return {revision:0,head:null,drafts:[]}
  const names=fs.readdirSync(dir).sort()
  check(names.length<=128&&names.every((n,i)=>n===name(i+1)),'HISTORY')
  let head=null,revision=0;const drafts=[]
  for(const n of names){
    const text=fs.readFileSync(path.join(dir,n),'utf8')
    check(Buffer.byteLength(text)<=limit,'SIZE')
    const row=JSON.parse(text),{checksum,...body}=row
    check(checksum===hash(JSON.stringify(body))&&body.revision===++revision&&body.previous===head,'HISTORY')
    drafts.push(body.draft);head=checksum
  }
  return {revision,head,drafts}
}

function main([mode,...args]){
  const raw=fs.readFileSync(0,'utf8'),input=JSON.parse(raw)
  const state=replay(input)
  if(mode==='status')return {revision:state.revision,head:state.head,drafts:state.drafts,authorized:false,signed:false}
  if(mode==='check'){
    check(exact(input,['root','version','head']),'USAGE')
    check(input.head===state.head,'CONFLICT')
    return {revision:state.revision,head:state.head,ok:true,authorized:false,signed:false}
  }
  check(exact(input,['root','version','change'])&&exact(input.change,['kind','draft'])&&input.change.kind==='feedback','REQUEST')
  const draft=feedbackDraft(input.change.draft)
  const body={revision:state.revision+1,previous:state.head,draft}
  const code=hash(raw+'\0'+JSON.stringify(body))
  if(mode==='review')return {code,added:draft,authorized:false,signed:false}
  check(mode==='apply'&&args[0]===code,'REVIEW')
  const dir=folder(input)
  if(!state.revision)fs.mkdirSync(dir,{recursive:true,mode:0o700})
  const text=JSON.stringify({...body,checksum:hash(JSON.stringify(body))})+'\n'
  const fd=fs.openSync(path.join(dir,name(state.revision+1)),'wx',0o600)
  try{fs.writeFileSync(fd,text);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  const saved=replay(input)
  check(saved.head===hash(JSON.stringify(body)),'READBACK')
  return {revision:saved.revision,head:saved.head,authorized:false,signed:false}
}
try{console.log(JSON.stringify(main(process.argv.slice(2))))}
catch(e){console.error(e.code||(/^[A-Z_]+$/.test(e.message)?e.message:'INVALID'));process.exitCode=1}
