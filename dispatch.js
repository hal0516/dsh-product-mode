// Pure data checks for the browser and the reviewing session. Never dispatches.
const packetKeys = ['kind','root','version','base','requestId','parallel','retries','assignments']
const rowKeys = ['task','role','agent','reviewer','scope','complexity','risk','model','effort']
const validId=s=>typeof s==='string'&&s.length>0&&s.length<=512&&s===s.trim()&&!/[\p{Cc}\p{Cf}]/u.test(s)
function routeKey(provider,model){
  check(validId(provider)&&validId(model),'CATALOG')
  return encodeURIComponent(provider)+'/'+encodeURIComponent(model)
}
function routesFrom(rows){
  check(Array.isArray(rows),'CATALOG')
  const seen=new Set()
  return rows.map(({provider,model,efforts,name})=>{
    const key=routeKey(provider,model)
    check(!seen.has(key)&&Array.isArray(efforts)&&efforts.every(validId)&&new Set(efforts).size===efforts.length,'CATALOG')
    seen.add(key)
    return {key,name:validId(name)?name:model,efforts:efforts.map(e=>e==='auto'||e.startsWith('~')?'~'+e:e)}
  })
}
function intersect(catalog,policy){
  check(typeof policy?.enabled==='boolean','SETTINGS')
  if(!policy.enabled)return {routes:[],partial:false}
  check(Array.isArray(policy.allowedModels)&&Array.isArray(catalog?.groups)&&Array.isArray(catalog.routableProviders)&&Array.isArray(catalog.failures),'CATALOG')
  const allowed=new Set(policy.allowedModels.map(r=>routeKey(r.provider,r.model)))
  check(allowed.size===policy.allowedModels.length,'SETTINGS')
  const rows=[]
  for(const group of catalog.groups){
    if(!catalog.routableProviders.includes(group.id)||catalog.failures.some(f=>f.id===group.id))continue
    for(const m of group.models){
      if(!allowed.has(routeKey(group.id,m.id)))continue
      rows.push({provider:group.id,model:m.id,name:m.name,efforts:m.reasoning?m.reasoning.efforts.map(e=>e.id):[]})
    }
  }
  return {routes:routesFrom(rows),partial:catalog.failures.length>0||rows.length!==allowed.size}
}
async function discover(remote){
  let timer
  try{
    const read=async()=>{
      const settings=await Promise.resolve().then(()=>remote.settings.describe()).catch(()=>{throw Error('POLICY_RPC')})
      check(settings?.ok===true,'SETTINGS')
      const entries=settings.value.namespaces.filter(r=>r.ns==='subagent-model-selection-settings')
      check(entries.length===1,'POLICY_NS')
      const policy=entries[0].value
      if(policy?.enabled!==true)return intersect(null,policy)
      const catalog=await Promise.resolve().then(()=>remote.models.catalog()).catch(()=>{throw Error('MODEL_RPC')})
      check(catalog?.ok===true,'CATALOG')
      return intersect(catalog.value,policy)
    }
    return await Promise.race([read(),new Promise((_,reject)=>{timer=setTimeout(()=>reject(Error('TIMEOUT')),12000)})])
  }finally{clearTimeout(timer)}
}

function check(ok,code='FORMAT') {
  if (!ok) throw Error(code)
}

function exact(value,keys) {
  check(value && typeof value==='object' && !Array.isArray(value) &&
    Reflect.ownKeys(value).length===keys.length && keys.every(key=>{
      const field=Object.getOwnPropertyDescriptor(value,key)
      return field?.enumerable && Object.hasOwn(field,'value')
    }))
}

function highRisk(risk) {
  return risk==='R3' || risk==='R4'
}

function recommend({complexity,risk,model,effort}) {
  check(typeof complexity==='string' && /^L[1-5]$/.test(complexity) &&
    typeof risk==='string' && /^R[1-4]$/.test(risk))
  check(model==='auto'?effort==='auto':typeof model==='string'&&model.length<=10000&&validId(effort?.startsWith('~')?effort.slice(1):effort),'MODEL')
  const tier=complexity==='L5'||risk==='R4'?'reasoning':highRisk(risk)||['L3','L4'].includes(complexity)?'advanced':complexity==='L1'?'light':'standard'
  return {model,effort,tier}
}

function validName(name) {
  return name!=='lead' && /^[a-z][a-z0-9-]{0,31}$/.test(name)
}

// Lexical intentions, not grants. The session must still verify actual paths,
// permissions, links, running writers and costs before accepting an assignment.
function addScope(scope,paths) {
  if(scope==='') return
  check(scope.length<=512 && scope===scope.normalize('NFKC'),'SCOPE')
  const parts=scope.split('/')
  for(const part of parts) {
    check(/^[\p{L}\p{N}_.@-]{1,255}$/u.test(part) && !part.endsWith('.') &&
      !/^\.(git|product)$/i.test(part) && !/^(con|prn|aux|nul|com[1-9]|lpt[1-9])(?:\.|$)/i.test(part),'SCOPE')
  }
  const path=scope.toUpperCase()+'/'
  check(!paths.some(old=>old.startsWith(path)||path.startsWith(old)),'OVERLAP')
  paths.push(path)
}

function validateDispatch(packet,root,board,routes) {
  return validate(packet,root,board,row=>{
    const result=recommend(row)
    check(Array.isArray(routes)&&routes.length,'CATALOG')
    if(row.model!=='auto'){
      const selected=routes.find(r=>r.key===row.model)
      check(selected&&(row.effort==='auto'||selected.efforts.includes(row.effort)),'MODEL')
    }
    return result
  })
}
function validate(packet,root,board,resolve) {
  exact(packet,packetKeys)
  check(packet.kind==='team.plan.v2' && typeof packet.requestId==='string' &&
    /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(packet.requestId))
  check(typeof root==='string' && root.trim() && root===packet.root,'PROJECT')
  check(board && typeof packet.version==='string' && packet.version===board.version &&
    Number.isSafeInteger(packet.base) && packet.base>0 && packet.base===board.revision,'CONFLICT')
  const {parallel,retries,assignments}=packet
  check(Number.isInteger(parallel) && parallel>=1 && parallel<=3 &&
    Number.isInteger(retries) && retries>=0 && retries<=1,'LIMIT')
  check(Array.isArray(assignments) && Array.isArray(board.tasks))
  check(assignments.length>=1 && assignments.length<=6,'LIMIT')
  check(Reflect.ownKeys(assignments).length===assignments.length+1)

  const tasks=new Map(board.tasks.map(task=>[task.id,task]))
  const assigned=new Set(), agents=new Set(), paths=[]
  const warnings=new Set(['ROUTE_CHECK'])
  const result=[]
  for(let i=0;i<assignments.length;i++) {
    check(Object.hasOwn(assignments,i))
    const row=assignments[i]
    exact(row,rowKeys)
    check(rowKeys.every(key=>typeof row[key]==='string'))
    const task=tasks.get(row.task)
    check(task?.status==='todo' && !assigned.has(row.task),'TASK')
    check(!task.depends || tasks.get(task.depends)?.status==='done','DEPENDENCY')
    assigned.add(row.task)
    check(row.role.trim() && row.role.length<=40 && !/[\p{Cc}\p{Cf}]/u.test(row.role),'ROLE')
    check(validName(row.agent) && !agents.has(row.agent),'AGENT')
    agents.add(row.agent)
    check(validName(row.reviewer),'REVIEWER')
    addScope(row.scope,paths)
    const recommended=resolve(row)
    if(highRisk(row.risk)) warnings.add('HIGH_RISK')
    if(row.model!=='auto') warnings.add('EXPLICIT')
    result.push({...row,taskTitle:task.title,criteria:task.criteria,recommended})
  }
  check(result.every(row=>!agents.has(row.reviewer)),'REVIEWER')
  return {assignments:result,warnings:[...warnings]}
}

// Replay is only for comparing the original receipt digest, never fresh approval.
function replayPlan(packet,root,board){return validate(packet,root,board,recommend)}
if(typeof module!=='undefined') module.exports={validateDispatch,recommend,discover,routesFrom,intersect,replayPlan}
