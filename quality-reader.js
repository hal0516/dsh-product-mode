// Local-only projections. The session CLI must independently check every handoff.
function qualityComparison(stories,coverage){
  return stories.map(({id,title,operation,expected})=>({id,title,operation,expected,
    cases:coverage.filter(c=>c.requirement===id)}))
}
function qualityPlanMismatch(plan,stories){
  try{
    const ids=planIds(plan)
    return ids.length!==stories.length||stories.some(s=>s.conflict||!s.operation||!s.expected||!ids.includes(s.id))
  }catch{return true}
}
function qualityPlanNote(plan){
  // Only display the canonical header, never arbitrary instructions from the plan.
  const lines=plan.split(/\r?\n/)
  const fields=lines.filter(line=>/用户签收[:：]/.test(line.replace(/[\p{C}\s*_]/gu,'')))
  if(fields.length!==1||lines.slice(0,lines.indexOf(fields[0])).some(line=>line.trim()&&!/^# [^`~]+$/.test(line)))return null
  const match=fields[0].match(/^- 用户签收：(未签收|本机已正式签收（(\d{4}-\d{2}-\d{2})，D-(?!0+）)\d{3,6}）)$/)
  if(!match||match[1]!==parseStatus(plan).signoff)return null
  if(match[2]){
    const date=new Date(match[2])
    if(!Number.isFinite(date.getTime())||date.toISOString().slice(0,10)!==match[2])return null
  }
  return match[1]
}
async function readQuality(load,version,root,signal){
  const check=(ok,reason='HISTORY')=>{if(!ok)throw Error(reason)}
  check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)&&typeof root==='string'&&root.trim(),'PROJECT')
  const parent=`.product/iterations/v${version}`,folder=parent+'/quality-local'
  const read=async p=>{signal?.throwIfAborted();const v=await load(p,signal);signal?.throwIfAborted();return v}
  const name=n=>String(n).padStart(6,'0')+'.json'
  async function list(){
    const dir=await read(folder)
    if(dir===null)return 0
    check(!dir?.truncated&&Array.isArray(dir.entries)&&dir.entries.length<=128,'LIST')
    const files=dir.entries.map(e=>{check(e?.type==='file'&&typeof e.name==='string','LIST');return e.name}).sort()
    check(files.every((n,i)=>n===name(i+1)),'GAP')
    return files.length
  }
  const count=await list()
  if(!count){
    const plan=await read(parent+'/PLAN.md');check(typeof plan==='string','PLAN')
    const stories=requirements(plan)
    check(await list()===0&&await read(parent+'/PLAN.md')===plan,'CONFLICT')
    const mismatch=qualityPlanMismatch(plan,stories)
    return {planNote:qualityPlanNote(plan),revision:0,assessment:null,planChanged:false,mismatch,comparison:mismatch?[]:qualityComparison(stories,[])}
  }
  const enc=new TextEncoder()
  async function digest(text){
    const bytes=await globalThis.crypto.subtle.digest('SHA-256',enc.encode(text))
    return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,'0')).join('')
  }
  const plan=await read(parent+'/PLAN.md');check(typeof plan==='string','PLAN')
  const planHash=await digest(plan)
  let head=null,prior=null,after=null,remaining=4*1024*1024,planChanged=false
  for(let i=1;i<=count;i++){
    const raw=await read(folder+'/'+name(i));check(typeof raw==='string')
    const size=enc.encode(raw).length;remaining-=size;check(size<=262144&&remaining>=0,'SIZE')
    const {checksum,...body}=JSON.parse(raw)
    check(body.root===root&&body.version===version&&body.data?.version===version,'PROJECT')
    check(body.previous===head&&body.revision===i&&checksum===await digest(JSON.stringify(body)))
    const data=body.data
    if(prior)check(JSON.stringify(prior.requirements)===JSON.stringify(data.requirements)&&
      JSON.stringify(prior.events)===JSON.stringify(data.events.slice(0,prior.events.length)),'REWRITE')
    qualityRevision(data,prior,after,body.at)
    after=body.at;prior=data;head=await digest(raw);planChanged ||= body.planHash!==planHash
  }
  check(await list()===count&&await read(parent+'/PLAN.md')===plan,'CONFLICT')
  const review=qualityReview(prior)
  // A valid subset is not coverage of the whole iteration.
  const expected=requirements(plan),known=new Set(prior.requirements.map(r=>r.id))
  const missing=expected.filter(r=>!known.has(r.id)).map(r=>r.id)
  const mismatch=qualityPlanMismatch(plan,expected)||missing.length>0||known.size!==expected.length
  const precheck=planChanged||mismatch?null:{kind:'quality.check.v1',root,version,revision:count,head,planHash,baseline:prior.baseline}
  return {planNote:qualityPlanNote(plan),precheck,revision:count,planChanged,head,missing,mismatch,assessment:planChanged||mismatch?null:review,
    comparison:planChanged||mismatch?[]:qualityComparison(expected,review.coverage),
    latest:planChanged||mismatch?null:qualityLatest(prior),
    actions:planChanged||mismatch?[]:qualityActions(prior)}
}

async function qualityDeliveryStats(load,version,root,signal){
  const journal=[]
  const track=async (p,s)=>{
    const value=await load(p,s)
    if(p.includes('/dispatch-local/runs/'))journal.push(value)
    return value
  }
  // Only use records after the whole run log passes normal validation.
  await readTeamLog(track,version,root,signal)
  return qualitySummarize(journal)
}

function qualitySummarize(journal){
  const rows=new Map(),samples=[]
  let excluded=0
  for(const text of journal){
    const {event,at,raw}=JSON.parse(text)
    if(['late','reserve','retry','release'].includes(event.action))continue
    const packet=JSON.parse(raw),id=event.run
    let current=rows.get(id)
    if(!current){
      const complexity=packet.assignments.find(a=>a.task===event.task)?.complexity
      // Different requests can reuse a task number; never merge their first attempts.
      current={sample:{task:id,attempt:event.attempt,complexity,actualModel:null},review:1,start:null}
      rows.set(id,current)
    }
    if(event.action==='stopped'){
      if(current.review===1)excluded++
      rows.delete(id);continue
    }
    const time=Date.parse(at)
    if(!Number.isFinite(time)||time<current.lastTime)current.invalidTime=true
    current.lastTime=time
    if(event.action==='running'&&current.start===null)current.start=time
    if(event.action==='submitted')current.pending=true
    if(!['returned','reviewed'].includes(event.action))continue
    samples.push({...current.sample,review:current.review++,verdict:event.action==='returned'?'returned':'passed',start:current.start,end:current.invalidTime?null:time})
    current.pending=false;current.start=null
  }
  for(const record of rows.values())if(record.pending){
    samples.push({...record.sample,review:record.review,verdict:'pending',start:record.start,end:null})
  }
  // The existing journal records assignments, not verified execution versions.
  const stats=qualityStats(samples)
  const unattributed=stats.groups.reduce((n,g)=>n+(g.actualModel===null?g.total:0),0)
  return {...stats,excluded,unattributed}
}
