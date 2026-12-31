// Local development candidate: immutable quality records in isolated test roots.
// The digest binds the exact preview, not the user's approval or the truth of input.
import fs from 'node:fs'
import path from 'node:path'
import {homedir} from 'node:os'
import {createHash,randomUUID} from 'node:crypto'
import {execFileSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'
import board from './board.js'
import {qualityReview,qualityActions,qualityDraft} from './quality.js'
import {isDeepStrictEqual} from 'node:util'
import {qualityEvidence} from './quality-report.js'
import {projectScope,planIds} from './quality-baseline.mjs'
import {qualityRevision} from './quality-history.js'
import {attemptHistory,withLock} from './quality-attempt.mjs'
import {qualityAcceptance,qualityAcceptanceRecord} from './quality-accept.mjs'

const root=process.cwd(),limit=256*1024,hash=x=>createHash('sha256').update(x).digest('hex')
const check=(ok,reason)=>{if(!ok)throw Error(reason)}
const read=fd=>{
  const buffer=Buffer.alloc(limit+1);let size=0,n
  while((n=fs.readSync(fd,buffer,size,buffer.length-size,null))){size+=n;check(size<=limit,'SIZE')}
  return new TextDecoder('utf8',{fatal:true,ignoreBOM:true}).decode(buffer.subarray(0,size))
}
const pins=[]
const syncPin=p=>fs.fsyncSync(pins.find(n=>p==='/proc/self/fd/'+n))
function pin(p){
  const fd=fs.openSync(p,fs.constants.O_RDONLY|fs.constants.O_DIRECTORY|fs.constants.O_NOFOLLOW)
  pins.push(fd);return `/proc/self/fd/${fd}`
}
function file(p){
  const st=fs.lstatSync(p);check(st.isFile()&&st.nlink===1&&st.size<=limit,'FILE')
  const fd=fs.openSync(p,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK)
  try{const live=fs.fstatSync(fd);check(live.ino===st.ino&&live.dev===st.dev&&live.nlink===1,'CHANGED');return read(fd)}finally{fs.closeSync(fd)}
}
const name=n=>String(n).padStart(6,'0')+'.json'
const exact=(o,keys)=>o&&typeof o==='object'&&!Array.isArray(o)&&Object.keys(o).length===keys.length&&keys.every(k=>Object.hasOwn(o,k))
function inspect(input){
  const {version}=input
  check(process.platform==='linux'&&root!=='/'&&root!==homedir()&&root===input.root&&fs.realpathSync('.')===root,'ROOT')
  const product=pin('.product');file(product+'/PRODUCT.md')
  check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)&&board.boardTarget(file(product+'/STATUS.md'))===version,'TARGET')
  const plan=pin(pin(product+'/iterations')+'/v'+version)
  const text=file(plan+'/PLAN.md'),planHash=hash(text),folder=plan+'/quality-local'
  const dir=fs.lstatSync(folder,{throwIfNoEntry:false})?pin(folder):null
  const names=dir?fs.readdirSync(dir).sort():[]
  check(names.length<=128&&names.every((n,i)=>n===name(i+1)),'HISTORY')
  let prior=null,head=null,revision=0,remaining=4*1024*1024,planChanged=false,after=null
  const heads=new Map()
  for(const n of names){
    const raw=file(dir+'/'+n);remaining-=Buffer.byteLength(raw);check(remaining>=0,'SIZE')
    const row=JSON.parse(raw)
    if(row.planHash!==planHash)planChanged=true
    check(row.revision===++revision&&row.previous===head&&row.root===root&&row.version===version,'HISTORY')
    const {checksum,...body}=row
    check(checksum===hash(JSON.stringify(body))&&row.data.version===version,'CHECKSUM')
    if(prior)check(JSON.stringify(row.data.requirements)===JSON.stringify(prior.requirements)&&
      JSON.stringify(row.data.events.slice(0,prior.events.length))===JSON.stringify(prior.events),'REWRITE')
    qualityRevision(row.data,prior,after,row.at)
    after=row.at;prior=row.data;head=hash(raw)
    heads.set(head,prior.events.length)
  }
  if(prior){
    qualityReview(prior)
    if(!planChanged)coverage({text},prior.requirements)
  }
  return {dir,folder,revision,head,heads,plan,prior,planHash,remaining,planChanged,after,text}
}
function coverage(state,requirements){
  const ids=planIds(state.text),mapped=requirements.map(r=>r.id).sort()
  check(JSON.stringify(ids)===JSON.stringify(mapped),'COVERAGE')
}
// Replay current board records, including restores. This verifies references, not people.
function taskLinks(version,issues,events,register=false){
  if(!issues.length)return null
  const folder=pin(pin(pin('.product')+'/iterations')+'/v'+version)+'/board'
  let current=board.emptyBoard(version)
  const digest=createHash('sha256'),snapshots=[current],prefixes=[null]
  if(fs.lstatSync(folder,{throwIfNoEntry:false})){
    const dir=pin(folder),names=fs.readdirSync(dir).sort()
    let remaining=4*1024*1024
    check(names.length<=128,'BOARD_LIMIT')
    for(const entry of names){
      check(entry===name(current.revision+1),'BOARD_HISTORY')
      const text=file(dir+'/'+entry);remaining-=Buffer.byteLength(text);check(remaining>=0,'BOARD_LIMIT')
      const row=JSON.parse(text),c=row.change
      check(c&&Buffer.byteLength(JSON.stringify(c))<=40*1024,'BOARD_LIMIT')
      check(exact(row,['at','change','board'])&&typeof row.at==='string'&&Number.isFinite(Date.parse(row.at))&&new Date(row.at).toISOString()===row.at,'BOARD_HISTORY')
      if(c?.kind==='restore'){
        check(exact(c,['version','base','kind','item'])&&c.version===version&&c.base===current.revision&&Number.isSafeInteger(c.item)&&c.item>=0&&c.item<c.base,'BOARD_HISTORY')
        current=board.validateBoard({...snapshots[c.item],revision:c.base+1})
      }else current=board.applyChange(current,c)
      check(isDeepStrictEqual(current,row.board),'BOARD_HISTORY')
      snapshots.push(current);digest.update(text).update('\0')
      prefixes.push(digest.copy().digest('hex'))
    }
  }
  const blockers=[]
  const definitions=(b,t)=>{
    const design=b.designs.find(x=>x.id===t.design),req=b.requirements.find(x=>x.id===design.requirement)
    return [t.design,t.title,t.criteria,t.depends,design.title,design.proposal,design.requirement,req.title,req.expected]
  }
  for(const d of issues){
    const task=current.tasks.find(t=>t.id===d.task)
    if(!task)blockers.push('task:'+d.id)
    else{
      if(current.designs.find(x=>x.id===task.design)?.requirement!==d.requirement)blockers.push('requirement:'+d.id)
      if(task.owner!==d.owner)blockers.push('owner:'+d.id)
      const event=events.find(e=>e.kind==='defect'&&e.id===d.id)
      if(register)event.boardAnchor={revision:current.revision,digest:prefixes[current.revision]}
      const anchor=event.boardAnchor,r=anchor?.revision
      const original=Number.isSafeInteger(r)&&r>0&&r<=current.revision&&snapshots[r].tasks.find(t=>t.id===d.task)
      if(!original||anchor.digest!==prefixes[r]||original.owner!==d.owner||
        snapshots.slice(r).some(b=>!b.tasks.some(t=>t.id===d.task))||
        !isDeepStrictEqual(definitions(snapshots[r],original),definitions(current,task)))blockers.push('anchor:'+d.id)
    }
  }
  return {revision:current.revision,digest:digest.digest('hex'),blockers}
}
function assessLinks(review,events){
  const links=taskLinks(review.version,review.issues,events)
  if(links?.blockers.length){
    review.blockers.push(...links.blockers)
    review.readyForReview=false
  }
  return links
}
function attemptEvidence(state,scope){
  const a=state.attempt,last=state.prior?.events.findLast(e=>e.kind==='test')
  const matched=!!a&&a.project===scope.digest&&a.status==='passed'&&last?.run.startsWith(a.runId+':')&&last.evidence===a.digest&&last.baseline===a.project
  return {latestAttemptVerified:!!matched,latestAttemptStatus:a?.status??null,latestRunId:a?.runId??null}
}
// A reconciliation records a separate human/agent review, never a test pass.
// Keep only references and digests here; the source evidence stays with the reviewer.
function reconciliation(state,history){
  const folder=state.plan+'/reconciliation-local',events=state.prior?.events??[]
  const indexed=new Map(history.runs.map((a,i)=>[a.runId,{a,i}]))
  const archived=new Map()
  events.forEach((e,i)=>{
    if(e.kind!=='test')return
    const id=e.run.split(':')[0],run=indexed.get(id)
    if(!run)return // legacy history has no attempt log; it cannot prove the latest pass
    const {a}=run
    check(e.evidence===a.digest&&e.baseline===a.project&&e.startedAt===a.startedAt,'ATTEMPT_HISTORY')
    const status=e.result==='fail'?'failed':e.result==='skip'?'skipped':'passed'
    const prior=archived.get(id)?.status
    archived.set(id,{end:i+1,status:[prior,status].includes('failed')?'failed':prior==='skipped'?'skipped':status})
  })
  for(const [id,r] of archived)check(indexed.get(id).a.status===r.status,'ATTEMPT_HISTORY')
  const gaps=new Map(history.runs.filter(a=>a.status!=='passed'&&!archived.has(a.runId)).map(a=>[a.runId,a]))
  const dir=fs.lstatSync(folder,{throwIfNoEntry:false})?pin(folder):null
  const names=dir?fs.readdirSync(dir).sort():[]
  check(names.length<=1024,'RECONCILE_LIMIT')
  let digest=null,evidenceDir
  const validate=row=>{
    check(exact(row,['runId','attemptHash','retest','head','author','reviewer','cause','evidence','previous'])&&row.previous===digest,'RECONCILE')
    const {runId,attemptHash,retest,head,author,reviewer,cause,evidence}=row
    const a=gaps.get(runId),r=archived.get(retest)
    check(a&&attemptHash===hash(JSON.stringify(a))&&r?.status==='passed'&&state.heads.get(head)>=r.end&&indexed.get(retest).i>indexed.get(runId).i,'RECONCILE_RUN')
    check([author,reviewer].every(x=>typeof x==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,63}$/.test(x))&&author.toLowerCase()!==reviewer.toLowerCase(),'RECONCILE_REVIEWER')
    check(typeof cause==='string'&&/^[a-z][a-z0-9-]{2,63}$/.test(cause)&&typeof evidence==='string'&&/^[0-9a-f]{64}$/.test(evidence),'RECONCILE_EVIDENCE')
    evidenceDir??=pin(state.plan+'/reconciliation-evidence')
    const proof=file(evidenceDir+'/'+runId+'.md')
    check(Buffer.byteLength(proof)<=16384&&hash(proof)===evidence&&
      proof.startsWith(`# ${runId} / ${cause}\n\n`)&&proof.slice(proof.indexOf('\n')).trim(),'RECONCILE_EVIDENCE')
  }
  for(const [i,f] of names.entries()){
    check(f===name(i+1),'RECONCILE_HISTORY')
    const text=file(dir+'/'+f);check(Buffer.byteLength(text)<=2048,'RECONCILE_LIMIT')
    const {row,checksum}=JSON.parse(text);validate(row)
    digest=hash(JSON.stringify(row))
    check(checksum===digest&&text===JSON.stringify({row,checksum})+'\n','RECONCILE_HISTORY')
    gaps.delete(row.runId)
  }
  return {folder,dir,digest,validate,gaps,count:names.length}
}
function preview(raw,input,state,scope){
  check(!state.planChanged,'PLAN_CHANGED')
  const {version,base,baseline,change}=input
  check(exact(input,['root','version','base','baseline','change'])&&base===state.revision&&base<128,'CONFLICT')
  check(baseline===scope.digest&&scope.plan===state.planHash,'BASELINE')
  const data={version,baseline,requirements:state.prior?.requirements,events:[...(state.prior?.events||[])]}
  if(change?.kind==='init'){
    check(base===0&&exact(change,['kind','requirements'])&&change.requirements?.length,'INIT')
    data.requirements=change.requirements
  }else if(change?.kind==='report'){
    check(base>0&&exact(change,['kind','report','digest','actor']),'REPORT')
    data.events.push(...qualityEvidence(change.report,{rootHash:hash(root),version,digest:change.digest,actor:change.actor,baseline,offset:data.events.length,head:state.head,after:state.after}))
    const source=change.report.baseline
    const selected=scope.files.filter(f=>f.test)
    check(source.binding.policy===scope.policy&&source.runner===scope.runner&&source.node===scope.node&&
      source.scope.length===selected.length&&source.scope.every(s=>selected.some(f=>f.id===s.id&&f.sha256===s.sha256)),'REPORT_SCOPE')
    const registered=state.prior.requirements.flatMap(r=>r.cases).sort()
    check(JSON.stringify(registered)===JSON.stringify(change.report.cases.map(c=>c.id).sort()),'REPORT_CASES')
    const a=state.attempt
    check(a&&a.runId===change.report.runId&&a.head===state.head&&a.project===baseline&&a.digest===change.digest&&
      a.status===change.report.status&&a.reportHash===hash(JSON.stringify(change.report)),'ATTEMPT_MISMATCH')
  }else{
    check(base>0&&exact(change,['kind','event'])&&change.kind==='event'&&['defect','start','fix','refix','close','recheck'].includes(change.event?.kind),'ACTION')
    const extra=change.event.kind==='defect'?['task','steps','requirement','owner','run',...(Object.hasOwn(change.event,'failureBaseline')?['failureBaseline']:[])]:['close','recheck'].includes(change.event.kind)?['run']:[]
    check(exact(change.event,['kind','id','actor','evidence',...extra]),'FIELDS')
    data.events.push({...change.event,version,baseline,seq:data.events.length+1})
  }
  const result=qualityReview(data)
  if(change.kind==='event'&&['close','recheck'].includes(change.event.kind)){
    check(attemptEvidence(state,scope).latestAttemptVerified&&change.event.run.startsWith(state.attempt.runId+':'),'ATTEMPT_MISMATCH')
    check(!state.audit.gaps.size,'RECONCILE_REQUIRED')
  }
  coverage(state,data.requirements)
  const linked=change.kind==='event'
  const issue=linked?result.issues.find(d=>d.id===change.event.id):null
  const links=linked?taskLinks(version,[issue],data.events,change.event.kind==='defect'):null
  check(!links?.blockers.length,'TASK_LINK')
  if(result.readyForReview)assessLinks(result,data.events)
  const body={root,version,revision:base+1,previous:state.head,planHash:state.planHash,data}
  const prepare=at=>{
    qualityRevision(data,state.prior,state.after,at)
    const snapshot={...body,at}
    const text=JSON.stringify({...snapshot,checksum:hash(JSON.stringify(snapshot))})+'\n'
    check(Buffer.byteLength(text)<=Math.min(limit,state.remaining),'SIZE')
    return text
  }
  const at=new Date().toISOString()
  check(!state.after||Date.parse(at)>=Date.parse(state.after),'TIME')
  return {text:prepare(at),code:hash(raw+'\0'+JSON.stringify(body)+'\0'+JSON.stringify(state.attempt)+'\0'+state.audit.digest+(links?'\0'+links.digest:'')),links,issue,events:data.events,result,added:data.events.slice(state.prior?.events.length||0)}
}
function suitePreview(input,state){
  check(exact(input,['kind','root','version','revision','head','files'])&&input.kind==='quality.preview.v1','REQUEST')
  check(!state.planChanged&&input.head===state.head&&input.revision===state.revision,'CONFLICT')
  check(Array.isArray(input.files)&&input.files.length>=1&&input.files.length<=32&&input.files.every(f=>typeof f==='string'&&f.length<=240&&!/[\p{Cc}\p{Cf}\p{Cs}]/u.test(f)),'FILES')
  // Never run the proposed tests here. The receiving session must independently
  // supply a reviewed project baseline and actor when preparing a bound run.
  let proposal
  try{
    const tool=fileURLToPath(new URL('./quality-run.mjs',import.meta.url))
    const text=execFileSync(process.execPath,[tool,'preview',input.version,'--trust',...input.files],{
      encoding:'utf8',timeout:10000,maxBuffer:131072,stdio:['ignore','pipe','pipe'],env:{TZ:'UTC'}})
    proposal=JSON.parse(text)
  }catch{throw Error('FILES')}
  check(proposal.status==='preview','PREVIEW')
  const fresh=inspect(input)
  check(fresh.head===state.head&&fresh.planHash===state.planHash,'CONFLICT')
  return {status:'proposal',root,version:input.version,revision:state.revision,head:state.head,files:proposal.files,scope:proposal.baseline.scope,
    executed:false,authorized:false,needsBoundRun:true}
}
function main([mode,...args]){
  const code=mode==='apply'?args.shift():null
  check(['status','check','acceptance','review','apply','suite-preview','event-preview','baseline'].includes(mode)&&(mode==='suite-preview'?!args.length:args.shift()==='--sources'&&args.length),'USAGE')
  const raw=read(0),input=JSON.parse(raw),initial=inspect(input)
  if(mode==='apply')return withLock(input.version,()=>processInput(mode,args,code,raw,input,inspect(input)))
  return processInput(mode,args,code,raw,input,initial)
}
function processInput(mode,args,code,raw,input,state){
  if(mode==='suite-preview')return suitePreview(input,state)
  const currentScope=()=>projectScope(input.version,args)
  const scope=currentScope();check(scope.plan===state.planHash,'PLAN_CHANGED')
  const metadata={scope:'operator-selected-files',baseline:scope.digest,fileCount:scope.files.length,identityVerified:false,fullProjectVerified:false}
  if(mode==='baseline')return {...metadata,head:state.head,planChanged:state.planChanged,requirements:planIds(state.text),authorized:false}
  const history=attemptHistory(input.version)
  state.attempt=history.runs.at(-1)??null
  const audit=state.audit=reconciliation(state,history)
  const attemptGap=attemptEvidence(state,scope)
  const archiveOnly={assessmentScope:'archived-records-only',...attemptGap}
  const proposal={assessmentScope:'proposed-records-only',...attemptGap,latestAttemptVerified:false,requires:['latest-attempt-evidence']}
  if(mode==='check'||mode==='acceptance'){
    check(exact(input,['kind','root','version','revision','head','planHash','baseline'])&&input.kind==='quality.check.v1','REQUEST')
    check(state.prior&&state.head===input.head&&state.revision===input.revision,'CONFLICT')
    check(!state.planChanged&&input.planHash===state.planHash,'PLAN_CHANGED')
    check(input.baseline===state.prior.baseline&&input.baseline===scope.digest,'SOURCE_CHANGED')
    const review=qualityReview(state.prior)
    const links=assessLinks(review,state.prior.events)
    const fresh=inspect(input)
    check(fresh.head===state.head&&!fresh.planChanged&&currentScope().digest===scope.digest,'CONFLICT')
    check(isDeepStrictEqual(links,taskLinks(input.version,review.issues,fresh.prior.events)),'BOARD_CHANGED')
    check(history.head===attemptHistory(input.version).head,'CONFLICT')
    check(audit.digest===reconciliation(fresh,history).digest,'CONFLICT')
    const unarchived=[...audit.gaps.values()].map(({runId,status})=>({runId,status}))
    if(unarchived.length)review.blockers.push('attempt-reconciliation')
    if(!attemptGap.latestAttemptVerified)review.blockers.push('latest-attempt-evidence')
    const checked={...metadata,version:input.version,rootHash:scope.root,revision:state.revision,head:state.head,planHash:state.planHash,
      attemptHead:history.head,unarchived,reconciliationHead:audit.digest,reconciledCount:audit.count,
      links,recordedCasesPassed:review.readyForReview,coverage:review.coverage,blockers:review.blockers,
      ...archiveOnly,requires:[...(unarchived.length?['attempt-reconciliation']:[]),...(!attemptGap.latestAttemptVerified?['latest-attempt-evidence']:[]),'scope-review','identity-evidence','critical-scenarios','explicit-user-confirmation'],authorized:false,signed:false}
    if(mode==='check')return checked
    check(attemptGap.latestAttemptVerified&&review.readyForReview,'BLOCKED')
    const packet=qualityAcceptance(checked)
    const records=()=>{
      const product=pin('.product'),dir=pin(pin(product+'/iterations')+'/v'+input.version)
      return [dir+'/ACCEPTANCE.md',product+'/DECISIONS.md'].map(p=>fs.lstatSync(p,{throwIfNoEntry:false})?file(p):null)
    }
    const pair=records(),record=qualityAcceptanceRecord(checked,...pair)
    check(isDeepStrictEqual(pair,records())&&isDeepStrictEqual(checked,processInput('check',args,null,raw,input,inspect(input))),'CONFLICT')
    return {...packet,record}
  }
  if(mode==='event-preview'){
    check(exact(input,['kind','root','version','revision','head','event'])&&input.kind==='quality.event.v1','REQUEST')
    check(state.prior&&!state.planChanged&&input.head===state.head&&input.revision===state.revision,'CONFLICT')
    const event=input.event
    const action=qualityActions(state.prior).find(a=>a.kind===event?.kind&&(a.kind==='defect'?a.run===event.run:a.id===event.id))
    check(action&&isDeepStrictEqual(input,qualityDraft(input,action,event)),'ACTION')
    check(event.kind==='fix'||state.prior.baseline===scope.digest,'SOURCE_CHANGED')
    const packet={root,version:input.version,base:state.revision,baseline:scope.digest,change:{kind:'event',event}}
    const serialized=JSON.stringify(packet),p=preview(serialized,packet,state,scope)
    const fresh=inspect(input)
    check(fresh.head===state.head&&!fresh.planChanged&&currentScope().digest===scope.digest,'CONFLICT')
    return {...metadata,...proposal,previousBaseline:state.prior.baseline,packet:serialized,added:p.added,result:p.result,
      links:p.links,needsReview:true,authorized:false,executed:false}
  }
  if(mode==='status'){
    const sourceChanged=!!state.prior&&scope.digest!==state.prior.baseline
    if(state.prior&&!state.planChanged)coverage(state,state.prior.requirements)
    const assessment=state.prior&&!state.planChanged&&!sourceChanged?qualityReview(state.prior):null
    const links=assessment?assessLinks(assessment,state.prior.events):null
    return {...metadata,...archiveOnly,pendingReconciliations:audit.gaps.size,reconciliationHead:audit.digest,
      revision:state.revision,head:state.head,planChanged:state.planChanged,sourceChanged,data:state.prior,assessment,links}
  }
  if(input.change?.kind==='reconcile'){
    const c=input.change
    check(exact(input,['root','version','base','baseline','change'])&&input.base===state.revision&&input.baseline===scope.digest&&!state.planChanged&&attemptGap.latestAttemptVerified,'RECONCILE_BASE')
    check(exact(c,['kind','runId','author','reviewer','cause','evidence'])&&audit.gaps.has(c.runId),'RECONCILE_RUN')
    const {kind,...details}=c
    const row={...details,attemptHash:hash(JSON.stringify(audit.gaps.get(c.runId))),retest:state.attempt.runId,head:state.head,previous:audit.digest}
    audit.validate(row)
    const checksum=hash(JSON.stringify(row)),expected=hash(raw+'\0'+checksum)
    if(mode==='review')return {...metadata,row,code:expected,authorized:false,signed:false}
    check(mode==='apply'&&code===expected,'REVIEW')
    const current=inspect(input)
    check(currentScope().digest===scope.digest&&current.head===state.head&&!current.planChanged&&
      reconciliation(current,history).digest===audit.digest&&attemptHistory(input.version).head===history.head,'CONFLICT')
    if(!audit.dir){fs.mkdirSync(audit.folder,{mode:0o700});syncPin(state.plan)}
    const dir=audit.dir??pin(audit.folder)
    check(fs.realpathSync(dir)===path.join(root,'.product','iterations','v'+input.version,'reconciliation-local'),'LOCATION')
    const fd=fs.openSync(dir+'/'+name(audit.count+1),'wx',0o600)
    try{
      try{fs.writeFileSync(fd,JSON.stringify({row,checksum})+'\n');fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
      syncPin(dir)
      const fresh=inspect(input),saved=reconciliation(fresh,history)
      check(saved.digest===checksum&&fresh.head===state.head&&!fresh.planChanged&&currentScope().digest===scope.digest,'READBACK')
      return {reconciliationHead:checksum,remaining:saved.gaps.size,identityVerified:false,authorized:false,signed:false}
    }catch{throw Error('PUBLISHED_RECONCILE_DO_NOT_RETRY')}
  }
  const p=preview(raw,input,state,scope)
  if(mode==='review')return {...metadata,...proposal,root,base:state.revision,change:input.change,added:p.added,code:p.code,links:p.links,result:p.result,authorized:false}
  check(code===p.code,'REVIEW')
  if(!state.dir)fs.mkdirSync(state.folder,{mode:0o700})
  const current=inspect(input)
  check(current.dir&&current.head===state.head&&current.planHash===state.planHash&&fs.realpathSync(current.dir)===fs.realpathSync(state.folder),'CONFLICT')
  check(currentScope().digest===scope.digest,'SOURCE_CHANGED')
  const verifyLinks=()=>check(!p.links||isDeepStrictEqual(p.links,taskLinks(input.version,[p.issue],p.events)),'BOARD_CHANGED')
  verifyLinks()
  const tmp=current.dir+'/.pending-'+randomUUID(),dest=current.dir+'/'+name(state.revision+1)
  const fd=fs.openSync(tmp,'wx',0o600)
  try{fs.writeFileSync(fd,p.text);fs.fsyncSync(fd)}finally{fs.closeSync(fd)}
  // Never replace a winner. Any interrupted publish blocks further reads for reconciliation.
  check(file(tmp)===p.text,'STAGE');fs.linkSync(tmp,dest)
  const abs=fs.realpathSync(tmp)
  check(path.dirname(abs)===path.join(root,'.product','iterations','v'+input.version,'quality-local')&&path.basename(abs)===path.basename(tmp),'LOCATION')
  fs.unlinkSync(tmp)
  try{
    const saved=inspect(input);check(saved.head===hash(p.text)&&!saved.planChanged&&saved.planHash===state.planHash&&currentScope().digest===scope.digest,'READBACK')
    verifyLinks()
    return {...archiveOnly,...attemptEvidence({...saved,attempt:state.attempt},scope),revision:saved.revision,head:saved.head,links:p.links,identityVerified:false,authorized:false,signed:false}
  }catch{throw Error('PUBLISHED_RECONCILE_DO_NOT_RETRY')}
}
try{console.log(JSON.stringify(main(process.argv.slice(2))))}
catch(e){console.error(e.code||(/^[A-Z_]+$/.test(e.message)?e.message:'INVALID'));process.exitCode=1}
finally{for(const fd of pins)fs.closeSync(fd)}
