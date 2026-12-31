// Offline comparison only. The caller must independently establish the current
// scope, latest head, clock and identities. A digest is not authentication.
import {createHash} from 'node:crypto'
import {feedbackReopen} from './v27-rules.js'

const check=(ok,code)=>{if(!ok)throw Error(code)}
const hash=x=>createHash('sha256').update(JSON.stringify(x)).digest('hex')
const digest=x=>typeof x==='string'&&/^[0-9a-f]{64}$/.test(x)
const id=x=>typeof x==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(x)
const time=x=>Number.isSafeInteger(x)&&x>=0&&x<=8640000000000000
function fields(x,keys){
  check(x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k)),'FIELDS')
}
const scope=['root','version','plan','incident']

// JSON strings only. A single owner submits a fix for the entire impact set.
// A pass is merely an observation, never a transition in the product board.
export function feedbackReview(historyText,currentText,now){
  check(typeof historyText==='string'&&historyText.length<=524288&&typeof currentText==='string'&&currentText.length<=4096&&time(now),'INPUT')
  const history=JSON.parse(historyText),current=JSON.parse(currentText)
  fields(history,['origin','events']);fields(current,[...scope,'baseline','head'])
  const {origin,events}=history
  fields(origin,[...scope,'baseline','opening','implementers','evidence'])
  const {root,version,incident,plan,baseline,opening,implementers}=origin
  check(typeof root==='string'&&root.startsWith('/')&&!/[\p{Cc}\p{Cf}]/u.test(root)&&root.slice(1).split('/').every(x=>x&&x!=='.'&&x!=='..')&&
    typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)&&digest(plan)&&digest(baseline)&&id(incident)&&
    scope.every(k=>origin[k]===current[k])&&digest(current.baseline)&&digest(current.head),'SCOPE')
  fields(opening,['items','risks','feedback','actor','at'])
  fields(opening.feedback,['id','summary','affects','owner','reviewAt'])
  const impact=feedbackReopen(opening),{owner,affected,reviewAt}=impact.review
  for(const row of [...opening.items,...opening.risks])fields(row,Object.hasOwn(row,'dependsOn')?['id','status','dependsOn']:['id','status'])
  check(incident===impact.feedback&&time(reviewAt)&&opening.at<=now&&digest(origin.evidence),'ORIGIN')
  check(Array.isArray(implementers)&&implementers.every(id)&&implementers.includes(owner)&&new Set(implementers).size===implementers.length,'TEAM')
  check(Array.isArray(events)&&events.length<=1000,'LIMIT')
  const affectedSet=new Set(affected),used=new Set(),proofs=new Set([origin.evidence,opening.feedback.summary.trim()]),baselines=new Set([baseline]),runs=new Set()
  const preserved=[...opening.items,...opening.risks].filter(r=>affectedSet.has(r.id)&&['open','blocked'].includes(r.status)).map(r=>r.id)
  let previous=hash(origin),at=opening.at,fix=null,failures=0,failed=false
  const passed=new Set(),required=affected.flatMap(target=>['counterexample','regression'].map(k=>target+'/'+k))
  for(const [i,e] of events.entries()){
    const common=['seq','previous','id','kind','actor','at','baseline','evidence']
    fields(e,e?.kind==='fix'?common:[...common,'target','test','fix','result','run','startedAt'])
    check(e.seq===i+1&&e.previous===previous&&id(e.id)&&!used.has(e.id),'CHAIN')
    check(time(e.at)&&e.at>at&&e.at<=now,'TIME')
    check(id(e.actor)&&digest(e.evidence)&&!proofs.has(e.evidence)&&digest(e.baseline),'EVIDENCE')
    used.add(e.id);proofs.add(e.evidence);at=e.at;previous=hash(e)
    if(e.kind==='fix'){
      check(e.actor===owner&&!baselines.has(e.baseline),'FIX')
      baselines.add(e.baseline);fix=e;failed=false;passed.clear()
      continue
    }
    check(e.kind==='retest'&&fix&&e.fix===fix.id&&e.baseline===fix.baseline&&affectedSet.has(e.target)&&
      ['counterexample','regression'].includes(e.test)&&['pass','fail'].includes(e.result),'RETEST')
    check(id(e.run)&&!runs.has(e.run)&&time(e.startedAt)&&e.startedAt>fix.at&&e.startedAt<=e.at,'RUN')
    runs.add(e.run)
    const k=e.target+'/'+e.test
    if(e.result==='fail'){
      // Even a developer's failure invalidates earlier independent passes.
      // Conservative: two distinct failed runs on this incident stop the path,
      // including failures recorded against the same proposed repair.
      failures++
      failed=true;passed.clear()
    }else{
      check(!implementers.includes(e.actor),'INDEPENDENCE')
      check(!failed&&!passed.has(k),'NEW_FIX_REQUIRED')
      passed.add(k)
    }
  }
  check(current.head===previous,'STALE_HEAD')
  const blockers=[]
  if(now>=reviewAt)blockers.push('deadline')
  if(!fix||failed)blockers.push('new-fix-required')
  if(failures>=2)blockers.push('stop-path')
  if(current.baseline!==(fix?.baseline??baseline))blockers.push('baseline-changed')
  const missing=required.filter(k=>!passed.has(k))
  if(missing.length)blockers.push('incomplete-retest')
  return {incident,owner,reviewAt,affected,preserved,missing,blockers,failures,
    next:blockers.length?'hold':'manual-review-only',authorized:false,unlocked:false,signed:false}
}

// Offline only. The complete open-incident inventory and topology digest must
// come from outside these histories. Status can differ across opening times.
export function feedbackBatch(historiesText,indexText,now){
  check(typeof historiesText==='string'&&historiesText.length<=2097152&&typeof indexText==='string'&&indexText.length<=32768&&time(now),'INPUT')
  const histories=JSON.parse(historiesText),index=JSON.parse(indexText)
  fields(index,['root','version','plan','baseline','graph','heads'])
  const {heads,graph,...scopeNow}=index
  check(Array.isArray(heads)&&heads.length>0&&heads.length<=64&&Array.isArray(histories)&&histories.length===heads.length,'INVENTORY')
  const pending=new Map(),runs=new Set(),proofs=new Set(),originals=new Set()
  for(const row of heads){
    fields(row,['incident','head'])
    check(id(row.incident)&&digest(row.head)&&!pending.has(row.incident),'INVENTORY')
    pending.set(row.incident,row.head)
  }
  const rows=histories.map(history=>{
    const incident=history?.origin?.incident
    check(pending.has(incident),'INVENTORY')
    const current={...scopeNow,incident,head:pending.get(incident)}
    pending.delete(incident)
    const review=feedbackReview(JSON.stringify(history),JSON.stringify(current),now)
    const {origin,events}=history,{items,risks,feedback,at}=origin.opening
    const edges=list=>list.map(x=>[x.id,[...(x.dependsOn??[])].sort()]).sort(([a],[b])=>a<b?-1:a>b?1:0)
    check(hash([edges(items),edges(risks)])===graph,'GRAPH')
    check(!originals.has(origin.evidence),'SHARED_EVIDENCE')
    originals.add(origin.evidence);originals.add(feedback.summary.trim())
    let latestIssue=at,fixAt=-1,passes=[]
    const failures=[]
    for(const e of events){
      check(!proofs.has(e.evidence),'SHARED_EVIDENCE');proofs.add(e.evidence)
      if(e.kind==='fix'){fixAt=e.at;passes=[];continue}
      check(!runs.has(e.run),'SHARED_RUN');runs.add(e.run)
      if(e.result==='pass')passes.push(e)
      else{latestIssue=e.at;failures.push(e.target+'/'+e.test);passes=[]}
    }
    return {review,latestIssue,fixAt,passes,failures,team:origin.implementers}
  })
  for(const proof of proofs)check(!originals.has(proof),'SHARED_EVIDENCE')
  // Connected components include indirect overlaps through a third report.
  const byTarget=new Map(),remaining=new Set(rows),groups=[]
  for(const row of rows)for(const target of row.review.affected){
    if(!byTarget.has(target))byTarget.set(target,[])
    byTarget.get(target).push(row)
  }
  for(const seed of remaining){
    const members=new Set([seed]),affected=new Set(),reasons=new Set(),team=new Set(),failed=new Set()
    let issue=-1,fix=-1
    for(const row of members){
      remaining.delete(row)
      for(const target of row.review.affected){
        if(affected.has(target))continue
        affected.add(target);for(const other of byTarget.get(target))members.add(other)
      }
      for(const reason of row.review.blockers)reasons.add(reason)
      for(const actor of row.team)team.add(actor)
      for(const k of row.failures){if(failed.has(k))reasons.add('stop-path');failed.add(k)}
      issue=Math.max(issue,row.latestIssue);fix=Math.max(fix,row.fixAt)
    }
    for(const row of members){
      if(row.fixAt<=issue)reasons.add('new-fix-required')
      for(const e of row.passes){
        if(e.startedAt<=fix)reasons.add('stale-retest')
        if(team.has(e.actor))reasons.add('shared-implementer')
      }
    }
    groups.push({incidents:Array.from(members,r=>r.review.incident).sort(),affected:[...affected].sort(),
      blockers:[...reasons].sort(),next:reasons.size?'hold':'manual-review-only'})
  }
  // Never expose an actionable single-incident verdict outside its group.
  const details=rows.map(({review:{next,...detail}})=>detail)
  return {groups,details,authorized:false,unlocked:false,signed:false}
}

// Persistable draft. A digest binds the exact verdict; writing is a separate step.
export function feedbackDraft(review){
  check(review&&typeof review==='object'&&!Array.isArray(review),'DRAFT')
  const {incident,owner,reviewAt,affected,preserved,missing,blockers,failures,next}=review
  check(id(incident)&&id(owner)&&time(reviewAt)&&
    Array.isArray(affected)&&affected.every(id)&&Array.isArray(preserved)&&preserved.every(id)&&
    Array.isArray(missing)&&missing.every(x=>typeof x==='string'&&/^[A-Za-z0-9._:-]+\/(?:counterexample|regression)$/.test(x))&&
    Array.isArray(blockers)&&blockers.every(x=>typeof x==='string'&&x.length<=64)&&
    Number.isInteger(failures)&&failures>=0&&failures<=1000&&['hold','manual-review-only'].includes(next),'DRAFT')
  const body=[incident,owner,reviewAt,[...affected].sort(),[...preserved].sort(),[...missing].sort(),[...blockers].sort(),failures,next]
  return {kind:'feedback.draft.v1',incident,owner,reviewAt,affected:[...affected].sort(),preserved:[...preserved].sort(),
    missing:[...missing].sort(),blockers:[...blockers].sort(),failures,next,digest:hash(body),authorized:false,unlocked:false,signed:false}
}

// Unlock is an independent, manual re-verification — never an automatic transition.
export function feedbackUnlock(review,decision){
  check(review&&typeof review==='object'&&!Array.isArray(review),'UNLOCK')
  fields(decision,['actor','at','evidence'])
  const {incident,owner,reviewAt,next}=review
  check(id(incident)&&id(owner)&&time(reviewAt)&&['hold','manual-review-only'].includes(next),'UNLOCK')
  check(id(decision.actor)&&time(decision.at)&&digest(decision.evidence)&&decision.at>=reviewAt,'UNLOCK')
  const independent=decision.actor!==owner
  const unlocked=next==='manual-review-only'&&independent
  return {incident,unlocked,authorized:false,signed:false,
    requires:unlocked?[]:['independent-reverification','complete-retest'],next}
}
