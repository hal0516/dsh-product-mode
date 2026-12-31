// Pure V2.7 guardrails. These functions describe safe choices; they never run,
// approve, resend, or mutate a product record.
const check=(ok,code)=>{if(!ok)throw Error(code)}
const key=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v)
const digest=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
const modes=new Set(['guided','collaborative','autonomous'])
const plain=v=>v&&typeof v==='object'&&!Array.isArray(v)&&(Object.getPrototypeOf(v)===Object.prototype||Object.getPrototypeOf(v)===null)
const evidence=e=>plain(e)&&key(e.id)&&key(e.kind)&&typeof e.summary==='string'&&e.summary.length>0&&e.summary.trim()===e.summary&&e.summary.length<=500&&Number.isInteger(e.level)&&e.level>=0&&e.level<=5

// Copy JSON data only. Never consult inherited fields, getters or array callbacks.
function snapshot(value,depth=0){
  check(depth<8,'INPUT')
  if(Array.isArray(value)){
    check(depth>0&&Object.getPrototypeOf(value)===Array.prototype&&value.length<=2000,'INPUT')
    const out=[]
    for(let i=0;i<value.length;i++){
      const d=Object.getOwnPropertyDescriptor(value,i)
      check(d&&Object.hasOwn(d,'value'),'INPUT')
      out.push(snapshot(d.value,depth+1))
    }
    return out
  }
  if(depth&&(value===null||['string','boolean','number'].includes(typeof value)))return value
  check(plain(value),'INPUT')
  const out=Object.create(null)
  for(const k of Object.keys(value)){
    const d=Object.getOwnPropertyDescriptor(value,k)
    check(Object.hasOwn(d,'value'),'INPUT')
    out[k]=snapshot(d.value,depth+1)
  }
  return out
}
export function stageGate(input){
  input=snapshot(input)
  const {version,baseline,mode,stage,requirements,risks,proofs=[],signed=false}=input||{}
  check(key(version)&&/^\d+\.\d+\.\d+$/.test(version)&&digest(baseline)&&modes.has(mode)&&['design','test','review','acceptance','release'].includes(stage),'INPUT')
  check(Array.isArray(requirements)&&requirements.length>0&&requirements.every((r,i)=>Object.hasOwn(requirements,i)&&plain(r)&&key(r.id)&&['pass','blocked','pending'].includes(r.status)),'REQUIREMENTS')
  check(Array.isArray(risks)&&risks.every((r,i)=>Object.hasOwn(risks,i)&&plain(r)&&key(r.id)&&['R1','R2','R3','R4'].includes(r.level)&&['open','accepted','closed'].includes(r.status)),'RISKS')
  check(Array.isArray(proofs)&&proofs.length>0&&proofs.every((e,i)=>Object.hasOwn(proofs,i)&&evidence(e)),'PROOFS')
  for(const rows of [requirements,risks,proofs])check(new Set(rows.map(x=>x.id)).size===rows.length,'DUPLICATE_ID')
  const missing=requirements.filter(r=>r.status!=='pass').map(r=>`requirement:${r.id}`)
  const kinds=['statement','static','test','integration','end-to-end','observation']
  const stages=['design','test','review','acceptance','release']
  const required=stages.slice(0,stages.indexOf(stage)+1)
  for(const p of proofs)check(kinds[p.level]===p.kind&&p.baseline===baseline&&p.version===version&&required.includes(p.stage)&&requirements.some(r=>r.id===p.requirement),'PROOFS')
  const developers=proofs.filter(p=>p.stage==='test').map(p=>p.actor)
  for(const r of requirements){
    const rows=proofs.filter(p=>p.requirement===r.id)
    for(const s of required){
      const minimum=s==='acceptance'||s==='release'?4:2
      if(!rows.some(p=>p.stage===s&&p.level>=minimum))missing.push(`uncovered:${r.id}:${s}`)
    }
    if(required.includes('review')){
      if(!developers.every(key)||!rows.some(p=>p.stage==='review'&&key(p.actor)&&!developers.includes(p.actor)))missing.push('independent-review:'+r.id)
    }
  }
  const openRisks=risks.filter(r=>r.status!=='closed').map(r=>`risk:${r.id}`)
  const insufficient=proofs.filter(p=>p.level<2).map(p=>`evidence:${p.id}`)
  const blockers=[...missing,...openRisks,...insufficient]
  if(signed||['acceptance','release'].includes(stage))blockers.push('user-signoff-required')
  if(mode==='collaborative'&&stage==='design')blockers.push('design-confirmation-required')
  const canAdvance=!blockers.length&&mode!=='guided'
  if(!blockers.length&&mode==='guided')blockers.push('guided-confirmation-required')
  return {version,baseline,mode,stage,canAdvance,blockers,next:canAdvance?'review-next-stage':(blockers[0]==='guided-confirmation-required'?'await-user-confirmation':'resolve-blockers'),signed:false,
    reason:canAdvance?'all-declared-conditions-met':'missing-required-evidence',authorized:false}
}

export function approvalCheck(input){
  input=snapshot(input)
  check(key(input.version)&&digest(input.preview)&&input.issuedAt>=0,'INPUT')
  const {id,action,root,version,baseline,permission,revision,issuedAt,expiresAt,now,used,current}=input||{}
  check(key(id)&&key(action)&&typeof root==='string'&&/^\/(?:[^/]+\/)*[^/]+$/.test(root)&&!root.includes('..')&&/^\d+\.\d+\.\d+$/.test(version)&&digest(baseline)&&
    key(permission)&&Number.isSafeInteger(revision)&&revision>=0&&[issuedAt,expiresAt,now].every(Number.isSafeInteger)&&typeof used==='boolean'&&plain(current),'INPUT')
  const reasons=[]
  check(key(current.action),'INPUT')
  check(!/[\p{Cc}\p{Cf}]/u.test(root)&&!root.split('/').includes('.'),'INPUT')
  for(const k of ['id','preview','root','version','baseline','permission','revision','action'])if(current[k]!==input[k])reasons.push('scope-changed')
  if(now<issuedAt||now>=expiresAt)reasons.push('expired')
  if(used)reasons.push('already-used')
  if(!['read','preview','write-request'].includes(action))reasons.push('unsupported-action')
  return {id,valid:reasons.length===0,reasons,authorized:false,consumed:false,
    scope:{id,preview:input.preview,action,root,version,baseline,permission,revision},requiresReapproval:reasons.length>0}
}

export function reconcile(input){
  input=snapshot(input)
  const {plan,board,receipts,runs,host}=input||{}
  // An explicitly empty log is a diagnosable gap, never a completed round.
  const rows=(xs,field)=>Array.isArray(xs)&&xs.every(x=>plain(x)&&key(x[field]))
  check(digest(input.head)&&rows(plan,'id')&&plan.length&&rows(board,'task')&&board.length&&rows(receipts,'id')&&rows(runs,'id')&&plain(host),'INPUT')
  check(new Set(plan.map(x=>x.id)).size===plan.length&&new Set(board.map(x=>x.task)).size===board.length&&new Set(receipts.map(x=>x.id)).size===receipts.length&&new Set(runs.map(x=>x.id)).size===runs.length,'DUPLICATE_ID')
  const diffs=[]
  const add=(type,id,detail)=>diffs.push({type,id:key(id)?id:'unknown',detail})
  const p=new Set(plan.filter(x=>key(x?.id)).map(x=>x.id)),b=new Set(board.filter(x=>key(x?.task)).map(x=>x.task))
  for(const id of p)if(!b.has(id))add('plan-not-in-board',id,'missing-board-task')
  for(const id of b)if(!p.has(id))add('board-not-in-plan',id,'unplanned-task')
  for(const r of receipts){if(!['received','started','failed','completed'].includes(r.state)||!key(r.task)||!p.has(r.task))add('invalid-receipt',r?.id,'unknown-state-or-task')}
  for(const run of runs){if(!['reserved','running','stopped','completed'].includes(run.state)||!key(run.task)||!p.has(run.task)||!b.has(run.task))add('invalid-run',run?.id,'unknown-state-or-task')}
  // One normalized round only. Multiple attempts require manual review.
  for(const task of p){
    const rs=receipts.filter(x=>x.task===task),xs=runs.filter(x=>x.task===task)
    for(const list of [rs,xs]){
      const failed=list.filter(x=>x.state==='failed')
      if(failed.length>=2)add('stop-path',task,'repeated-failure')
    }
    const [r]=rs,[x]=xs
    if(!r)add('missing-receipt',task,'check-original-request-do-not-resend')
    if(!x)add('missing-run',task,'check-original-parent-and-host-do-not-redispatch')
    if(!r||!x)continue
    if(rs.length!==1||xs.length!==1||x.receipt!==r.id||r.head!==input.head||x.head!==input.head)
      add('unmatched',task,'check-receipt-and-run')
    else if(r.state!=='completed'||x.state!=='completed')add('unsettled',task,'verify-before-resuming')
  }
  if(host.known!==true||host.head!==input.head||host.idle!==true||!key(host.observation)||
    !Array.isArray(host.completed)||host.completed.length!==runs.length||!runs.every(x=>host.completed.includes(x.id)))add('host-unknown','host','no-independent-host-observation')
  const unknown=diffs.some(d=>!['stop-path','unsettled'].includes(d.type))
  return {head:input.head,diffs,unknown,canResume:diffs.length===0,actions:[],authorized:false}
}

export function feedbackReopen(input){
  input=snapshot(input)
  const {feedback,items,risks,actor,at}=input||{}
  check(key(actor)&&Number.isSafeInteger(at)&&plain(feedback)&&key(feedback.id)&&typeof feedback.summary==='string'&&feedback.summary.trim()&&feedback.summary.length<=500&&Array.isArray(feedback.affects)&&feedback.affects.length>0&&new Set(feedback.affects).size===feedback.affects.length&&Array.isArray(items)&&Array.isArray(risks),'INPUT')
  const affected=new Set(feedback.affects),reopened=[],unchanged=[]
  check(items.every((item,i)=>Object.hasOwn(items,i)&&plain(item)&&key(item.id)&&['passed','blocked','open'].includes(item.status))&&risks.every((r,i)=>Object.hasOwn(risks,i)&&plain(r)&&key(r.id)&&['open','accepted','closed'].includes(r.status)),'INPUT')
  check(new Set(items.map(i=>i.id)).size===items.length&&new Set(risks.map(r=>r.id)).size===risks.length&&!items.some(i=>risks.some(r=>r.id===i.id)),'DUPLICATE_ID')
  check([...affected].every(id=>items.some(i=>i.id===id)||risks.some(r=>r.id===id)),'AFFECTS')
  check(key(feedback.owner)&&Number.isSafeInteger(feedback.reviewAt)&&feedback.reviewAt>at&&at>=0,'REVIEW')
  // Edges go from each prerequisite (including risks) to its dependents.
  const graph=new Map([...items,...risks].map(x=>[x.id,[]]))
  for(const row of [...items,...risks]){
    const deps=Object.hasOwn(row,'dependsOn')?row.dependsOn:[]
    check(Array.isArray(deps)&&new Set(deps).size===deps.length,'DEPENDENCIES')
    for(const id of deps){
      check(graph.has(id)&&id!==row.id,'DEPENDENCIES')
      graph.get(id).push(row.id)
    }
  }
  for(const id of affected)for(const child of graph.get(id))affected.add(child)
  for(const item of items){if(affected.has(item.id)&&item.status==='passed'){reopened.push({id:item.id,from:item.status,to:'open',reason:feedback.id,actor,at})}else unchanged.push(item.id)}
  const riskRows=risks.filter(r=>affected.has(r.id)).map(r=>({id:r.id,from:r.status,to:'open',reason:feedback.id,actor,at}))
  return {feedback:feedback.id,reopened,risks:riskRows,unchanged,requiresIndependentRetest:true,authorized:false,
    review:{owner:feedback.owner,reviewAt:feedback.reviewAt,evidence:feedback.summary,affected:[...affected],verified:false}}
}

if(typeof module!=='undefined')module.exports={stageGate,approvalCheck,reconcile,feedbackReopen}
