// Local observations, not a scheduler. External references must be checked by the session.
const check=(ok,code)=>{if(!ok)throw Error(code)}
const ref=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v)
const overlaps=(a,b)=>a&&b&&[a,b].map(s=>s.toUpperCase()+'/').some((s,i,p)=>s.startsWith(p[1-i]))
export function ledger(){return {revision:0,items:[],refs:[],retired:[]}}
// Rebuilt during replay, not serialized: existing ledger checksums must stay stable.
const pastOwners=new WeakMap()
function remember(state,prior){
  if(!prior.worker)return
  if(!pastOwners.has(state))pastOwners.set(state,new Map())
  pastOwners.get(state).set(prior.run,{request:prior.request,task:prior.task,attempt:prior.attempt,worker:prior.worker})
}

// Replay-only bindings preserve old checksums and survive retry/release of a task.
const reviewBindings=new WeakMap()
function bindReviewer(state,prior,actor){
  check(ref(actor),'IDENTITY')
  if(prior.reviewerRef){check(prior.reviewerRef===actor,'IDENTITY');return}
  const {request,task,reviewer}=prior
  if(!reviewBindings.has(state))reviewBindings.set(state,new Map())
  const bindings=reviewBindings.get(state)
  if(state.refs.includes(actor)){
    const bound=bindings.get(actor)
    check(bound&&bound.request===request&&reviewer&&bound.reviewer===reviewer&&!bound.tasks.has(task),'IDENTITY')
    bound.tasks.add(task)
  }else{
    state.refs.push(actor)
    bindings.set(actor,{request,reviewer,tasks:new Set([task])})
  }
  prior.reviewerRef=actor
}

export function observe(state,packet,event,id=globalThis.crypto.randomUUID()){
  const {action,task,attempt,run,actor,evidence}=event||{}
  check(event&&Object.keys(event).length===6&&[action,task,run,actor,evidence].every(v=>typeof v==='string')&&Number.isSafeInteger(attempt),'EVENT')
  const row=packet.assignments.find(r=>r.task===task)
  check(row,'TASK')
  const request=packet.requestId.toLowerCase()
  const prior=state.items.find(r=>r.task===task)
  const note=evidence.trim()
  check(note&&evidence.length<=1000&&!/[\p{Cc}\p{Cf}]/u.test(evidence),'EVIDENCE')
  if(action==='late'){
    const old=pastOwners.get(state)?.get(run)
    check(old&&old.task===task&&old.request===request&&old.attempt===attempt&&old.worker===actor&&prior?.run!==run,'ATTEMPT')
    const late=state.late??=[]
    check(!late.some(r=>r.run===run&&r.evidence.trim()===note),'DUPLICATE')
    late.push({task,request,run,attempt,actor,evidence})
  }else if(action==='reserve'){
    check(!prior,'OCCUPIED')
    check(!state.retired.some(r=>r.request===request&&r.task===task),'RETIRED')
    check(attempt===1&&!run&&!actor,'ATTEMPT')
    const active=state.items.filter(r=>r.state!=='reviewed')
    check(active.length<3&&active.filter(r=>r.request===request).length<packet.parallel,'CAPACITY')
    for(const r of active){
      check(!overlaps(row.scope,r.scope),'OVERLAP')
      check(row.agent!==r.agent&&row.reviewer!==r.agent&&row.agent!==r.reviewer,'AGENT')
    }
    state.items.push({task,request,base:packet.base,attempt,run:id,agent:row.agent,reviewer:row.reviewer,scope:row.scope,
      requestedModel:row.model,requestedEffort:row.effort,actualModel:null,state:'reserved',evidence,worker:''})
  }else{
    check(prior&&prior.request===request&&attempt===prior.attempt&&run===prior.run,'ATTEMPT')
    const from=prior.state
    if(action==='release'){
      // Only after independent reconciliation: never infer stop from inactivity.
      check(['reserved','stopped'].includes(from)&&ref(actor)&&!state.refs.includes(actor),'RECONCILE')
      remember(state,prior)
      state.refs.push(actor)
      state.retired.push({request,task,run,attempt,confirmedBy:actor})
      state.items.splice(state.items.indexOf(prior),1)
    }else if(action==='retry'){
      check(from==='stopped'&&attempt<=packet.retries&&!actor,'RETRY')
      remember(state,prior)
      delete prior.audit;delete prior.reviewerRef
      Object.assign(prior,{attempt:attempt+1,run:id,worker:'',state:'reserved'})
    }else if(action==='running'&&from==='reserved'){
      check(ref(actor)&&!state.refs.includes(actor),'IDENTITY')
      state.refs.push(actor);prior.worker=actor;prior.state='running'
    }else if(action==='reviewed'||action==='returned'){
      check(from==='submitted','TRANSITION')
      bindReviewer(state,prior,actor)
      prior.audit=actor;prior.state=action
    }else{
      check(prior.worker&&actor===prior.worker,'IDENTITY')
      const allowed={running:['blocked','submitted','stopped'],blocked:['running','stopped'],returned:['running','stopped'],submitted:['stopped']}
      check(allowed[from]?.includes(action),'TRANSITION')
      delete prior.audit
      prior.state=action
    }
    prior.evidence=evidence
  }
  state.revision++
  return state
}
