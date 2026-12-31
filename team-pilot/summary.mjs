import {complete} from './complete.mjs'
import {blocked} from './blocked.mjs'
// Trial contract: one row per assignment; only current attempt + owner is eligible.
export function summary(assignments, reports) {
  if(!Array.isArray(assignments)||!Array.isArray(reports)) throw Error('INPUT')
  const ids=new Set()
  for(const a of assignments){
    if(!a || typeof a.id!=='string'||!a.id.trim()||typeof a.owner!=='string'||!a.owner.trim() ||
       !Number.isSafeInteger(a.attempt)||a.attempt<1||ids.has(a.id)) throw Error('ASSIGNMENT')
    ids.add(a.id)
  }
  return assignments.map(({id,owner,attempt})=>{
    const rows=reports.filter(r=>r?.id===id && r.owner===owner && r.attempt===attempt)
    let state='missing'
    if(rows.length>1) state='conflict'
    if(rows.length===1) {
      const r=rows[0]
      state=blocked(r)?'blocked':complete(r)?'done':r.status==='failed'?'failed':'pending'
    }
    return {id,owner,attempt,state}
  })
}
