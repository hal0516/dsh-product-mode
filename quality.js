// Pure replay for a single release. References are not proof of host identity.
function qualityReview(input){
  const check=(ok,reason)=>{if(!ok)throw Error(reason)}
  const text=v=>typeof v==='string'&&v.length>0&&v.length<=500&&v.trim()===v&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(v)
  const key=v=>text(v)&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v)
  const {version,baseline,requirements,events}=input||{}
  check(key(version)&&/^\d+\.\d+\.\d+$/.test(version)&&key(baseline),'BASELINE')
  check(Array.isArray(requirements)&&requirements.length<=500&&Array.isArray(events)&&events.length<=2000,'LIMIT')
  const cases=new Map(),ids=new Set(),defects=new Map(),latest=new Map(),runs=new Map(),failures=new Map()
  const independent=(d,actor)=>![...defects.values()].some(other=>(other.task===d.task||other.case===d.case)&&other.owner===actor)
  for(const r of requirements){
    check(key(r?.id)&&!ids.has(r.id)&&Array.isArray(r.cases)&&r.cases.length>0&&r.cases.length<=100,'REQUIREMENT')
    ids.add(r.id)
    for(const c of r.cases){
      check(key(c)&&!cases.has(c),'CASE')
      cases.set(c,r.id)
    }
  }
  for(const [i,e] of events.entries()){
    check(e?.seq===i+1&&e.version===version&&key(e.baseline)&&key(e.actor)&&text(e.evidence),'EVENT')
    if(e.kind==='test'){
      check(key(e.run)&&!runs.has(e.run)&&cases.has(e.case)&&['pass','fail','skip','interrupted'].includes(e.result),'RUN')
      runs.set(e.run,e)
      latest.set(e.case,e)
      if(e.result==='fail'){
        failures.set(e.case,e.run)
        for(const defect of defects.values())if(defect.case===e.case){
          defect.state='open';defect.failure=e.run;defect.reopened=true;delete defect.fix;delete defect.retest;delete defect.closedAt
        }
      }
    }else if(e.kind==='defect'){
      const failure=runs.get(e.run)
      check(key(e.id)&&!defects.has(e.id)&&key(e.task)&&key(e.owner)&&text(e.steps),'DEFECT')
      check(failure?.result==='fail'&&failure.baseline===(Object.hasOwn(e,'failureBaseline')?e.failureBaseline:e.baseline)&&failures.get(failure.case)===e.run&&cases.get(failure.case)===e.requirement,'FAILURE')
      defects.set(e.id,{id:e.id,task:e.task,requirement:e.requirement,case:failure.case,owner:e.owner,steps:e.steps,failure:e.run,state:'open'})
    }else{
      const d=defects.get(e.id)
      check(d,'UNKNOWN_DEFECT')
      if(e.kind==='start'){
        check(d.state==='open'&&e.actor===d.owner,'OWNER')
        d.state='fixing'
      }else if(e.kind==='fix'||e.kind==='refix'){
        check((e.kind==='fix'?d.state==='fixing':d.state==='retest'&&d.fix.baseline!==e.baseline)&&e.actor===d.owner&&e.baseline!==runs.get(d.failure).baseline,'FIX')
        d.state='retest';d.fix={seq:e.seq,baseline:e.baseline,evidence:e.evidence}
      }else if(e.kind==='close'){
        const test=runs.get(e.run)
        check(d.state==='retest'&&independent(d,e.actor)&&test?.actor===e.actor,'REVIEWER')
        check(test===latest.get(d.case)&&test.result==='pass'&&test.seq>d.fix.seq&&test.baseline===d.fix.baseline&&test.baseline===e.baseline,'RETEST')
        d.state='closed';d.retest=e.run;d.closedAt=e.seq
      }else if(e.kind==='recheck'){
        const test=latest.get(d.case)
        check(d.state==='closed'&&independent(d,e.actor)&&test?.actor===e.actor,'REVIEWER')
        check(test.run===e.run&&test.result==='pass'&&test.seq>d.closedAt&&test.baseline===e.baseline,'RETEST')
        d.retest=e.run;d.closedAt=e.seq
      }else throw Error('ACTION')
    }
  }
  const coverage=Array.from(cases,([name,requirement])=>{
    const run=latest.get(name)
    return {requirement,case:name,result:!run?'missing':run.baseline!==baseline?'stale':run.result,run:run?.run||null}
  })
  const issues=[...defects.values()]
  const blockers=coverage.filter(c=>c.result!=='pass').map(c=>'case:'+c.case)
  if(!coverage.length)blockers.push('empty')
  for(const d of issues){
    d.failureBaseline=runs.get(d.failure).baseline
    const last=latest.get(d.case)
    if(last.result==='pass'&&last.baseline===baseline&&!independent(d,last.actor))d.selfTest=true
    if(d.retest)d.reviewer=runs.get(d.retest).actor
    if(d.state!=='closed')blockers.push('defect:'+d.id)
    else if(runs.get(d.retest).baseline!==baseline||!independent(d,runs.get(d.retest).actor))blockers.push('recheck:'+d.id)
  }
  // A later green run alone cannot erase an untriaged failure.
  const linked=new Set(issues.map(d=>d.failure))
  for(const run of failures.values())if(!linked.has(run))blockers.push('failure:'+run)
  return {version,baseline,coverage,issues,blockers,readyForReview:!blockers.length,signed:false}
}
// Offer transitions only from the verified history. A choice is not approval.
function qualityActions(data){
  const r=qualityReview(data),actions=[]
  const tests=new Map(data.events.filter(e=>e.kind==='test').map(e=>[e.run,e]))
  for(const b of r.blockers)if(b.startsWith('failure:')){
    const run=b.slice(8),failed=tests.get(run)
    const c=r.coverage.find(c=>c.case===failed.case)
    actions.push({kind:'defect',requirement:c.requirement,case:c.case,run,failureBaseline:failed.baseline})
  }
  for(const d of r.issues){
    const {id,requirement,task,owner}=d,base={id,requirement,task,owner,case:d.case}
    if(d.state==='open'||d.state==='fixing'){
      actions.push({...base,kind:d.state==='open'?'start':'fix',actor:owner})
      continue
    }
    const c=r.coverage.find(c=>c.case===d.case),test=tests.get(c.run)
    const closing=d.state==='retest'
    if(closing&&d.fix.baseline!==r.baseline){
      actions.push({...base,kind:'refix',actor:owner})
      continue
    }
    if(c.result!=='pass'||(closing?test.seq<=d.fix.seq||test.baseline!==d.fix.baseline:
      !r.blockers.includes('recheck:'+id)||test.seq<=d.closedAt))continue
    if(r.issues.some(other=>(other.task===task||other.case===d.case)&&other.owner===test.actor))continue
    actions.push({...base,kind:closing?'close':'recheck',actor:test.actor,run:test.run})
  }
  return actions
}

function qualityDraft({root,version,head,revision},action,fields){
  const key=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v)
  const text=v=>typeof v==='string'&&v.trim()===v&&v.length>0&&v.length<=500&&!/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(v)
  const {kind,requirement,run}=action,initial=kind==='defect'
  const {id,actor}=initial?fields:action
  if(!root||!/^\d+\.\d+\.\d+$/.test(version)||!/^[a-f0-9]{64}$/.test(head)||!Number.isSafeInteger(revision)||revision<1||
    !['defect','start','fix','refix','close','recheck'].includes(kind)||!key(id)||!key(actor)||!text(fields.evidence))throw Error('FIELDS')
  const event={kind,id,actor,evidence:fields.evidence}
  if(initial){
    const {owner,task,steps}=fields
    if(!key(owner)||!key(task)||!text(steps))throw Error('FIELDS')
    Object.assign(event,{requirement,run,owner,task,steps,failureBaseline:action.failureBaseline})
  }else if(kind==='close'||kind==='recheck')event.run=run
  return {kind:'quality.event.v1',root,version,revision,head,event}
}
if(typeof module!=='undefined')module.exports={qualityReview,qualityActions,qualityDraft}
