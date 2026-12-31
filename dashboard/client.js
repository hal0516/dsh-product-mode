// Generated from the dashboard source modules by build.mjs.
window.__ModuleLoader__.load({
  id: '@local/product-dashboard',
  factory(require) {
    const React = require('react');
    const modelScopes = new WeakMap();
    const sessionScopes = new WeakMap();
    const boardModel = (()=>{const module={exports:{}};
// Shared by the embedded dashboard and Node. No storage or host APIs.
const boardRules = {
  decision: { id:'id', subject:'id', title:'text', owner:'text', status:['pending','changes','recorded'], basis:'optional' },
  requirement: { id: 'id', title: 'text', priority: ['P0', 'P1', 'P2'], status: ['open', 'active', 'done'], expected: 'text' },
  design: { id: 'id', requirement: 'id', title: 'text', proposal: 'text', review: 'optional' },
  task: { id: 'id', design: 'id', title: 'text', owner: 'text', criteria: 'text', depends: 'dependency', status: ['todo', 'doing', 'blocked', 'done'], evidence: 'optional' },
  risk: { id: 'id', title: 'text', level: ['R1', 'R2', 'R3', 'R4'], owner: 'text', action: 'text', status: ['open', 'mitigating', 'verify', 'monitor', 'closed'], evidence: 'optional', review: 'text' }
};

function emptyBoard(version) {
  return validateBoard({ version, revision: 0, scope: '', requirements: [], designs: [], tasks: [], risks: [] });
}

function boardFields(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Reflect.ownKeys(value).length !== keys.length ||
      !keys.every(key => Object.prototype.propertyIsEnumerable.call(value, key))) throw Error('FIELDS');
}

function boardText(value, optional = false) {
  if (typeof value !== 'string' || (!optional && !value.trim())) throw Error('TEXT');
  if (value.length > 2000) throw Error('TOO_LONG');
}

function boardRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('REVISION');
}

function boardRow(kind, item) {
  const rules = boardRules[kind];
  boardFields(item, Object.keys(rules));
  for (const [key, rule] of Object.entries(rules)) {
    const value = item[key];
    if (Array.isArray(rule)) {
      if (!rule.includes(value)) throw Error('ENUM');
    } else if (rule === 'id' || rule === 'dependency') {
      if (rule === 'dependency' && value === '') continue;
      if (typeof value !== 'string' || !/^[A-Z][A-Z0-9-]{0,31}$/.test(value)) throw Error('ID');
    } else {
      boardText(value, rule === 'optional');
    }
  }
  if (((kind === 'task' && item.status === 'done') || (kind === 'risk' && item.status === 'closed')) &&
      !item.evidence.trim()) throw Error('EVIDENCE');
  if (kind==='decision' && item.status!=='pending' && !item.basis.trim()) throw Error('BASIS');
}

function validateBoard(board) {
  // No migration or mutation of previously reviewed rc.1 snapshots.
  const keys=['version','revision','scope','requirements','designs','tasks','risks'];
  if (board && Object.hasOwn(board,'decisions')) keys.push('decisions');
  boardFields(board,keys);
  if (typeof board.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(board.version)) throw Error('VERSION');
  boardText(board.version);
  boardRevision(board.revision);
  boardText(board.scope, true);
  const ids = new Set();
  const index = {};
  for (const kind of Object.keys(boardRules)) {
    const rows = kind==='decision' && !Object.hasOwn(board,'decisions') ? [] : board[kind + 's'];
    if (!Array.isArray(rows) || Reflect.ownKeys(rows).length !== rows.length + 1) throw Error('FIELDS');
    index[kind] = new Map();
    for (const row of rows) {
      boardRow(kind, row);
      if (ids.has(row.id)) throw Error('DUPLICATE_ID');
      ids.add(row.id);
      index[kind].set(row.id, row);
    }
  }
  if (new TextEncoder().encode(JSON.stringify(board)).length > 200 * 1024) throw Error('TOO_LARGE');
  for (const design of board.designs) {
    if (!index.requirement.has(design.requirement)) throw Error('REFERENCE');
  }
  for(const row of board.decisions||[]) {
    if(!index.requirement.has(row.subject) && !index.design.has(row.subject) && !index.task.has(row.subject) && !index.risk.has(row.subject)) throw Error('REFERENCE');
  }
  // Walk dependency chains iteratively so even a long chain uses constant stack space.
  const checked = new Set();
  for (const task of board.tasks) {
    const path = new Set();
    let cursor = task;
    while (!checked.has(cursor)) {
      if (path.has(cursor)) throw Error('CYCLE');
      path.add(cursor);
      if (!cursor.depends) break;
      cursor = index.task.get(cursor.depends);
      if (!cursor) throw Error('REFERENCE');
    }
    for (const row of path) checked.add(row);
    const design = index.design.get(task.design);
    if (!design) throw Error('REFERENCE');
    if (task.depends && (task.status === 'doing' || task.status === 'done') &&
        index.task.get(task.depends).status !== 'done') throw Error('DEPENDENCY');
    if (task.status !== 'done' && index.requirement.get(design.requirement).status === 'done') throw Error('UNFINISHED_TASK');
  }
  return board;
}

function applyChange(board, change) {
  validateBoard(board);
  boardFields(change, ['version', 'base', 'kind', 'item']);
  if (change.version !== board.version) throw Error('VERSION');
  boardRevision(change.base);
  if (change.base !== board.revision) throw Error('CONFLICT');
  const steps = change.kind === 'batch' ? change.item : [{ kind: change.kind, item: change.item }];
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 20) throw Error('BATCH');
  const next = { ...board, revision: board.revision + 1 };
  boardRevision(next.revision);
  for (const step of steps) {
    boardFields(step, ['kind', 'item']);
    const { kind, item } = step;
    if (kind === 'scope') {
      boardText(item);
      if (next.scope === item) throw Error('NO_CHANGE');
      next.scope = item;
    } else {
      if (typeof kind !== 'string' || !Object.hasOwn(boardRules, kind)) throw Error('KIND');
      boardRow(kind, item);
      const key = kind + 's';
      const rows = (next[key]||[]).slice();
      const pos = rows.findIndex(row => row.id === item.id);
      if (pos < 0) rows.push({ ...item });
      else {
        if (Object.keys(item).every(field => rows[pos][field] === item[field])) throw Error('NO_CHANGE');
        if (kind==='decision' && rows[pos].subject!==item.subject) throw Error('REFERENCE');
        // A decision applies to the reviewed content, never silently to its replacement.
        if (next.decisions && kind!=='decision') {
          const affected=new Set([item.id]);
          if (kind==='requirement') for (const d of next.designs) if(d.requirement===item.id) affected.add(d.id);
          next.decisions=next.decisions.map(d=>affected.has(d.subject)&&d.status==='recorded' ? {...d,status:'pending',basis:''}:d);
        }
        rows[pos] = { ...item };
      }
      next[key] = rows;
    }
    validateBoard(next);
  }
  // A batch can reverse its own edits. Compare values independent of field order.
  if (next.scope === board.scope && Object.keys(boardRules).every(kind => {
    const rows = next[kind + 's']||[];
    const previous = board[kind + 's']||[];
    return rows.length === previous.length && rows.every((row, i) => row === previous[i] ||
      Object.keys(row).every(field => previous[i][field] === row[field]));
  })) throw Error('NO_CHANGE');
  return next;
}

// Legacy free-form targets remain readable, but the editor and CLI require one explicit field.
function boardTarget(status) {
  const targets = []
  let fence = ''
  for (const line of status.split(/\r?\n/)) {
    const marker = line.trim().match(/^(`{3,}|~{3,})/)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && marker === line.trim()) fence = ''
    } else if (marker) fence = marker
    else if (!/^(?: {4}|\t)/.test(line)) {
      const field = line.trim().replace(/^[-*+]\s+/, '').replace(/\*\*/g,'').match(/^目标版本\s*[：:]\s*(.*)$/)
      if (field) targets.push(field[1])
    }
  }
  return targets.length === 1 && /^v?\d+\.\d+\.\d+$/.test(targets[0]) ? targets[0].replace(/^v/, '') : null
}
// New requests only. Historical replay must keep the original transition rules.
function applyRequest(board,change) {
  const next=applyChange(board,change);
  const seen=new Map();
  for(const {kind,item} of change.kind==='batch'?change.item:[change]) {
    if(kind!=='task' && kind!=='risk') continue;
    const fields=kind==='task'?['title','criteria','design','depends']:['title','level','action','review'];
    const terminal=kind==='task'?'done':'closed';
    const prior=seen.get(item.id) || board[kind+'s'].filter(row=>row.id===item.id);
    if(item.status===terminal && prior.some(row=>row.evidence.trim()===item.evidence.trim() &&
      fields.some(field=>row[field]!==item[field]))) throw Error('STALE_EVIDENCE');
    prior.push(item);
    seen.set(item.id,prior);
  }
  return next;
}
if (typeof module !== 'undefined') module.exports = { emptyBoard, validateBoard, applyChange, applyRequest, boardTarget };

return module.exports})()
const dispatchModel = (()=>{const module={exports:{}};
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

return module.exports})()
const runModel=(()=>{
// Local observations, not a scheduler. External references must be checked by the session.
const check=(ok,code)=>{if(!ok)throw Error(code)}
const ref=v=>typeof v==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(v)
const overlaps=(a,b)=>a&&b&&[a,b].map(s=>s.toUpperCase()+'/').some((s,i,p)=>s.startsWith(p[1-i]))
function ledger(){return {revision:0,items:[],refs:[],retired:[]}}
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

function observe(state,packet,event,id=globalThis.crypto.randomUUID()){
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

return {ledger,observe}})()
// cwd comes exclusively from the selected Session, never from product text.
async function readProduct(ctx, sessionId, cwd, relativePath) {
  const root = typeof cwd === 'string' ? cwd : cwd?.path
  const listing = relativePath === '.product/iterations' || /^\.product\/iterations\/v\d+\.\d+\.\d+\/(?:board|quality-local|dispatch-local\/runs)$/.test(relativePath)
  const allowed = /^\.product\/(?:(?:PRODUCT|STATUS|RISKS|QUALITY|ROADMAP|DECISIONS)\.md|iterations\/v\d+\.\d+\.\d+\/(?:PLAN\.md|(?:board|quality-local|dispatch-local\/runs)\/\d{6}\.json))$/
  if(cwd?.hostId && typeof relativePath==='string' && (relativePath.includes('/dispatch-local/')||relativePath.includes('/quality-local')))throw Error('invalid-product-location')
  if (!sessionId || !root || !/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(root) ||
      root.includes('\0') || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(root) ||
      typeof relativePath !== 'string' || (!listing && !allowed.test(relativePath))) {
    throw new Error('invalid-product-location')
  }
  const sep = root.startsWith('/') ? '/' : '\\'
  const location = path => cwd.hostId ? {path, hostId: cwd.hostId} : {path}
  const api = ctx.remote.workspaceFiles
  const parts = relativePath.split('/')
  const file = listing ? parts.at(-1) : parts.pop()
  let path = root
  let stage = 'stat'
  // DSH Client methods return RemoteResult, not raw Host values.
  const unwrap = reply => {
    if (reply.ok === false) throw reply.error
    if (reply.ok !== true) throw new Error('invalid-remote-result')
    return reply.value
  }
  try {
    // Host stat uses lstat first. Never follow a symlink in the record path.
    for (const part of parts) {
      path += (path.endsWith(sep) ? '' : sep) + part
      const reply = await api.stat(sessionId, location(path), cwd.signal)
      if (reply.ok === false && reply.error?.code === 'workspace-file/not-regular-file' && reply.error.details?.kind === 'directory') continue
      unwrap(reply)
      throw new Error('invalid-product-directory')
    }
    if (listing) {
      stage = 'list'
      return unwrap(await api.list(sessionId, location(path), cwd.signal))
    }
    stage = 'read'
    const limit = 256 * 1024
    const result = unwrap(await api.readBytes(sessionId, location(path + sep + file), {range: {offset: 0, length: limit}}, cwd.signal))
    if (!result.eof || result.data.byteLength > limit) throw new Error('product-record-too-large')
    stage = 'utf8'
    const text = new TextDecoder('utf-8', {fatal: true}).decode(result.data)
    if (text.includes('\0')) throw new Error('invalid-product-text')
    return text
  } catch (e) {
    if (e?.code === 'workspace-file/not-found') return null
    const reason = /^(workspace-file|gateway)\/[a-z-]+$/.test(e?.code) ? e.code :
      ['invalid-remote-result','invalid-product-directory','product-record-too-large','invalid-product-text'].includes(e?.message) ? e.message : 'error'
    throw Object.assign(new Error(reason), {diagnostic: `${file} · ${stage} · ${reason}`})
  }
}

// Read-only replay. Checks for corruption, not identity, authorization or verified stops.
async function readTeamLog(load,version,root,signal){
  const check=(ok,reason='HISTORY')=>{if(!ok)throw Error(reason)}
  check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)&&typeof root==='string'&&root.trim(),'PROJECT')
  const folder=`.product/iterations/v${version}/dispatch-local/runs`
  const file=n=>String(n).padStart(6,'0')+'.json'
  const read=async name=>{
    signal?.throwIfAborted()
    const data=await load(name,signal)
    signal?.throwIfAborted()
    return data
  }
  const list=async()=>{
    const listing=await read(folder)
    if(listing===null)return 0
    check(!listing?.truncated&&Array.isArray(listing?.entries),'PARTIAL')
    check(listing.entries.length<=128,'LIMIT')
    const names=listing.entries.map(e=>{check(e?.type==='file'&&typeof e.name==='string','GAP');return e.name}).sort()
    check(names.every((name,i)=>name===file(i+1)),'GAP')
    return names.length
  }
  const state=runModel.ledger(),count=await list()
  if(!count)return state
  check(globalThis.crypto?.subtle,'CRYPTO')
  const encoder=new TextEncoder(),boards=new Map(),requests=new Map()
  let remaining=4*1024*1024
  const record=async name=>{
    const text=await read(name)
    check(typeof text==='string','MISSING')
    const size=encoder.encode(text).byteLength
    remaining-=size
    check(size<=256*1024&&remaining>=0,'LIMIT')
    try{return JSON.parse(text)}catch{throw Error('JSON')}
  }
  const hash=async value=>{
    const buf=await globalThis.crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(value)))
    return Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('')
  }
  for(let i=1;i<=count;i++){
    const entry=await record(`${folder}/${file(i)}`)
    check(entry&&typeof entry==='object'&&Object.keys(entry).length===6)
    const {checksum,...body}=entry
    check(typeof body.raw==='string'&&typeof body.id==='string'&&/^[a-f0-9]{32}$/.test(body.id)&&
      typeof body.at==='string'&&Number.isFinite(Date.parse(body.at))&&new Date(body.at).toISOString()===body.at)
    check(checksum===await hash(body)&&body.previous===await hash(state))
    let packet
    try{packet=JSON.parse(body.raw)}catch{throw Error('JSON')}
    check(packet?.root===root&&packet.version===version,'PROJECT')
    check(['team.plan.v1','team.plan.v2'].includes(packet.kind)&&Number.isSafeInteger(packet.base)&&packet.base>0&&packet.base<=999999)
    if(!boards.has(packet.base)){
      const snapshot=await record(`.product/iterations/v${version}/board/${file(packet.base)}`)
      const board=boardModel.validateBoard(snapshot?.board)
      check(board.version===version&&board.revision===packet.base&&snapshot.change?.version===version&&snapshot.change.base===packet.base-1)
      boards.set(packet.base,board)
    }
    dispatchModel.replayPlan({...packet,kind:'team.plan.v2'},root,boards.get(packet.base))
    const request=packet.requestId.toLowerCase()
    check(!requests.has(request)||requests.get(request)===body.raw,'RECEIPT')
    requests.set(request,body.raw)
    runModel.observe(state,packet,body.event,body.id)
  }
  check(await list()===count,'CONFLICT')
  return state
}

// Client-only drafts. No persistent browser storage or host writes.
const boardLabels = {
  wbFresh:['请更新验证证据，或先改为未完成／未关闭状态。','Update the evidence or reopen this item first.'],
  wbDecision:['决策与评审','Decisions & reviews'],wbPendingReview:['待决定','Pending'],wbChanges:['需修改','Changes requested'],wbRecorded:['已记录','Recorded'],
  wbSubject:['关联对象','Linked item'],wbBasis:['意见及依据（待决定时可空）','Notes and basis (optional while pending)'],wbNeedBasis:['请填写意见及依据。','Add notes and a basis.'],
  wbDecisionHelp:['仅记录本版意见，不代表批准或签收。改动关联内容会重新打开已记录的评审。','Iteration notes only, not approval. Editing reviewed content reopens recorded reviews.'],
  wbReviewFirst:['先建立需求、设计、任务或风险，再发起评审。','Create an item before opening a review.'],wbQueue:['待处理评审','Open reviews'],wbStart:['发起评审','Start review'],wbTrace:['关联与证据','Links & evidence'],wbNoLinks:['尚无关联记录','No linked records'],
  wbChanged:['验收标准与计划不一致','Criteria differ from plan'],wbExtra:['基线外需求','Outside the plan'],wbRestoreDiff:['恢复将替换整版，以下为将受影响的编号','Restoring replaces the iteration. Affected IDs'],wbScopeChanged:['范围将改变','Scope will change'],wbNoDiff:['内容相同，无需恢复','Content identical; no restore needed'],
  wb:['版本工作区','Iteration workspace'], wbScope:['路线与范围','Roadmap & scope'], wbRequirement:['需求','Requirements'],
  wbDesign:['设计','Designs'], wbTask:['任务看板','Task board'], wbRisk:['风险与质量','Risks & quality'], wbHistory:['历史','History'],
  wbSummary:['概览','Summary'], wbRev:['记录版本','Revision'], wbRead:['只读 · 仅本机明确目标版且有计划时可编辑','Read only · editing requires a local target with a plan'],
  wbMode:['会话审核保存 · 工作记录与计划基线分开','Session review required · work records are separate from the plan'],
  wbNone:['暂无工作记录','No work records yet'],wbStage:['暂存此项','Stage item'],wbCancel:['取消编辑','Cancel edit'],wbNew:['新增','Add'],wbEdit:['编辑','Edit'],
  wbPending:['待审核 · 未保存','Pending · not saved'],wbUndo:['撤回上一步','Undo last edit'],wbDrop:['丢弃草稿','Discard draft'],wbConfirm:['确认丢弃','Confirm discard'],
  wbHint:['草稿仅在本页内存中。先复制再离开，刷新浏览器会丢失。不要填写密钥。','Drafts are in memory. Copy before leaving; a browser reload clears them. Do not enter secrets.'],
  wbHandoff:['将下方内容粘贴到当前产品会话，请求预览差异。确认保存后点概览刷新。','Paste into this product session and request a review. Confirm the diff, then refresh the overview.'],
  wbCopy:['复制变更单','Copy change request'],wbCopied:['已复制，尚未保存','Copied, not saved'],wbManual:['请全选并手动复制','Select all and copy manually'],
  wbConflict:['记录已改变。旧草稿未应用，请复制留存、对比新记录后重新编辑。','Revision changed. Copy your old draft, compare and edit again.'],
  wbSaved:['已在对应修订中找到相同变更，请核对最新记录。','An identical change was found in history. Check the current revision.'],
  wbSubmit:['生成变更单','Prepare request'],wbOriginal:['基线修订','Base revision'],wbHistoryHint:['恢复会替换整版工作记录，保留历史，仍需会话审核。','Restoring replaces all work records, retains history and requires review.'],
  wbRestore:['生成恢复申请','Request restore'],wbView:['查看修订','Inspect revision'],wbFirst:['初始空版','Empty initial revision'],
  wbError:['工作记录读取失败或不完整，已停止编辑。原计划仍可查阅。','Work records unavailable or incomplete. Editing disabled; the plan is still available.'],
  wbUnsaved:['请先暂存或取消当前编辑。','Stage or cancel the current edit first.'],wbPlan:['从计划带入需求','Start from plan'],
  wbScopeHelp:['本版拟交付的能力编号、非目标与验收路径。修改这里不会更改长期路线或原始计划。','Describe capabilities, exclusions and acceptance steps. This does not change the roadmap or baseline.'],
  wbDraftCount:['暂存项','Staged'],wbDone:['已完成','Done'],wbBlocked:['阻塞','Blocked'],wbOpenRisks:['未关闭版本风险','Open iteration risks'],
  wbStatsHint:['仅统计版本工作记录，不含项目台账。','Iteration records only; excludes the project register.'],
  wbDraftView:['草稿预览 · 不代表正式进度','Draft preview · not recorded progress'],wbOld:['旧稿仅供核对，不可提交','Prior draft for comparison only'],
  wbGateReview:['核验提示 · 不是放行结论','Review prompts · not gate approval'],wbGap:['基线尚未关联','Unlinked baseline IDs'],wbReviewGap:['设计缺评审依据','Designs without review'],wbTaskGap:['需求尚无任务','Requirements without tasks'],wbUnclear:['基线有冲突或未识别，请查原文','Missing or ambiguous baseline; check source'],
  wbPath:['变更单含项目路径，请仅交给本产品会话。','Includes the project path. Share only with this product session.'],
  wbNoReq:['请先新增或带入一项需求。','Add or import a requirement first.'],wbNoDesign:['请先关联一项设计。','Add a design first.'],
  wbId:['编号（大写字母开头，如 T-01）','ID (uppercase, e.g. T-01)'],wbTitle:['标题','Title'],wbPriority:['优先级','Priority'],wbStatus:['状态','Status'],wbExpected:['验收标准','Acceptance criteria'],
  wbReqRef:['关联需求','Requirement'],wbDesignRef:['关联设计','Design'],wbProposal:['原型或技术方案','Prototype or technical plan'],wbReview:['评审意见与依据（可空）','Review notes and rationale (optional)'],
  wbCriteria:['完成条件','Completion criteria'],wbDepends:['前置任务（可空）','Prerequisite (optional)'],wbEvidence:['证据与剩余风险（完成或关闭时必填）','Evidence and residual risk (required to finish or close)'],
  wbLevel:['风险级别','Severity'],wbAction:['影响、处置与负责人行动','Impact and response'],wbRecheck:['复查条件或期限','Review trigger or deadline'],
  wbTodo:['待办','To do'],wbDoing:['进行中','In progress'],wbOpen:['待处理','Open'],wbMitigating:['处置中','Mitigating'],wbVerify:['待复验','Verify'],wbMonitor:['监控中','Monitoring'],wbClosed:['已关闭','Closed'],
  wbRoadmap:['项目路线图','Project roadmap'],wbDecisions:['项目决策','Project decisions'],wbRegister:['项目风险台账','Project risk register'],wbQuality:['质量门禁与复盘','Quality gates and lessons'],
  wbLink:['工作区风险不改写项目台账。高风险需独立复验，关闭不代表用户签收。','Iteration risks do not overwrite the project register. High risks require independent review. Closure is not sign-off.'],
  wbGate:['存在未关闭的高风险，请先评估受影响的工作。','Open high risks: assess affected work before proceeding.'],
  wbInvalid:['请检查必填字段、编号、长度或关联项。','Check required fields, IDs, lengths and links.'],wbSize:['变更过大，请分批审核（至多 20 项，40 KiB）。','Split this request (up to 20 edits and 40 KiB).'],
  wbDup:['编号已存在，请编辑原条目或换用新编号。','ID exists. Edit the existing entry or use a new ID.'],wbSame:['内容没有变化。','No changes.'],wbCycle:['不能形成循环依赖。','Circular dependency.'],
  wbWait:['前置任务尚未完成。','Finish the prerequisite first.'],wbUnfinished:['关联任务尚未完成。','Linked tasks are unfinished.'],wbProof:['请先补充完成或关闭证据。','Provide evidence before closing.']
}
const wbKinds = {scope:'wbScope',requirement:'wbRequirement',design:'wbDesign',task:'wbTask',decision:'wbDecision',risk:'wbRisk',history:'wbHistory'}
const wbFields = {id:'wbId',title:'wbTitle',priority:'wbPriority',status:'wbStatus',expected:'wbExpected',requirement:'wbReqRef',proposal:'wbProposal',review:'wbReview',design:'wbDesignRef',owner:'owner',criteria:'wbCriteria',depends:'wbDepends',evidence:'wbEvidence',level:'wbLevel',action:'wbAction',scope:'wbScopeHelp'}
const wbStatuses = {open:'wbOpen',active:'wbDoing',done:'wbDone',todo:'wbTodo',doing:'wbDoing',blocked:'wbBlocked',mitigating:'wbMitigating',verify:'wbVerify',monitor:'wbMonitor',closed:'wbClosed'}
Object.assign(wbFields,{subject:'wbSubject',basis:'wbBasis'})
Object.assign(wbStatuses,{pending:'wbPendingReview',changes:'wbChanges',recorded:'wbRecorded'})
const wbOptions = {requirement:['open','active','done'],task:['todo','doing','blocked','done'],risk:['open','mitigating','verify','monitor','closed'],decision:['pending','changes','recorded']}
const wbDefaults = {
  decision:{id:'',subject:'',title:'',owner:'',status:'pending',basis:''},
  scope:{scope:''}, requirement:{id:'',title:'',priority:'P1',status:'open',expected:''},
  design:{id:'',requirement:'',title:'',proposal:'',review:''},
  task:{id:'',design:'',title:'',owner:'',criteria:'',depends:'',status:'todo',evidence:''},
  risk:{id:'',title:'',level:'R2',owner:'',action:'',status:'open',evidence:'',review:''}
}
const wbErrors = {BATCH:'wbSize',TOO_LARGE:'wbSize',NO_CHANGE:'wbSame',DUPLICATE_ID:'wbDup',CYCLE:'wbCycle',DEPENDENCY:'wbWait',UNFINISHED_TASK:'wbUnfinished',EVIDENCE:'wbProof'}
wbErrors.BASIS='wbNeedBasis'
wbErrors.STALE_EVIDENCE='wbFresh'
const wbCache = new Map()
function wbSubjects(board){return [...board.requirements,...board.designs,...board.tasks,...board.risks]}
function wbTrace(board,id){
  const designs=board.designs.filter(d=>d.requirement===id)
  const targets=new Set([id,...designs.map(d=>d.id)])
  const tasks=board.tasks.filter(row=>targets.has(row.design))
  for(const row of tasks) targets.add(row.id)
  return [...designs,...tasks,...(board.decisions||[]).filter(row=>targets.has(row.subject))]
}
function wbRestoreDiff(before,after){
  const index=b=>new Map([...wbSubjects(b),...(b.decisions||[])].map(r=>[r.id,r]))
  const a=index(before),b=index(after)
  return {scope:before.scope!==after.scope,ids:[...new Set([...a.keys(),...b.keys()])].filter(id=>!wbSame(a.get(id),b.get(id)))}
}
function wbRequest(board,steps) {
  if (!steps.length) return null
  const change = {version:board.version,base:board.revision,kind:'batch',item:steps}
  if (new TextEncoder().encode(JSON.stringify(change)).length>40958) throw Error('TOO_LARGE')
  return change
}
function wbPreview(board,steps) {
  const change = wbRequest(board,steps)
  return change ? boardModel.applyRequest(board,change) : board
}
function wbStats(board) {
  const done=board.tasks.filter(row=>row.status==='done').length
  const blocked=board.tasks.filter(row=>row.status==='blocked' || (row.depends && board.tasks.find(v=>v.id===row.depends)?.status!=='done')).length
  const risks=board.risks.filter(row=>row.status!=='closed')
  return {done,blocked,open:risks.length,high:risks.some(row=>['R3','R4'].includes(row.level)),pending:(board.decisions||[]).filter(r=>r.status!=='recorded').length}
}
function wbGaps(board,plan){
  const baseline=requirements(plan||'')
  const ids=new Set(board.requirements.map(r=>r.id))
  const expected=new Map(baseline.filter(r=>!r.conflict).map(r=>[r.id,r.expected]))
  const designsWithTasks=new Set(board.tasks.map(t=>t.design))
  const covered=new Set(board.designs.filter(d=>designsWithTasks.has(d.id)).map(d=>d.requirement))
  return {
    wbUnclear:!baseline.length||baseline.some(r=>r.conflict),
    wbGap:baseline.filter(r=>!ids.has(r.id)).map(r=>r.id),
    wbChanged:board.requirements.filter(r=>expected.has(r.id)&&expected.get(r.id)!==r.expected).map(r=>r.id),
    wbExtra:board.requirements.filter(r=>!baseline.some(b=>b.id===r.id)).map(r=>r.id),
    wbReviewGap:board.designs.filter(d=>{
      const reviews=(board.decisions||[]).filter(r=>r.subject===d.id)
      return !reviews.length||reviews.some(r=>r.status!=='recorded')
    }).map(d=>d.id),
    wbTaskGap:board.requirements.filter(r=>!covered.has(r.id)).map(r=>r.id)
  }
}
function wbPacket(root,change){
  const json=JSON.stringify({root,change})
  if (new TextEncoder().encode(json).length>40958) throw Error('TOO_LARGE')
  return json
}
function wbSame(a,b){
  if (a===b) return true
  if (!a||!b||typeof a!=='object'||typeof b!=='object'||Array.isArray(a)!==Array.isArray(b)) return false
  return Object.keys(a).length===Object.keys(b).length && Object.keys(a).every(k=>Object.hasOwn(b,k)&&wbSame(a[k],b[k]))
}
function wbDraftState(state,record,editable){
  if(!state) return null
  const change=state.restore!==null ? {version:state.board.version,base:state.board.revision,kind:'restore',item:state.restore} : wbRequest(state.board,state.steps)
  if(!state.editor && change && record.board.revision===change.base+1 && wbSame(record.change,change)) return 'saved'
  return !editable||!wbSame(state.board,record.board)?'stale':'current'
}
async function wbRevision(load,version,revision,signal) {
  if (revision===0) return {board:boardModel.emptyBoard(version)}
  const text=await load(`.product/iterations/v${version}/board/${String(revision).padStart(6,'0')}.json`,signal)
  const record=JSON.parse(text)
  boardModel.validateBoard(record.board)
  if (Object.keys(record).length!==3 || record.board.version!==version || record.board.revision!==revision || record.change?.base!==revision-1 || record.change.version!==version || typeof record.at!=='string' || new Date(record.at).toISOString()!==record.at) throw Error('record')
  return record
}
async function wbLatest(load,version,signal) {
  const listing=await load(`.product/iterations/v${version}/board`,signal)
  if (listing?.truncated) throw Error('partial')
  const files=(listing?.entries||[]).filter(e=>!(e.type==='file' && /^\.pending-[0-9a-f-]{36}$/.test(e.name))).sort((a,b)=>a.name.localeCompare(b.name))
  if (files.some((e,i)=>e.type!=='file'||e.name!==String(i+1).padStart(6,'0')+'.json')) throw Error('gap')
  const record=await wbRevision(load,version,files.length,signal)
  if(!files.length) return record
  const {change}=record
  const restore=change.kind==='restore'
  if(restore && (Object.keys(change).length!==4 || !Number.isSafeInteger(change.item) || change.item<0 || change.item>=change.base)) throw Error('restore')
  const previous=await wbRevision(load,version,restore?change.item:change.base,signal)
  const expected=restore?{...previous.board,revision:files.length}:boardModel.applyChange(previous.board,change)
  if(!wbSame(record.board,expected)) throw Error('history')
  return record
}
function Workbench({load,version,t,...props}) {
  const h=React.createElement
  const [record,setRecord]=React.useState(null)
  const [tick,retry]=React.useState(0)
  React.useEffect(()=>{
    const ctrl=new AbortController()
    const finish=value=>{if (!ctrl.signal.aborted) setRecord(value)}
    wbLatest(load,version,ctrl.signal).then(finish,()=>finish({failed:true}))
    return ()=>ctrl.abort()
  },[load,version,tick])
  return h('section',{className:'pm-board','aria-label':t('wb')},h('style',null,wbStyles),
    props.editable && h(BoardSelfTest,{t}),
    !record ? h('p',{role:'status'},t('loading')) : record.failed ? h('div',{role:'alert'},t('wbError'),h('button',{type:'button',onClick:()=>{setRecord(null);retry(n=>n+1)}},t('retry'))) :
    h(BoardView,{...props,record,load,t}))
}
function BoardDocument({name,label,load,t}) {
  const h=React.createElement
  const [open,setOpen]=React.useState(false)
  const [result,setResult]=React.useState(null)
  React.useEffect(()=>{
    if (!open) return
    const ctrl=new AbortController()
    const finish=value=>{if (!ctrl.signal.aborted) setResult(value)}
    load(`.product/${name}.md`,ctrl.signal).then(text=>finish({text}),()=>finish({failed:true}))
    return ()=>ctrl.abort()
  },[load,name,open])
  return h('details',{onToggle:e=>{setOpen(e.currentTarget.open);setResult(null)}},h('summary',null,t(label)),open && (result?.text ? h(RecordView,{text:result.text,t}) : h('p',{role:'status'},t(!result?'loading':result.failed?'failed':'missing'))))
}
function BoardEditor({editor,board,t,update,stage,cancel,error}) {
  const h=React.createElement
  const {kind,fields,existing}=editor
  const subject=wbSubjects(board)
  const options={status:wbOptions[kind],priority:['P0','P1','P2'],level:['R1','R2','R3','R4'],requirement:board.requirements,design:board.designs,depends:board.tasks.filter(v=>v.id!==fields.id)}
  const field=key=>{
    const attrs={'data-field':key,value:fields[key],onChange:e=>update({...fields,[key]:e.target.value}),required:!['depends','evidence','basis'].includes(key)&&!(key==='review'&&kind==='design'),disabled:existing&&['id','subject'].includes(key)}
    const rows=key==='subject'?subject:options[key]
    const caption=key==='review' && kind==='risk'?'wbRecheck':wbFields[key]
    const long=['scope','expected','proposal','review','criteria','action','evidence','basis'].includes(key)
    return h('label',{key,className:long?'wb-wide':''},t(caption),rows ? h('select',attrs,
      ['requirement','design','depends','subject'].includes(key) && h('option',{value:''},'—'),
      rows.map(r=>h('option',{key:r.id||r,value:r.id||r},r.id?`${r.id} · ${r.title}`:wbStatuses[r]?t(wbStatuses[r]):r))) : long ?
      h('textarea',{...attrs,rows:3,maxLength:2000}) : h('input',{...attrs,maxLength:key==='id'?32:2000}))
  }
  return h('form',{className:'wb-form',onSubmit:e=>{e.preventDefault();stage()}},
    h('strong',{className:'wb-wide'},t(existing?'wbEdit':'wbNew'),' · ',t(wbKinds[kind])),
    Object.keys(fields).map(field),error && h('p',{role:'alert',className:'wb-wide'},error),
    h('div',{className:'wb-tools wb-wide'},h('button',{className:'wb-action',type:'submit'},t('wbStage')),h('button',{type:'button',onClick:cancel},t('wbCancel'))))
}
function BoardHistory({load,board,t,restore}) {
  const h=React.createElement
  const [revision,select]=React.useState(board.revision)
  const [entry,show]=React.useState(null)
  React.useEffect(()=>{
    const ctrl=new AbortController()
    const finish=value=>{if(!ctrl.signal.aborted)show(value)}
    wbRevision(load,board.version,revision,ctrl.signal).then(finish,()=>finish({failed:true}))
    return ()=>ctrl.abort()
  },[load,board,revision])
  const diff=entry?.board && wbRestoreDiff(board,entry.board)
  return h('div',null,h('small',null,t('wbHistoryHint')),
    h('label',null,t('wbView'),h('select',{value:revision,onChange:e=>{show(null);select(Number(e.target.value))}},
      Array.from({length:board.revision+1},(_,i)=>board.revision-i).map(n=>h('option',{key:n,value:n},n?`#${n}`:t('wbFirst'))))),
    !entry || entry.failed ? h('p',{role:'status'},t(!entry?'loading':'wbError')) : h(React.Fragment,null,
      revision!==board.revision && (diff.scope||diff.ids.length ? h('div',{className:'wb-notice'},h('p',null,t('wbRestoreDiff'),' · ',[diff.scope&&t('wbScopeChanged'),...diff.ids].filter(Boolean).join(', ')),
        restore && h('button',{type:'button',onClick:()=>restore(revision)},t('wbRestore'))) : h('small',null,t('wbNoDiff'))),
      h('pre',null,JSON.stringify(entry,null,2))))
}

function BoardView({record,t,load,cacheKey,editable,plan,root,trialCache,ctx,sessionId,localQuality}) {
  const h=React.createElement
  const cache=trialCache||wbCache
  const base=record.board
  const blank=()=>({board:base,steps:[],editor:null,restore:null,tab:'scope'})
  const [state,setState]=React.useState(()=>{
    const cached=cache.get(cacheKey)
    return wbDraftState(cached,record,editable)==='saved'?{...blank(),saved:true}:cached||blank()
  })
  React.useEffect(()=>{if(state.saved)cache.delete(cacheKey)},[state.saved,cacheKey,cache])
  const [error,setError]=React.useState('')
  const [confirm,setConfirm]=React.useState(false)
  const [handoff,setHandoff]=React.useState(false)
  const [copied,setCopied]=React.useState('')
  const {steps,editor,tab,restore}=state
  const draft=steps.length>0||restore!==null
  const change=restore!==null?{version:base.version,base:state.board.revision,kind:'restore',item:restore}:wbRequest(state.board,steps)
  const json=wbPacket(root,change)
  const stale=!!(draft||editor) && wbDraftState(state,record,editable)==='stale'
  const locked=stale||!editable||restore!==null
  const board=React.useMemo(()=>stale?base:wbPreview(base,steps),[base,steps,stale])
  const stats=wbStats(board)
  const gaps=React.useMemo(()=>wbGaps(board,plan),[board,plan])
  const update=patch=>{
    const next={...state,saved:false,...patch}
    if (next.steps.length || next.editor || next.restore!==null) cache.set(cacheKey,next)
    else {cache.delete(cacheKey);next.board=base}
    setState(next);setError('');setCopied('');setConfirm(false);setHandoff(false)
  }
  const button=(text,onClick,attrs={})=>h('button',{type:'button',onClick,...attrs},text)
  const begin=(kind,row,existing=false)=>{
    const fields={...wbDefaults[kind],...row}
    update({tab:kind,editor:{kind,fields,existing}})
  }
  function stage(){
    const {kind,fields,existing}=editor
    if(!existing && fields.id && board[kind+'s']?.some(v=>v.id===fields.id)) return setError(t('wbDup'))
    const item=kind==='scope'?fields.scope:fields
    const next=[...steps,{kind,item}]
    try {wbPreview(base,next);wbPacket(root,wbRequest(base,next));update({steps:next,editor:null})}
    catch (e) {setError(t(wbErrors[e.message]||'wbInvalid')+' · '+e.message)}
  }
  const panel=(key,value)=>h('div',{key,'data-stat':key},h('small',null,t(key)),h('strong',null,value))
  const doc=(name,label)=>!trialCache && h(BoardDocument,{key:name,name,label,load,t})
  const option=v=>wbStatuses[v]?t(wbStatuses[v]):v
  function card(row){
    const badge=[row.priority,row.level,option(row.status)].filter(Boolean).join(' · ')
    const links=tab==='decision'?[]:wbTrace(board,row.id)
    return h('details',{className:'wb-card',key:row.id},
      h('summary',null,h('small',null,[row.id,badge,row.owner].filter(Boolean).join(' · ')),row.title),
      Object.entries(row).filter(([key,v])=>v&&!['title','id'].includes(key)).map(([key,v])=>h('div',{key,className:'wb-entry'},
        h('small',null,t(key==='review'&&tab==='risk'?'wbRecheck':wbFields[key])),key==='status'?option(v):v)),
      tab!=='decision' && h('div',{className:'wb-notice'},h('strong',null,t('wbTrace')),
        !links.length && h('small',null,t('wbNoLinks')),
        links.map(link=>h('div',{key:link.id,className:'wb-entry'},h('small',null,[link.id,link.subject||link.design||link.requirement,option(link.status),link.owner].filter(Boolean).join(' · ')),link.title,
          h('small',null,link.basis||link.evidence||link.review||'—')))),
      !locked && h('div',{className:'wb-tools'},button(t('wbEdit'),()=>begin(tab,row,true)),
        tab!=='decision' && button(t('wbStart'),()=>begin('decision',{subject:row.id,title:row.title}))))
  }
  function contents(){
    if(tab==='history') return h(BoardHistory,{load,board:base,t,restore:!locked&&!steps.length?n=>update({restore:n}):null})
    if(tab==='scope') return h(React.Fragment,null,
      h('p',{className:'wb-entry'},board.scope||t('wbScopeHelp')),
      !locked && button(t(board.scope?'wbEdit':'wbNew')+' · '+t('wbScope'),()=>begin('scope',{scope:board.scope},!!board.scope)),
      doc('ROADMAP','wbRoadmap'),doc('DECISIONS','wbDecisions'))
    const rows=board[tab+'s']||[]
    const missing=tab==='design'&&!board.requirements.length?'wbNoReq':tab==='task'&&!board.designs.length?'wbNoDesign':tab==='decision'&&!wbSubjects(board).length?'wbReviewFirst':null
    const candidates=tab==='requirement'&&plan?requirements(plan).filter(r=>!r.conflict&&!rows.some(v=>v.id===r.id)):[]
    return h(React.Fragment,null,
      tab==='decision' && h('small',null,t('wbDecisionHelp')),
      !locked && (missing?h('p',null,t(missing)):h('div',{className:'wb-tools'},
        button('+ '+t('wbNew')+' · '+t(wbKinds[tab]),()=>begin(tab)),
        candidates.length>0 && h('label',null,t('wbPlan'),h('select',{value:'',onChange:e=>{
          const row=candidates.find(r=>r.id===e.target.value)
          if (row) begin('requirement',{id:row.id,title:row.title,expected:row.expected})
        }},h('option',{value:''},'—'),candidates.map(r=>h('option',{key:r.id,value:r.id},`${r.id} · ${r.title}`)))))),
      !rows.length && !missing && h('small',null,t('wbNone')),
      tab==='decision'?wbOptions.decision.map(status=>{
        const group=rows.filter(r=>r.status===status)
        return group.length?h('section',{key:status},h('strong',null,option(status),' · ',group.length),group.map(card)):null
      }):tab==='task'?h('div',{className:'wb-lanes'},wbOptions.task.map(status=>{
        const lane=rows.filter(row=>row.status===status)
        return h('section',{key:status},h('strong',null,option(status),' · ',lane.length),lane.map(card))
      })):rows.map(card),
      tab==='risk' && h(React.Fragment,null,h('small',null,t('wbLink')),doc('RISKS','wbRegister'),doc('QUALITY','wbQuality')))
  }
  return h(React.Fragment,null,
    h('header',null,h('strong',null,t('wb'),' · ',base.version),h('small',null,t('wbRev'),' #',base.revision)),
    h('small',null,t(editable?'wbMode':'wbRead')),
    state.saved && h('p',{role:'status'},t('wbSaved')),
    !trialCache && editable && h(TeamPlanner,{key:JSON.stringify([root,base.version,base.revision]),base,root,t,ctx,busy:!!(draft||editor||stale)}),
    !trialCache && editable && h(TeamMonitor,{key:cacheKey,base,root,t,ctx,sessionId,load,busy:!!(draft||editor||stale)}),
    localQuality && !trialCache && h(QualityPanel,{key:'quality:'+cacheKey,version:base.version,root,load,t,editable,busy:!!(draft||editor||stale)}),
    h('small',null,t(steps.length&&!stale?'wbDraftView':'wbStatsHint')),
    h('div',{className:'wb-stats','aria-live':'polite'},panel('wbDone',`${stats.done}/${board.tasks.length}`),panel('wbBlocked',stats.blocked),panel('wbOpenRisks',stats.open),panel('wbQueue',stats.pending),panel('wbDraftCount',steps.length+(restore!==null?1:0))),
    (stats.high||wbStats(base).high) && h('p',{role:'status',className:'wb-notice'},t('wbGate')),
    plan && h('details',null,h('summary',null,t('wbGateReview')),
      gaps.wbUnclear && h('small',null,t('wbUnclear')),
      ['wbGap','wbExtra','wbChanged','wbReviewGap','wbTaskGap'].map(k=>h('p',{key:k},t(k),' · ',gaps[k].join(', ')||'—'))),
    h('nav',{'aria-label':t('wb'),className:'wb-tools'},Object.entries(wbKinds).map(([key,label])=>button(t(label)+(key==='decision'&&stats.pending?' · '+stats.pending:''),()=>update({tab:key}),{key,'aria-pressed':tab===key,disabled:!!editor&&!locked}))),
    stale && h('p',{role:'alert',className:'wb-notice'},t('wbConflict')),
    editor && !locked ? h(BoardEditor,{board,t,editor,update:fields=>update({editor:{...editor,fields}}),stage,cancel:()=>update({editor:null}),error}):contents(),
    (draft||editor) && h('div',{className:'wb-notice'},
      h('strong',null,t(stale?'wbOld':'wbPending'),' · ',t('wbOriginal'),' #',state.board.revision),
      !trialCache && h('small',null,t('wbHint')),
      editor && locked && h('pre',null,JSON.stringify(editor.fields,null,2)),
      editor && !locked && h('small',null,t('wbUnsaved')),
      h('div',{className:'wb-tools'},
        !trialCache && draft && !stale && !editor && button(t('wbSubmit'),()=>{setHandoff(!handoff);setCopied('')},{className:'wb-action','aria-expanded':handoff}),
        !editor && !stale && draft && button(t('wbUndo'),()=>update({steps:steps.slice(0,-1),restore:null})),
        button(t(confirm?'wbConfirm':'wbDrop'),()=>confirm?update(blank()):setConfirm(true))),
      !trialCache && stale && draft && h('pre',null,json),
      !trialCache && handoff && !stale && h(React.Fragment,null,
        h('small',null,t('wbHandoff'),' ',t('wbPath')),
        h('textarea',{readOnly:true,rows:4,value:json,'aria-label':t('wbPending'),onFocus:e=>e.currentTarget.select()}),
        button(t('wbCopy'),async()=>{try{await navigator.clipboard.writeText(json);setCopied(t('wbCopied'))}catch{setCopied(t('wbManual'))}}),
        h('small',{role:'status'},copied))))
}

const wbStyles=`
.pm-board{margin:16px 0;padding:16px;border:1px solid var(--dsw-alias-border-l2);border-radius:14px}
.pm-board header,.wb-tools{display:flex;flex-wrap:wrap;align-items:center;gap:7px}
.wb-tools{margin:10px 0}
.pm-board button{font-size:13px;padding:6px 10px}
.pm-board button:disabled{opacity:.6;cursor:default}
.pm-board [aria-pressed=true],.pm-board .wb-action{color:var(--dsw-alias-brand-primary);border-color:currentColor;font-weight:600}
.wb-stats{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(110px,100%),1fr));gap:10px;margin-block:14px;background:var(--dsw-alias-bg-layer-1);padding:12px;border-radius:10px}
.wb-stats strong{font-size:19px;font-variant-numeric:tabular-nums}
.wb-lanes,.wb-form{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(145px,100%),1fr));gap:10px;margin:14px 0}
.wb-lanes section{min-width:0;background:var(--dsw-alias-bg-layer-1);padding:10px;border-radius:10px}
.wb-form{grid-template-columns:repeat(auto-fit,minmax(min(210px,100%),1fr))}
.wb-wide{grid-column:1/-1}
.pm-board label{display:grid;gap:5px;min-width:0;font-size:13px}
.pm-board .tp-choice{display:flex;align-items:center;padding-block:8px;overflow-wrap:anywhere}
.pm-board .tp-choice input{width:auto;flex:none}
.pm-board :is(input,select,textarea){width:100%;min-width:0;box-sizing:border-box;font:inherit;color:inherit;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);padding:8px;border-radius:8px;resize:vertical}
.pm-board :is(input,select,textarea,button):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.pm-board pre{max-height:360px;overflow:auto;font:13px/1.6 monospace}
.pm-board .wb-card{margin:10px 0;border-top:1px solid var(--dsw-alias-border-l2)}
.wb-card summary small{display:inline;font-weight:400;margin-inline-end:8px}
.wb-entry{white-space:pre-wrap;margin:8px 0}
.wb-notice{padding-inline-start:12px;border-inline-start:3px solid var(--dsw-alias-brand-primary);margin-top:16px}
`

// Client-only planning. Nothing in this component sends a prompt or starts an agent.
Object.assign(boardLabels,{
  tpCatalog:['当前子代理模型数','Current subagent models'],tpReload:['刷新模型目录','Refresh models'],
  tpNoRoutes:['当前没有可选的授权模型，请核对宿主设置。','No authorized models available. Check host settings.'],
  tpFailed:['无法核实模型目录，预览已暂停。请重试。','Cannot verify models. Preview paused. Please retry.'],
  tpPartial:['部分目录不可用，仅显示已核实的选项。','Partial catalog. Showing verified entries only.'],
  tpExpired:['选择已失效，请重新选择模型或推理强度。','Selection expired. Choose a model or effort again.'],
  tpLight:['轻量','Light'],tpStandard:['通用','Standard'],tpAdvanced:['专业','Advanced'],tpReasoning:['深度推理','Deep reasoning'],
  tpTier:['建议能力档','Suggested tier'],tpPending:['待会话核实选型','Route pending session check'],
  tpMatch:['将此选择用于本表同档未指定任务','Apply to unspecified tasks in this tier'],
  tpTitle:['团队编排','Team planner'],tpReady:['可分派','Ready'],tpOff:['未启动','Not started'],
  tpBusy:['请先完成或取消编辑，保存后刷新或丢弃草稿。只允许编排正式待办。','Resolve edits and drafts first. Only saved tasks can be assigned.'],
  tpEmpty:['暂无可分派任务。在任务看板创建待办，经会话审核保存后刷新。','No ready tasks. Add a to-do, save through session review, then refresh.'],
  tpWait:['前置未完成','Waiting for prerequisite'],tpDemo:['试用隔离样例','Try isolated sample'],tpExit:['退出练习','Exit practice'],
  tpPractice:['练习模式 · 虚拟任务，不可交接，不写入项目。','Practice · fictional tasks, no handoff or project changes.'],
  tpIntro:['选择 1–6 项已保存待办。编排仅留在本页；切换版本、刷新或开始编辑工作记录会清除编排。','Choose 1–6 saved to-dos. Planning resets on version switch, refresh or board edits.'],
  tpLimits:['并发上限','Max concurrent'],tpRetry:['最多重试次数','Retry limit'],tpRole:['角色','Role'],tpAgent:['执行者','Agent'],tpReviewer:['独立审核者','Reviewer'],
  tpPath:['申请写入路径（空白为只读）','Requested path (blank = read only)'],tpRead:['只读','Read only'],tpComplex:['复杂度','Complexity'],tpRisk:['风险','Risk'],tpModel:['请求模型','Requested model'],tpEffort:['推理强度','Reasoning effort'],
  tpAuto:['均衡建议','Balanced'],tpDefault:['模型默认','Model default'],tpExplicit:['用户指定','User request'],tpHigh:['高风险 · 先暂停核验','High risk · hold for review'],
  tpGuide:['成员名用小写英文字母开头，可含数字和连字符。复杂度 L1 简单至 L5 关键；R3/R4 优先复核。','Names start with a lowercase letter; digits and hyphens allowed. L1 simple to L5 critical; review R3/R4 first.'],
  tpPreview:['预览编排单','Preview plan'],tpCopy:['复制编排单','Copy plan'],tpCopied:['已复制 · 尚未启动','Copied · not started'],tpChoose:['至少选择一项待办。','Select at least one task.'],
  tpHint:['仅建议，不代表模型已可用。会话须核对身份、成本、权限与运行容量；跨提供商或新增费用须先确认。','Suggestions only. Verify identity, cost, permission and capacity. Provider changes or added fees require approval.'],
  tpReview:['编排单含项目路径，仅交当前产品会话做 team-review。只按请求号去重，收件不启动。','Includes project path. Send only to this session for team-review. Deduplication by request ID only; receipt does not start work.'],
  tpRoleErr:['请填写角色。','Provide a role.'],tpAgentErr:['执行者名无效或重复，不可用 lead。','Invalid or duplicate agent; lead is reserved.'],tpReviewerErr:['审核者名无效或与执行者冲突。','Invalid reviewer or conflicts with an agent.'],tpPathErr:['请用互不重叠的项目相对路径。','Use disjoint, project-relative paths.'],tpLimitErr:['最多 6 项；并发 1–3，重试 0–1。','Up to 6 tasks; concurrency 1–3, retries 0–1.'],tpUuid:['当前环境不支持生成请求号，请使用安全上下文。','Request IDs require a secure context.'],
  tpSampleA:['核对需求','Check requirements'],tpSampleB:['复核变更','Check changes']
})
const tpTiers={light:'tpLight',standard:'tpStandard',advanced:'tpAdvanced',reasoning:'tpReasoning'}
const tpErrors={ROLE:'tpRoleErr',AGENT:'tpAgentErr',REVIEWER:'tpReviewerErr',SCOPE:'tpPathErr',OVERLAP:'tpPathErr',LIMIT:'tpLimitErr',UUID:'tpUuid'}
function tpRow(task,n){return {task,role:'',agent:'worker-'+n,reviewer:'qa',scope:'',complexity:'L2',risk:'R2',model:'auto',effort:'auto'}}
function tpReady(board,task){return task.status==='todo' && (!task.depends||board.tasks.some(r=>r.id===task.depends&&r.status==='done'))}
function TeamPlanner({base,root,t,busy,ctx}){
  const h=React.createElement
  const [practice,setPractice]=React.useState(false)
  const [open,setOpen]=React.useState(false)
  const count=base.tasks.filter(task=>tpReady(base,task)).length
  const sample={version:'0.0.0',revision:1,tasks:['A','B'].map(id=>({id:'SAMPLE-'+id,status:'todo',title:t('tpSample'+id),criteria:'Sample'}))}
  return h('details',{className:'tp-box',onToggle:e=>setOpen(e.currentTarget.open)},
    h('summary',null,t('tpTitle'),' · ',t('tpReady'),' ',count,' · ',t('tpOff')),
    busy?h('p',{role:'status'},t('tpBusy')):
      h(TeamForm,{key:String(practice),board:practice?sample:base,root:practice?'trial':root,t,practice,setPractice,ctx,open}))
}
function TeamForm({board,root,t,practice,setPractice,ctx,open}){
  const h=React.createElement
  const [rows,setRows]=React.useState(()=>practice?board.tasks.map((task,i)=>({...tpRow(task.id,i+1),role:task.title,complexity:i?'L4':'L2'})):[])
  const [parallel,setParallel]=React.useState(2),[retries,setRetries]=React.useState(0)
  const [preview,setPreview]=React.useState(null),[error,setError]=React.useState('')
  const [catalog,setCatalog]=React.useState(null),sequence=React.useRef(0),edits=React.useRef(0)
  const routes=catalog?.routes||[],models=new Map(routes.map(r=>[r.key,r]))
  const valid=row=>row.model==='auto'||(models.has(row.model)&&(row.effort==='auto'||models.get(row.model).efforts.includes(row.effort)))
  const usable=routes.length>0&&rows.every(valid)
  async function refresh(){
    const token=++sequence.current
    setPreview(null);setCatalog(null);setError('')
    try{
      const scope=modelScopes.get(ctx)
      if(!scope)throw Error('NAMESPACE')
      const current=await dispatchModel.discover(scope.remote)
      if(modelScopes.get(ctx)!==scope)throw Error('NAMESPACE')
      if(token!==sequence.current)return
      setCatalog(current)
      return current
    }catch(e){
      const code=['NAMESPACE','SETTINGS','POLICY_RPC','POLICY_NS','MODEL_RPC','CATALOG','TIMEOUT'].includes(e?.message)?e.message:'SCHEMA'
      if(token===sequence.current)setCatalog({failed:code,routes:[]})
    }
  }
  React.useEffect(()=>{
    if(open)refresh()
    else {setCatalog(null);setPreview(null)}
    return ()=>{sequence.current++}
  },[open,ctx])
  const modelLabel=key=>key==='auto'?t('tpAuto'):models.has(key)?models.get(key).name+' · '+key:key
  const describe=r=>t('tpTier')+' · '+t(tpTiers[r.tier])+' → '+(r.model==='auto'?t('tpPending'):modelLabel(r.model)+' / '+(r.effort==='auto'?t('tpDefault'):r.effort))
  const todos=board.tasks.filter(r=>r.status==='todo'),ready=todos.some(r=>tpReady(board,r))
  const opt=(v,label=v)=>h('option',{key:v,value:v},label)
  const select=(key,value,values,update,label=v=>v)=>h('label',{key},t(key),h('select',{value,onChange:e=>{reset();update(e.target.value)}},values.map(v=>opt(v,label(v)))))
  function reset(){edits.current++;setPreview(null);setError('')}
  function edit(row,patch){reset();setRows(rows.map(r=>r===row?{...row,...patch}:r))}
  function assignment(task,i){
    const row=rows.find(r=>r.task===task.id),enabled=tpReady(board,task)
    const field=(key,label,maxLength)=>h('label',{key},t(label),h('input',{value:row[key],maxLength,onChange:e=>edit(row,{[key]:e.target.value})}))
    const route=row&&dispatchModel.recommend(row)
    const options=['auto',...models.keys()],efforts=['auto',...(models.get(row?.model)?.efforts||[])]
    if(row&&!options.includes(row.model))options.push(row.model)
    if(row&&!efforts.includes(row.effort))efforts.push(row.effort)
    const matches=r=>r.model==='auto'&&dispatchModel.recommend(r).tier===route.tier
    return h('div',{key:task.id,className:'wb-card'},
      h('label',{className:'tp-choice'},h('input',{type:'checkbox',checked:!!row,disabled:!enabled||(!row&&rows.length>=6),onChange:()=>{
        reset();setRows(row?rows.filter(r=>r!==row):[...rows,tpRow(task.id,i+1)])
      }}),task.id+' · '+task.title+(!enabled?' · '+t('tpWait')+' '+task.depends:'')),
      row && h(React.Fragment,null,h('small',null,task.criteria),h('div',{className:'wb-form'},
        field('role','tpRole',40),field('agent','tpAgent',32),field('reviewer','tpReviewer',32),field('scope','tpPath',512),
        select('tpComplex',row.complexity,['L1','L2','L3','L4','L5'],complexity=>edit(row,{complexity})),
        select('tpRisk',row.risk,['R1','R2','R3','R4'],risk=>edit(row,{risk})),
        select('tpModel',row.model,options,model=>edit(row,{model,effort:'auto'}),modelLabel),
        select('tpEffort',row.effort,efforts,effort=>edit(row,{effort}),v=>v==='auto'?t(row.model==='auto'?'tpAuto':'tpDefault'):v)),
        h('small',null,describe(route)),
        catalog&&!catalog.failed&&!valid(row)&&h('p',{role:'alert'},task.id,' · ',t('tpExpired')),
        row.model!=='auto'&&valid(row)&&rows.some(matches)&&h('button',{type:'button',onClick:()=>{
          reset();setRows(rows.map(r=>matches(r)?{...r,model:row.model,effort:row.effort}:r))
        }},t('tpMatch'))))
  }
  async function generate(){
    if(preview||!usable)return
    const revision=edits.current
    const latest=await refresh()
    if(!latest?.routes.length||revision!==edits.current)return
    try{
      if(!practice&&!globalThis.crypto?.randomUUID)throw Error('UUID')
      const requestId=practice?'00000000-0000-4000-8000-000000000000':globalThis.crypto.randomUUID()
      const packet={kind:'team.plan.v2',root,version:board.version,base:board.revision,requestId,parallel,retries,assignments:rows}
      const plan=dispatchModel.validateDispatch(packet,root,board,latest.routes)
      const json=JSON.stringify(packet)
      if(new TextEncoder().encode(json).length>40958)throw Error('TOO_LARGE')
      setPreview({plan,json:practice?null:json,id:packet.requestId});setError('')
    }catch(e){setError(t(tpErrors[e.message]||'wbInvalid')+' · '+e.message)}
  }
  return h('div',null,
    h('div',{className:'wb-tools'},h('small',{role:'status'},!catalog?t('loading'):catalog.failed?t('tpFailed')+' · '+catalog.failed:
      [t('tpCatalog')+': '+routes.length,catalog.partial&&t('tpPartial'),!routes.length&&t('tpNoRoutes')].filter(Boolean).join(' · ')),
      h('button',{type:'button',onClick:()=>refresh()},t('tpReload'))),
    h('button',{type:'button',disabled:!practice&&!!rows.length,onClick:()=>setPractice(!practice)},t(practice?'tpExit':'tpDemo')),
    h('p',{className:'wb-notice'},t(practice?'tpPractice':ready?'tpIntro':'tpEmpty')),
    ready && h(React.Fragment,null,h('small',null,t('tpGuide')),
      h('div',{className:'wb-form'},select('tpLimits',parallel,[1,2,3],v=>setParallel(+v)),select('tpRetry',retries,[0,1],v=>setRetries(+v)))),
    todos.map(assignment),ready && h(React.Fragment,null,
      h('small',null,t('tpHint')),h('div',{className:'wb-tools'},h('button',{type:'button',className:'wb-action',disabled:!usable||!rows.length||!!preview,onClick:generate},t('tpPreview')),!rows.length&&t('tpChoose')),
      error&&h('p',{role:'alert'},error),
      preview && h('div',{className:'wb-notice'},h('strong',null,board.version,' #',board.revision,' · ',t('tpOff')),
        h('small',null,t('tpLimits'),' ',parallel,' · ',t('tpRetry'),' ',retries),
        preview.plan.assignments.map(r=>h('p',{key:r.task,className:'wb-entry'},r.task,' · ',r.role,' · ',r.agent,' → ',r.reviewer,' · ',r.scope||t('tpRead'),' · ',describe(r.recommended))),
        preview.plan.warnings.includes('HIGH_RISK') && h('strong',null,t('tpHigh')),
        !practice && h(TeamCopy,{key:preview.id,json:preview.json,t}),
        practice && h('small',{role:'status'},t('tpPractice')))))
}
function TeamCopy({json,t}){
  const h=React.createElement,[notice,setNotice]=React.useState('')
  return h('div',null,h('small',null,t('tpReview')),
    h('textarea',{readOnly:true,value:json,rows:4,'aria-label':t('tpPreview'),onFocus:e=>e.currentTarget.select()}),
    h('button',{type:'button',onClick:async()=>{try{await navigator.clipboard.writeText(json);setNotice(t('tpCopied'))}catch{setNotice(t('wbManual'))}}},t('tpCopy')),
    h('small',{role:'status'},notice))
}

// Read only projections of this session and one explicitly selected direct child.
Object.assign(boardLabels,{
  tmLate:['迟到回执 · 仅归档，不计入进度','Late reports · archived, excluded from progress'],
  tmTitle:['团队监控','Team monitor'],tmRefresh:['刷新监控','Refresh monitor'],tmSnapshot:['按需快照 · 回合结束不代表任务完成或写入停稳。','On-demand snapshot · a closed turn does not prove completion or quiescence.'],
  tmNone:['本版暂无在办记录。下方会话不自动计入产品进度。','No current runs. Session children are not counted as product progress.'],
  tmPrivacy:['点击核对将按需读取所选子会话最近最多 6 页事件，仅比对请求头，不展示或保存消息正文。','Check up to six recent event pages of the selected child. Only request metadata is compared. Message text is not displayed or saved.'],
  tmDenied:['父子关系未核实，已禁止关联。','Parent-child link not verified. Binding disabled.'],
  tmUnproven:['没有核实到自身请求头，不推断实际模型。','Own request header not verified. Actual model unknown.'],
  tmLogFail:['无法核对运行记录，暂停交接。','Cannot read run history. Handoff disabled.'],tmHostFail:['无法核对宿主投影，请刷新。','Cannot verify host projection. Refresh to retry.'],
  tmChild:['当前会话 · 直属子代理','Session · direct children'],tmRead:['核对所选会话','Check selected session'],tmMissing:['没有可核对的本地子会话','No local children to inspect'],
  tmOpen:['回合进行中','Turn open'],tmEnded:['回合正常结束','Turn ended normally'],tmOther:['回合非正常结束','Turn ended abnormally'],tmUnknown:['未知','Unknown'],
  tmActual:['最近请求','Last request'],tmNext:['下一步选择','Next selection'],tmId:['子会话 ID','Child session ID'],tmCut:['宿主序号','Host sequence'],tmUnbound:['仅会话证据，未关联本版任务。','Session evidence only. No verified task binding.'],
  tmConflict:['请求模型或强度不符，请暂停并核实。','Route or effort mismatch. Pause and reconcile.'],tmCheck:['模型或强度未指定或证据不足，需另核。','Unspecified or missing model evidence. Verify separately.'],tmMatch:['最近请求与指定型号、强度相符','Last request matches explicit route and effort'],
  tmBound:['任务运行号及子会话 ID 对应','Run and child ID match'],tmCandidate:['运行号候选 · 需会话核对登记，不代表已绑定','Run marker candidate · confirm in session before binding'],
  tmRound:['轮次','Attempt'],tmRequest:['请求','Request'],tmWorker:['执行引用','Worker reference'],tmAudit:['审核','Review'],tmHold:['占用待核','Reserved · reconcile'],tmRunning:['已登记运行','Recorded running'],tmBlocked:['阻塞','Blocked'],tmStopped:['登记停稳','Recorded stopped'],tmReturned:['退回','Returned'],tmSubmitted:['待审','Submitted'],tmReviewed:['审核通过','Reviewed'],
  tmIntervene:['干预申请','Intervention request'],tmSupplement:['补充输入','Supply input'],tmPause:['请求暂停','Request pause'],tmReassign:['申请重派','Request reassignment'],tmNote:['说明（不含凭据）','Note (no credentials)'],tmBuild:['预览干预申请','Preview request'],tmManual:['仅复制到当前产品会话做 team-intervene 只读核对。未发送、未执行；重派前须确认停稳。','Copy only to this product session for team-intervene review. Not sent or executed. Verify quiescence before reassignment.'],tmBad:['请填写单行说明，至多 500 字符。','Enter a single line of up to 500 characters.'],tmStale:['任务或日志已变化，请刷新监控和工作区。','Task or ledger changed. Refresh monitor and workspace.'],tmRetired:['已释放','Released'],tmTasks:['本版运行记录','Version runs'],tmBlockedCount:['阻塞数','Blocked'],tmNoReviewer:['缺审核人，按阻塞处理','Missing reviewer · blocked']
})
const tmStates={reserved:'tmHold',running:'tmRunning',blocked:'tmBlocked',stopped:'tmStopped',returned:'tmReturned',submitted:'tmSubmitted',reviewed:'tmReviewed'}
const tmRef=v=>typeof v==='string'&&/^[a-zA-Z0-9][a-zA-Z0-9._:-]{0,127}$/.test(v)
function tmSnapshot(result){
  const value=result?.value
  if(result?.ok!==true||value?.kind!=='sequenced'||!Number.isSafeInteger(value.asOfSeq)||value.asOfSeq<0||!value.values)throw Error('PROJECTION')
  return value
}
function tmChildren(snapshot,parent){
  const list=snapshot.values.subagentCatalog,seen=new Set()
  if(!Array.isArray(list))throw Error('CATALOG')
  return list.filter(r=>{
    if(!tmRef(r?.id)||r.id===parent||seen.has(r.id))throw Error('IDENTITY')
    seen.add(r.id)
    return ['one-shot','continuable'].includes(r.mode)
  }).reverse()
}
function tmRoute(value){
  const valid=v=>typeof v==='string'&&v.trim()===v&&!!v&&!/[\p{Cc}\p{Cf}]/u.test(v)
  if(!valid(value?.provider)||!valid(value.model)||value.reasoningEffort!=null&&!valid(value.reasoningEffort))return null
  const e=value.reasoningEffort
  return {key:encodeURIComponent(value.provider)+'/'+encodeURIComponent(value.model),effort:e==='auto'||e?.startsWith('~')?'~'+e:e??null}
}
function tmVerified(reply,snapshot){
  return reply?.ok===true&&reply.value?.cursor===snapshot.asOfSeq&&Array.isArray(reply.value.records)&&reply.value.records.length>0
}
// Headers are emitted on series/route changes, not once per message.
async function tmHistory(api,address,snapshot,signal){
  let beforeSeq
  for(let n=0;n<6;n++){
    signal.throwIfAborted()
    const reply=await api.events({address,throughSeq:snapshot.asOfSeq,maxMessages:6,...(n?{beforeSeq}:{})},signal)
    if(!tmVerified(reply,snapshot))return null
    const {records,hasMore}=reply.value
    const start=records[0]?.event?.seq,end=beforeSeq??snapshot.asOfSeq+1
    if(!Number.isSafeInteger(start)||start<0||start+records.length!==end||records.some((r,i)=>r?.type!=='event'||r.event?.seq!==start+i))return null
    if(!hasMore||start<=snapshot.values.subagent?.seq||n===5||records.some(r=>r.event.type==='request/header'))return reply
    beforeSeq=start
  }
}
function tmHeader(reply,snapshot){
  const {subagent:who,modelSelection}=snapshot.values
  const page=reply?.value
  if(reply?.ok!==true||page?.cursor!==snapshot.asOfSeq||!Array.isArray(page.records))return null
  const latest=page.records.findLast(r=>r?.type==='event'&&r.event?.type==='request/header')?.event
  if(!Number.isSafeInteger(latest?.seq)||latest.seq<=who.seq||latest.seq>page.cursor)return null
  const header=latest.data?.header,config=header?.config
  const route=tmRoute(header?.adapterDefaults?.reasoningEffort===true?{...config,reasoningEffort:undefined}:config)
  const last=tmRoute(modelSelection?.lastUsed)
  return last&&route?.key===last.key&&route.effort===last.effort?{...last,seq:latest.seq}:null
}
function tmEvidence(child,snapshot,log,reply){
  const {subagent:who,modelSelection,subagentTiming:timing}=snapshot.values
  if(who?.mode!==child.mode||who.label!==child.label||!Number.isSafeInteger(who.seq)||who.seq<0||who.seq>snapshot.asOfSeq)throw Error('IDENTITY')
  // Inherited headers in a fork are not evidence for its own tasks.
  const last=tmHeader(reply,snapshot),next=tmRoute(modelSelection?.next)
  const turn=timing?.active?'tmOpen':timing?.lastTurnCompleted===true?'tmEnded':timing?.lastTurnCompleted===false?'tmOther':'tmUnknown'
  const run=typeof child.label==='string'&&child.label.match(/(?:^| )PM:([a-f0-9]{32})$/)?.[1]
  const rows=log?.items.filter(r=>r.run===run)||[]
  const row=rows.length===1?rows[0]:null
  const verified=tmVerified(reply,snapshot)
  const bound=verified&&!!row&&row.worker===child.id
  const candidate=verified&&!!row&&!row.worker&&row.state==='reserved'
  let comparison='tmCheck'
  if((bound||candidate)&&last&&row.requestedModel!=='auto'){
    if(row.requestedModel!==last.key||row.requestedEffort!=='auto'&&last.effort&&row.requestedEffort!==last.effort)comparison='tmConflict'
    else if(row.requestedEffort!=='auto'&&last.effort)comparison='tmMatch'
  }
  return {child,seq:snapshot.asOfSeq,turn,last,next,verified,bound,candidate,row:bound||candidate?row:null,comparison}
}
function tmRequest({root,base,parent,log,proof,action,note}){
  const row=proof.row
  if(!proof.bound||!row||!log.items.includes(row)||proof.child.id!==row.worker||proof.child.mode!=='continuable'||row.base!==base.revision||!['running','blocked','returned'].includes(row.state)||!tmRef(parent)||!tmRef(row.worker)||parent===row.worker)throw Error('tmStale')
  if(!['supplement','pause','reassign'].includes(action)||typeof note!=='string'||!note.trim()||note.length>500||/[\p{Cc}\p{Cf}\p{Cs}\p{Zl}\p{Zp}]/u.test(note))throw Error('tmBad')
  return {kind:'team.intervene.v1',root,version:base.version,revision:log.revision,request:row.request,task:row.task,run:row.run,attempt:row.attempt,actor:row.worker,parent,action,note}
}
function TeamMonitor({t,ctx,sessionId,load,root,base,busy}){
  const h=React.createElement,[open,setOpen]=React.useState(false)
  return h('details',{onToggle:e=>setOpen(e.currentTarget.open)},h('summary',null,t('tmTitle'),' · ',base.version),open&&h(TeamSnapshot,{t,ctx,sessionId,load,root,base,busy}))
}
function TeamSnapshot({t,ctx,sessionId,load,root,base,busy}){
  const h=React.createElement,[data,setData]=React.useState(null),[tick,rerun]=React.useState(0),[selected,select]=React.useState(''),[check,setCheck]=React.useState('')
  React.useEffect(()=>{
    const ctrl=new AbortController(),signal=ctrl.signal,scope=sessionScopes.get(ctx)
    let live=true
    const timeout=setTimeout(()=>{ctrl.abort();if(live)setData({error:true})},15000)
    async function projection(id){
      const result=await scope.remote.session.projections({sessionId:id},signal)
      if(scope!==sessionScopes.get(ctx))throw Error('NAMESPACE')
      return tmSnapshot(result)
    }
    async function read(){
      const [log,children]=await Promise.all([readTeamLog(load,base.version,root,signal).catch(()=>null),projection(sessionId).then(s=>tmChildren(s,sessionId)).catch(()=>null)])
      const child=children?.find(c=>c.id===check)
      let proof=null
      if(child)try{
        const snapshot=await projection(child.id)
        const address={kind:'subagent',parentSessionId:sessionId,childSessionId:child.id,mode:child.mode}
        const reply=await tmHistory(scope.remote.session,address,snapshot,signal).catch(()=>null)
        if(scope===sessionScopes.get(ctx))proof=tmEvidence(child,snapshot,log,reply)
      }catch{ /* keep other members and the log visible */ }
      return {log,children,proof,missing:!!check&&!proof,at:new Date().toLocaleTimeString()}
    }
    read().catch(()=>({error:true})).then(result=>{clearTimeout(timeout);if(live&&!signal.aborted)setData(result)})
    return ()=>{live=false;clearTimeout(timeout);ctrl.abort()}
  },[tick,check,ctx,sessionId,load,base.version,root])
  function refresh(id=''){setData(null);setCheck(id);rerun(i=>i+1)}
  const {log,children,proof}=data||{},chosen=children?.find(r=>r.id===selected)?.id||children?.[0]?.id||''
  const show=r=>r?r.key+' · '+(r.effort||t('tmUnknown')):t('tmUnknown')
  const blocked=r=>r.state==='blocked'||(r.state==='submitted'&&!r.reviewer)
  return h('div',null,
    h('div',{className:'wb-tools'},h('button',{type:'button',disabled:!data,onClick:()=>refresh()},t('tmRefresh')),h('small',{role:'status'},data?data.at||t('tmHostFail'):t('loading'))),
    h('small',null,t('tmSnapshot')),
    data&&!data.error&&h(React.Fragment,null,
      !log?h('p',{role:'alert'},t('tmLogFail')):h('div',null,
        h('strong',null,t('tmTasks'),' #',log.revision,' · ',t('tmBlockedCount'),' ',log.items.filter(blocked).length,' · ',t('tmRetired'),' ',log.retired.length),
        !log.items.length&&h('p',null,t('tmNone')),
        log.late?.length>0&&h('details',null,h('summary',null,t('tmLate'),' · ',log.late.length),log.late.map((r,i)=>h('p',{key:i,className:'wb-entry'},r.task,' · ',r.actor,' · ',t('tmRound'),' ',r.attempt,' · ',r.run,' · ',r.evidence))),
        log.items.map(r=>h('details',{key:r.run,className:'wb-card'},h('summary',null,r.task,' · ',r.agent,' · ',t(blocked(r)?'tmBlocked':tmStates[r.state]),' · ',t('tmRound'),' ',r.attempt),
          h('p',null,'#',r.base,' · ',r.request,' · ',r.run),h('p',null,t('tmWorker'),' ',r.worker||t('tmUnknown'),' · ',t('tmAudit'),' ',r.audit||r.reviewer||t('tmNoReviewer')),
          h('p',null,t('tmRequest'),' ',r.requestedModel,' / ',r.requestedEffort),h('p',{className:'wb-entry'},r.evidence),
          children?.some(c=>c.id===r.worker)&&h('button',{type:'button',onClick:()=>{select(r.worker);refresh(r.worker)}},t('tmRead'))))),
      h('small',null,t('tmPrivacy')),
      data.missing&&h('p',{role:'alert'},t('tmHostFail')),
      !children?h('p',{role:'alert'},t('tmHostFail')):!chosen?h('p',null,t('tmMissing')):h('div',null,
        h('label',null,t('tmChild'),' · ',children.length,h('select',{value:chosen,onChange:e=>{select(e.target.value);setData({...data,proof:null})}},children.map(c=>h('option',{key:c.id,value:c.id},(c.name||c.mode)+' · '+c.id)))),
        h('button',{type:'button',onClick:()=>{select(chosen);refresh(chosen)}},t('tmRead'))),
      proof&&h('div',{className:'wb-notice',role:'status'},
        h('strong',null,proof.child.name||proof.child.mode,' · ',t(proof.turn)),h('p',null,t('tmId'),' ',proof.child.id,' · ',t('tmCut'),' ',proof.seq),
        h('p',null,t('tmActual'),' · ',proof.last?show(proof.last)+' · #'+proof.last.seq:t('tmUnproven')),h('p',null,t('tmNext'),' · ',show(proof.next)),
        h('p',null,t(!proof.verified?'tmDenied':proof.bound?'tmBound':proof.candidate?'tmCandidate':'tmUnbound'),proof.row?' · '+proof.row.task+' · '+t(proof.comparison):''),
        proof.bound&&proof.child.mode==='continuable'&&['running','blocked','returned'].includes(proof.row.state)&&(busy||base.revision!==proof.row.base?h('p',null,t('tmStale')):h(TeamIntervene,{root,base,parent:sessionId,log,proof,t})))))
}
function TeamIntervene({t,...props}){
  const h=React.createElement,[note,setNote]=React.useState(''),[action,choose]=React.useState('supplement'),[json,set]=React.useState(''),[bad,error]=React.useState('')
  function reset(){set('');error('')}
  function generate(){try{set(JSON.stringify(tmRequest({...props,action,note})))}catch(e){error(t(e.message==='tmBad'?'tmBad':'tmStale'))}}
  return h('div',null,h('label',null,t('tmIntervene'),h('select',{value:action,onChange:e=>{reset();choose(e.target.value)}},[['supplement','tmSupplement'],['pause','tmPause'],['reassign','tmReassign']].map(([v,k])=>h('option',{key:v,value:v},t(k))))),
    h('label',null,t('tmNote'),h('input',{value:note,maxLength:500,onChange:e=>{reset();setNote(e.target.value)}})),h('button',{type:'button',onClick:generate},t('tmBuild')),
    bad&&h('p',{role:'alert'},bad),json&&h('label',null,t('tmManual'),h('textarea',{readOnly:true,rows:5,value:json,onFocus:e=>e.currentTarget.select()})))
}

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

// Conservative subset of the iteration format. No silent row skipping.
function planIds(plan){
  const check=(ok,code)=>{if(!ok)throw Error(code)}
  const lines=plan.split(/\r?\n/).map(line=>line.trim())
  const cells=line=>line.replace(/^\|/,'').replace(/\|$/,'').split('|').map(c=>c.trim())
  const ids=new Set(),results=new Set()
  let tables=0,section=null
  for(let i=0;i<lines.length;i++){
    const line=lines[i]
    if(!line){section=null;continue}
    // Permit plain text diagrams only. Never hide a possible table in a fence.
    if(!section&&line==='```text'){
      while(++i<lines.length&&lines[i]!=='```')check(!lines[i].includes('|')&&!/^(?:```|~~~)/.test(lines[i]),'PLAN_FORMAT')
      check(i<lines.length,'PLAN_FORMAT');continue
    }
    const row=cells(line),header=row.join('|')
    if(header==='编号|前置与操作|预期'||header==='编号|实际与证据|结论'){
      check(!section,'PLAN_FORMAT')
      section=header.includes('预期')?ids:results
      if(section===ids)tables++
      const separator=cells(lines[++i]??'')
      check(separator?.length===3&&separator.every(c=>/^:?-{3,}:?$/.test(c)),'PLAN_FORMAT')
      continue
    }
    if(!section){
      check(!/^(```|~~~)/.test(line),'PLAN_FORMAT')
      const ref=line.match(/^([A-Z][A-Z0-9_-]*-\d+)(?:\s|$)/i)
      if(ref)check(ids.has(ref[1])&&/^\S+\s+[^`|:：]+[:：]/.test(line),'PLAN_FORMAT')
      if(line.includes('|')){
        // Only single-backtick test commands in prose; do not relax table cells.
        check(!/``|\\`/.test(line),'PLAN_FORMAT')
        const prose=line.replace(/`node --test [^`]+`/g,'')
        check(!/[`|]/.test(prose),'PLAN_FORMAT')
      }
      continue
    }
    const id=row[0].match(/^([A-Z][A-Z0-9_-]*-\d+)(?:\s+.+)?$/)?.[1]
    check(id&&row.length===3&&row.every(Boolean)&&!section.has(id),'PLAN_FORMAT')
    // A separator cannot complete a code span or be an escaped literal pipe.
    check(row.every(cell=>!/(?:``|\\`|\\$)/.test(cell)&&cell.split('`').length%2===1),'PLAN_FORMAT')
    section.add(id)
  }
  check(tables===1&&ids.size>0&&ids.size<=500&&[...results].every(id=>ids.has(id)),'PLAN_FORMAT')
  return [...ids].sort()
}

// Only the latest complete archived suite, not the most recent process attempt.
function qualityLatest(data){
  const tests=data.events.filter(e=>e.kind==='test')
  if(!tests.length)return null
  const last=tests.at(-1),id=last.run.split(':')[0]
  const rows=tests.filter(e=>e.run.startsWith(id+':'))
  const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s
  const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
  const {startedAt,endedAt,exitCode,baseline,evidence}=last
  const cases=new Set(data.requirements.flatMap(r=>r.cases))
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)||
    !iso(startedAt)||!iso(endedAt)||Date.parse(startedAt)>Date.parse(endedAt)||!hash(baseline)||!hash(evidence)||
    rows.length!==cases.size||!rows.every((e,i)=>e.run===id+':'+e.case&&cases.delete(e.case)&&
      e.seq===last.seq-rows.length+1+i&&e.actor===last.actor&&e.baseline===baseline&&e.evidence===evidence&&
      e.startedAt===startedAt&&e.endedAt===endedAt&&e.exitCode===exitCode&&['pass','fail','skip'].includes(e.result)))throw Error('HISTORY')
  const count=result=>rows.filter(e=>e.result===result).length
  const failed=count('fail')
  if(exitCode!==undefined&&exitCode!==(failed?1:0))throw Error('HISTORY')
  return {id,startedAt,endedAt,exitCode:exitCode??null,baseline,evidence,stale:baseline!==data.baseline,
    total:rows.length,passed:count('pass'),failed,skipped:count('skip')}
}
// Validate each revision before advancing the replay cursor, including old suites.
function qualityRevision(data,prior,after,at){
  const time=Date.parse(at)
  if(!Number.isFinite(time)||new Date(time).toISOString()!==at||time>Date.now()||
    (after&&time<Date.parse(after)))throw Error('TIME')
  const added=data.events.slice(prior?.events.length||0)
  if(!prior){if(added.length)throw Error('HISTORY');return}
  if(!added.length)throw Error('HISTORY')
  if(added.some(e=>e.kind==='test')){
    const suite=qualityLatest({...data,events:added})
    if(suite.total!==added.length||suite.stale||Date.parse(suite.startedAt)<=Date.parse(after)||
      Date.parse(suite.endedAt)>time)throw Error('HISTORY')
  }else if(added.length!==1)throw Error('HISTORY')
}
if(typeof module!=='undefined')module.exports={planIds,qualityLatest,qualityRevision}

/**
 * Summarize delivery review quality without trusting caller input.
 * @param {unknown} samples
 * @returns {{groups:Array, conflicts:number}}
 */
function qualityStats(samples) {
  const rows = Array.isArray(samples) ? samples : [];
  const deliveries = new Map();
  const conflicts = new Set();

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const task = typeof raw.task === 'string' && raw.task.trim() ? raw.task : null;
    const attempt = Number.isSafeInteger(raw.attempt) && raw.attempt > 0 ? raw.attempt : null;
    const review = Number.isSafeInteger(raw.review) && raw.review > 0 ? raw.review : null;
    const verdict = raw.verdict === 'passed' || raw.verdict === 'returned' || raw.verdict === 'pending'
      ? raw.verdict : null;
    if (task === null || attempt === null || review === null || verdict === null) continue;
    const key = `${task}\u0000${attempt}`;
    const record = {
      task, attempt, review, verdict,
      complexity: raw.complexity === 'L1' || raw.complexity === 'L2' || raw.complexity === 'L3' || raw.complexity === 'L4' || raw.complexity === 'L5' ? raw.complexity : null,
      actualModel: typeof raw.actualModel === 'string' && raw.actualModel.trim() ? raw.actualModel : null,
      start: Number.isSafeInteger(raw.start) && Math.abs(raw.start) <= 8640000000000000 ? raw.start : null,
      end: Number.isSafeInteger(raw.end) && Math.abs(raw.end) <= 8640000000000000 ? raw.end : null
    };
    let delivery = deliveries.get(key);
    if (!delivery) {
      delivery = new Map();
      deliveries.set(key, delivery);
    }
    const prior = delivery.get(review);
    if (prior) {
      if (JSON.stringify(prior) !== JSON.stringify(record)) conflicts.add(key);
    } else {
      delivery.set(review, record);
    }
  }

  const groups = new Map();
  for (const [key, reviews] of deliveries) {
    // Distinct positive review numbers are contiguous iff none exceeds their count.
    for (const review of reviews.keys()) if (review > reviews.size) conflicts.add(key);
    if (conflicts.has(key)) continue;
    const first = reviews.get(1);
    let chronological = true, previousEnd = 0;
    for (let index=1; index<=reviews.size; index++) {
      const r=reviews.get(index);
      if ((index<reviews.size && r.verdict!=='returned') || r.actualModel!==first.actualModel || r.complexity!==first.complexity) conflicts.add(key);
      if (r.start===null || r.end===null || r.start<previousEnd || r.end<r.start) chronological=false;
      previousEnd=r.end;
    }
    if (conflicts.has(key)) continue;
    const groupKey = JSON.stringify([first.complexity, first.actualModel]);
    let group = groups.get(groupKey);
    if (!group) {
      group = { complexity: first.complexity, actualModel: first.actualModel, total: 0, passed: 0, returned: 0, pending: 0, pendingAgain: 0, unknownDuration: 0, durations: [] };
      groups.set(groupKey, group);
    }
    group.total += 1;
    if (first.verdict === 'passed') group.passed += 1;
    else if (first.verdict === 'returned') group.returned += 1;
    else group.pending += 1;

    const last = reviews.get(reviews.size);
    if (reviews.size > 1 && last.verdict === 'pending') group.pendingAgain++;
    if (last.verdict === 'passed') {
      if (chronological) group.durations.push(last.end - first.start);
      else group.unknownDuration++;
    }
  }

  const resultGroups = [...groups.values()].map(group => {
    const values = group.durations.sort((a, b) => a - b);
    let medianMs = null;
    if (values.length) {
      const middle = Math.floor(values.length / 2);
      medianMs = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    }
    return {
      complexity: group.complexity,
      actualModel: group.actualModel,
      total: group.total,
      passed: group.passed,
      returned: group.returned,
      pending: group.pending,
      pendingAgain: group.pendingAgain,
      unknownDuration: group.unknownDuration,
      medianMs,
      durationSamples: values.length
    };
  }).sort((a, b) => {
    const ac = a.complexity === null ? '' : a.complexity;
    const bc = b.complexity === null ? '' : b.complexity;
    return ac.localeCompare(bc) || String(a.actualModel === null ? '' : a.actualModel).localeCompare(String(b.actualModel === null ? '' : b.actualModel));
  });

  return { groups: resultGroups, conflicts: conflicts.size };
}

if(typeof module!=='undefined') module.exports={qualityStats};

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

Object.assign(boardLabels,{
  qUnattributed:['实际型号未核实的交付次数（仅计入统计，不用于调度推荐）','Deliveries without verified execution models (metrics only, excluded from recommendations)'],
  qCompare:['预期与实际用例结果','Expected vs recorded case outcomes'],qOperation:['前置与操作','Setup and steps'],qExpected:['预期','Expected'],qActual:['实际用例结果','Recorded case outcomes'],
  qNoCases:['未关联用例','No cases linked'],qUnsigned:['用户签收：本面板不登记或确认签收。','User acceptance: not recorded or confirmed here.'],
  qPlanNote:['计划签收字段（未经认证）','Plan acceptance field (unverified)'],qCheck:['会话只读核对单（不授权签收）','Read-only session check (not approval)'],
  qLatest:['最近归档的完整套件（不含未归档的中断）','Latest complete archived suite (excludes unarchived interruptions)'],qExit:['测试子进程退出码（跳过仍阻断）','Test subprocess exit code (skips still block)'],qAbsent:['未记录','Not recorded'],qEvidenceHash:['套件基线摘要（非结果摘要）','Suite baseline digest (not results)'],qTotal:['用例总数','Total cases'],qSkippedAll:['跳过或待办','Skipped or pending'],
  qTitle:['质量与复测','Quality and retests'],qRefresh:['刷新证据','Refresh evidence'],qLoad:['读取本机质量和团队记录','Read local quality and team records'],
  qEmpty:['尚未关联用例。先在产品会话核对测试与需求的对应关系。','No cases linked. Verify coverage in the product session first.'],
  qError:['记录不完整或无法读取。请核对本地历史后刷新。','History unreadable or incomplete. Reconcile before refreshing.'],
  qStale:['计划已改变，旧证据不能用于验收。','Plan changed. Old evidence cannot be used for acceptance.'],
  qMismatch:['用例清单与计划不一致，暂停验收。','Coverage differs from the plan. Acceptance on hold.'],
  qFormat:['无法按当前格式核验需求表，请查看计划原文。','Cannot validate this requirements format. Check the original plan.'],
  qScope:['本地历史快照 · 未核实当前源码、看板关联与人员身份，不是用户签收。','Local history only. Source, task links and identities not verified. Not user sign-off.'],
  qReady:['归档用例通过；最新执行未核实','Archived cases passed; latest attempt unverified'],qBlocked:['尚有阻断项','Unresolved blockers'],
  qAttempt:['关单和验收须由会话核实最近一次正式运行整套通过并已归档。报告缺失或异常时先对账，不得沿用历史通过结果。','Closure and acceptance require the latest official suite to pass and be archived. Reconcile missing or abnormal attempts first; never reuse an earlier pass.'],
  qIssues:['缺陷与复测','Defects and retests'],qCover:['需求与用例','Requirements and cases'],qStats:['交付统计','Delivery metrics'],
  qCount:['样本','Samples'],qSettled:['首审已结','First reviews settled'],qFirst:['首审通过率','First pass rate'],qRework:['首审退回率','First return rate'],qPending:['首审待定','First review pending'],
  qExcluded:['未审停止（已排除）','Stopped before review (excluded)'],qTimed:['有效耗时样本','Valid timings'],qHistory:['只读','Read-only'],
  qChanged:['无法确认当前目标版本，已禁用交接。请刷新产品概览。','Cannot confirm the target version. Handoffs disabled. Refresh the product overview.'],
  qPlanRefresh:['计划已变化。请刷新产品概览后重新读取证据。','Plan changed. Refresh the product overview before reloading evidence.'],
  qStatsError:['交付统计不可用','Delivery metrics unavailable'],
  qGap:['日志断号或含未完成写入，请先对账。','Gap or pending write. Reconcile first.'],qRetry:['读取中发生变化，请刷新。','History changed during reading. Refresh.'],qLarge:['超出读取上限或列表被截断，未计入。','History exceeds limits or was truncated.'],
  qBase:['登记基线','Recorded baseline'],qRun:['运行引用','Run reference'],qCase:['用例','Case'],qDefect:['未关闭缺陷','Open defect'],qUntriaged:['未登记缺陷的失败','Untriaged failure'],
  qDuration:['首次登记运行至终审通过中位数（毫秒，含等待与返修）','Median first logged start to approval (ms, includes waits and rework)'],qConflict:['冲突交付（不计入）','Conflicting deliveries (excluded)'],
  qPendingAgain:['首退后再待审（不另计样本）','Awaiting re-review (not extra samples)'],qUnknownDuration:['已通过但耗时未知','Approved with unknown duration'],
  qUnknown:['未知','Unknown'],qNoStats:['暂无有效交付样本','No delivery samples'],qBusy:['存在编辑或冲突，暂不生成交接。','Editing or conflict in progress. Handoff unavailable.'],
  qHint:['只生成请求，不执行命令或保存。请在产品会话复核基线、套件和执行权限。','Request only. No commands or writes. Verify baseline, suite and permissions in the product session.'],
  qFiles:['可信测试文件（每行一个相对路径）','Trusted test files (one relative path per line)'],qBuild:['预览测试请求','Preview test request'],qWrong:['请检查文件名、数量及重复项。','Check filenames, count and duplicates.'],
  qPass:['通过','Passed'],qFail:['失败','Failed'],qSkip:['跳过','Skipped'],qMissing:['未运行','Not run'],qInterrupted:['中断','Interrupted'],qOld:['已过期','Stale'],
  qOpen:['待处理','Open'],qFixing:['修复中','Fixing'],qRetest:['待复测','Retest pending'],qClosed:['历史已关闭','Closed in history'],qNote:['复现步骤','Steps to reproduce'],qRecheck:['当前基线须独立复验','Independent recheck needed for current baseline']
})
function qualityRunIntent({version,root,revision,head},text){
  if(typeof text!=='string'||text.length>8192||!/^\d+\.\d+\.\d+$/.test(version)||!root||!Number.isSafeInteger(revision)||revision<0||
    (revision===0?head!==null:!/^[0-9a-f]{64}$/.test(head)))throw Error('INPUT')
  const files=text.split(/\r?\n/).map(s=>s.trim()).filter(Boolean)
  if(!files.length||files.length>32||new Set(files).size!==files.length||files.some(f=>f.length>240||!f.endsWith('.test.mjs')||
    f.split('/').some(part=>!/^\p{L}[\p{L}\p{N}_ .-]*$|^[\p{N}_][\p{L}\p{N}_ .-]*$/u.test(part)||part.endsWith(' '))))throw Error('FILES')
  return {kind:'quality.preview.v1',root,version,revision,head,files}
}
Object.assign(boardLabels,{
  qeTitle:['缺陷交接','Defect handoff'],qeAction:['可用操作','Available action'],qeNew:['登记失败','Log failure'],
  qeStart:['开始处理','Start work'],qeFix:['提交修复待复测','Request retest'],qeClose:['申请关闭','Request closure'],qeRecheck:['重新核验','Recheck'],
  qeId:['缺陷编号','Defect ID'],qeActor:['操作人标识','Actor ID'],qeOwner:['修复人标识','Owner ID'],qeTask:['关联任务编号','Task ID'],
  qeEvidence:['证据引用','Evidence reference'],qePreview:['生成缺陷草案','Prepare defect draft'],
  qeGuide:['登记、关闭和重新核验须匹配当前看板任务、需求和负责人标识。标识不同不证明独立复测。交产品会话核实源码和身份，预览差异、逐单确认、保存回读后刷新。切换操作、刷新或编辑看板会清空表单。不要填写密钥。','Logging, closing and rechecking require matching board task, requirement and owner ID. Different IDs do not prove independence. Verify source and identity in session, preview each diff, confirm, save, read back and refresh. Switching, refreshing or editing the board clears this form. No secrets.'],
  qeRefix:['基线已变，重新提交修复','Baseline changed: resubmit fix'],qeReopened:['再次失败，已重开','Reopened after failure'],qeFailureBase:['失败时基线','Baseline at failure'],
  qeReset:['原复测不能用于本次修复。重新提交后，须另行独立复测。','Prior runs cannot close this fix. Retest independently after resubmission.'],
  qeInvalidEvidence:['请填写单行证据引用，限 500 字符，不含首尾空格。','Enter a single-line evidence reference (up to 500 characters, no surrounding spaces).'],
  qePending:['待登记','Not logged'],qeReporter:['复测人','Retested by'],qeSelf:['实现者的通过记录不能关单。','A developer pass cannot close this defect.'],
  qeInvalid:['标识须以英文字母或数字开头，仅可另含 . _ : -，最多 128 字符。步骤和证据必填，限单行 500 字符。','IDs: start with a letter or digit, also allow . _ : - (128 max). Steps and evidence must be single lines of up to 500 characters.'],
  qeDuplicate:['此缺陷编号已登记。','This defect ID is taken.'],qeOutput:['交接数据（尚未保存）','Handoff data (not saved)'],
  qeRetest:['请由非实现者在修复基线上重新测试并归档，刷新后才能申请关闭。','An independent reviewer must run and record passing tests on the fixed baseline. Refresh before requesting closure.'],
  qeChanged:['产品会话将重新计算当前修复基线，不沿用失败时的摘要。','The session will compute a new source baseline for the fix.']
})
function QualityHandoff({q,root,version,t}){
  const h=React.createElement,[index,choose]=React.useState(0),[fields,edit]=React.useState({}),[out,set]=React.useState(null)
  const action=q.actions[index],labels={defect:'qeNew',start:'qeStart',fix:'qeFix',refix:'qeRefix',close:'qeClose',recheck:'qeRecheck'}
  const field=(key,label,limit=128)=>h('label',{key},t(label),h('input',{type:'text',value:fields[key]||'',maxLength:limit,
    onChange:e=>{edit({...fields,[key]:e.target.value});set(null)}}))
  function prepare(){
    try{
      const draft=qualityDraft({root,version,head:q.head,revision:q.revision},action,fields)
      if(action.kind==='defect'&&q.assessment.issues.some(d=>d.id===draft.event.id))return set({error:'qeDuplicate'})
      set({text:JSON.stringify(draft)})
    }catch{set({error:action.kind==='defect'?'qeInvalid':'qeInvalidEvidence'})}
  }
  if(!action)return null
  return h('fieldset',{style:{minInlineSize:0,overflowWrap:'anywhere'}},h('legend',null,t('qeTitle'),' · ',q.actions.length),h('small',null,t('qeGuide')),
    h('label',null,t('qeAction'),h('select',{value:index,onChange:e=>{choose(Number(e.target.value));edit({});set(null)}},
      q.actions.map((a,i)=>h('option',{key:i,value:i},i+1,'. ',t(labels[a.kind]),' · ',a.requirement,' · ',a.id||a.case.slice(0,12))))),
    action.failureBaseline&&h('p',null,t('qeFailureBase'),' · ',action.failureBaseline),
    action.kind==='refix'&&h('p',{role:'status'},t('qeReset')),
    h('p',null,t('qCase'),' · ',action.case),action.run&&h('p',null,t('qRun'),' · ',action.run),
    action.kind==='defect'?h(React.Fragment,null,field('id','qeId'),field('task','qeTask'),field('owner','qeOwner'),field('actor','qeActor'),field('steps','qNote',500)):
      h('p',null,t('qeTask'),' · ',action.task,' / ',t('qeOwner'),' · ',action.owner,' / ',t('qeActor'),' · ',action.actor),
    action.kind==='fix'&&h('small',null,t('qeChanged')),field('evidence','qeEvidence',500),
    h('button',{type:'button',onClick:prepare},t('qePreview')),
    out?.error&&h('p',{role:'alert'},t(out.error)),out?.text&&h('label',null,t('qeOutput'),h('textarea',{readOnly:true,rows:5,value:out.text,onFocus:e=>e.target.select()})))
}
// One snapshot per selected iteration. Never serve cached text in lieu of a fresh read.
function qualityPlanLoader(load,version,initial){
  const path=`.product/iterations/v${version}/PLAN.md`
  let reference=initial
  return async (name,signal)=>{
    const text=await load(name,signal)
    signal?.throwIfAborted()
    if(name===path){
      if(reference===undefined)reference=text
      if(reference!==text)throw Error('PLAN_SNAPSHOT')
    }
    return text
  }
}
function qualityPlanVersion(plan){
  const lines=plan.split(/\r?\n/).filter(s=>s.trim())
  const headings=lines.filter(s=>/^\s*#\s/.test(s))
  if(headings.length>1)return false
  if(!headings.length||!/^\s*#\s+v\s*\d/i.test(headings[0]))return null
  return headings[0]===lines[0]&&(lines[0].match(/^# V(\d+\.\d+\.\d+)(?:\s|$)/)?.[1]||false)
}
function qualityDisplayNote(plan,version){
  const lines=plan.split(/\r?\n/).filter(s=>s.trim())
  const title=qualityPlanVersion(plan)
  if(title!==null&&title!==version)return null
  const current=qualityPlanNote(plan)
  if(!title&&current!=='未签收')return null
  if(current||!title||!/^2\.[0-3]\.0$/.test(version))return current
  // Historical local-only wording. No generic prose, and never an authorization.
  const fields=lines.filter(line=>/用户签收[:：]/.test(line.replace(/[\p{C}\s*_]/gu,'')))
  if(fields.length!==1)return null
  const value=parseStatus(plan).signoff
  if(!value||fields[0]!=='- 用户签收：'+value)return null
  const date=version==='2.3.0'?value.match(/^本机已签收（(\d{4}-\d{2}-\d{2})，D-(?!0+，)\d{3,6}，不发布）$/)?.[1]:
    value.match(/^(\d{4}-\d{2}-\d{2}) 本机已签收，未发布$/)?.[1]
  if(!date||!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return null
  const prefix=lines.slice(1,lines.indexOf(fields[0])).filter(s=>s.trim())
  if(version==='2.0.0')return prefix.length===1&&prefix[0]==='## 本机签收 · '+date?value:null
  if(version==='2.1.0')return prefix.at(-1)==='## '+date+' 本机签收，未发布'?value:null
  return prefix.length?null:value
}
async function qualitySnapshot(load,version,root,signal,editable){
  const status=async()=>{
    if(!editable)return null
    try{
      const text=await load('.product/STATUS.md',signal)
      return typeof text==='string'&&boardModel.boardTarget(text)===version?text:null
    }catch{return null}
  }
  const before=await status()
  signal.throwIfAborted()
  let plan
  const capture=async (path,s)=>{
    const text=await load(path,s)
    if(path.endsWith('/PLAN.md')&&typeof text==='string'){
      const title=qualityPlanVersion(text)
      if(title!==null&&title!==version)throw Error('PLAN_SNAPSHOT')
      plan=text
    }
    return text
  }
  const [q,m]=await Promise.allSettled([readQuality(capture,version,root,signal),qualityDeliveryStats(load,version,root,signal)])
  if(q.value){
    q.value.planNote=qualityDisplayNote(plan,version)
    if(q.value.mismatch){try{planIds(plan)}catch{q.value.unsupportedFormat=true}}
  }
  const current=!!before&&before===await status()&&!!q.value
  return {current,q:q.value,m:m.value,qError:q.reason?.message,mError:m.reason?.message}
}
function QualityPanel({version,root,load,t,busy,editable}){
  const h=React.createElement
  const [view,set]=React.useState(null),[text,edit]=React.useState(''),[out,show]=React.useState(null)
  const ref=React.useRef(null)
  React.useEffect(()=>()=>ref.current?.abort(),[])
  React.useEffect(()=>{if(busy)show(null)},[busy])
  async function refresh(){
    ref.current?.abort()
    const controller=ref.current=new AbortController(),s=controller.signal
    set({loading:true});show(null)
    const next=await qualitySnapshot(load,version,root,s,editable).catch(()=>({current:false}))
    if(!s.aborted){if(!next.current)edit('');set(next)}
  }
  const q=view?.q,m=view?.m,r=q?.assessment,last=q?.latest
  const status={pass:'qPass',fail:'qFail',skip:'qSkip',stale:'qOld',missing:'qMissing',interrupted:'qInterrupted',open:'qOpen',fixing:'qFixing',retest:'qRetest',closed:'qClosed'}
  const rate=(n,d)=>d?`${n}/${d} (${(100*n/d).toFixed(1)}%)`:'—'
  const error=reason=>h('p',{role:'alert'},t(reason==='GAP'?'qGap':reason==='CONFLICT'?'qRetry':['LIMIT','SIZE','LIST','PARTIAL','product-record-too-large'].includes(reason)?'qLarge':'qError'))
  const writable=editable&&view?.current
  const mismatch=q?.unsupportedFormat?'qFormat':'qMismatch'
  function preview(){
    try{show({json:JSON.stringify(qualityRunIntent({root,version,revision:q.revision,head:q.head??null},text))})}
    catch{show({error:true})}
  }
  return h('details',{style:{overflowWrap:'anywhere'}},h('summary',null,t('qTitle'),' · ',version,
    (!editable||view&&!view.loading&&!writable)&&' · '+t('qHistory'),' · ',t(view?.loading?'loading':!view?'qLoad':!q?'qError':q.planChanged?'qStale':q.mismatch?mismatch:!r?'qEmpty':r.readyForReview?'qReady':'qBlocked'),
    view&&!view.loading&&!m&&' · '+t('qStatsError')),
    h('button',{type:'button',disabled:view?.loading,onClick:refresh},t(view?'qRefresh':'qLoad')),
    view?.loading?h('p',{role:'status'},t('loading')):view&&h(React.Fragment,null,
      h('p',null,t('qScope')),
      q?.precheck&&h('p',null,t('qAttempt')),
      (view.qError==='PLAN_SNAPSHOT'||editable&&!writable&&q)&&h('p',{role:'alert'},t(view.qError==='PLAN_SNAPSHOT'?'qPlanRefresh':'qChanged')),
      q&&h('section',null,h('strong',null,t('qPlanNote'),' · ',version),h('p',null,q.planNote||t('unknown')),h('small',null,t('qUnsigned'))),
      writable&&!busy&&q?.precheck&&h('details',null,h('summary',null,t('qCheck')),h('pre',{style:{whiteSpace:'pre-wrap',overflowWrap:'anywhere'}},JSON.stringify(q.precheck))),
      last&&h('details',{style:{overflowWrap:'anywhere'}},h('summary',null,t('qLatest'),' · ',last.stale?t('qOld'):last.id),
        h('p',null,t('qRun'),' · ',last.id),h('p',null,last.startedAt,' → ',last.endedAt),
        h('p',null,t('qTotal'),' ',last.total,' · ',t('qPass'),' ',last.passed,' · ',t('qFail'),' ',last.failed,' · ',t('qSkippedAll'),' ',last.skipped),
        h('p',null,t('qExit'),' · ',last.exitCode??t('qAbsent')),h('p',null,t('qBase'),' · ',last.baseline),h('p',null,t('qEvidenceHash'),' · ',last.evidence)),
      q?.comparison?.length>0&&h('details',{style:{overflowWrap:'anywhere'}},h('summary',null,t('qCompare'),' · ',q.comparison.length),
        q.comparison.map(row=>h('section',{key:row.id},h('strong',null,row.id,' ',row.title),h('p',null,t('qOperation'),' · ',row.operation),h('p',null,t('qExpected'),' · ',row.expected),
          h('p',null,t('qActual'),' · ',row.cases.length||t('qNoCases')),row.cases.map(c=>h('div',{key:c.case},t(status[c.result]),' · ',h('code',null,c.case),c.run&&h('p',null,t('qRun'),' · ',c.run)))))),
      q?.missing?.length>0&&h('p',null,t('qNoCases'),' · ',q.missing.join(', ')),
      !q?error(view.qError):q.planChanged?h('p',{role:'alert'},t('qStale')):q.mismatch?h('p',{role:'alert'},t(mismatch)):!r?h('p',null,t('qEmpty')):
        h(React.Fragment,null,
          h('strong',null,'#',q.revision,' · ',t(r.readyForReview?'qReady':'qBlocked')),
          h('p',null,t('qBase'),' · ',h('code',null,r.baseline)),
          h('details',null,h('summary',null,t('qIssues'),' · ',r.issues.length,' / ',t('qePending'),' ',r.blockers.filter(b=>b.startsWith('failure:')).length,' / ',t('qRetest'),' ',r.issues.filter(d=>d.state==='retest'&&d.fix.baseline===r.baseline).length),r.issues.map(d=>h('section',{key:d.id,style:{overflowWrap:'anywhere'}},
            h('strong',null,d.id,' · ',t(d.state==='retest'&&d.fix.baseline!==r.baseline?'qeRefix':d.state==='open'&&d.reopened?'qeReopened':status[d.state])),h('p',null,d.requirement,' / ',d.task,' · ',d.owner),h('p',null,t('qNote'),' · ',d.steps),
            h('small',null,t('qeFailureBase'),' · ',d.failureBaseline),d.fix&&h('p',null,t('qeEvidence'),' · ',d.fix.evidence),d.reviewer&&h('p',null,t('qeReporter'),' · ',d.reviewer),
            h('p',null,t('qCase'),' · ',d.case),h('small',null,t('qFail'),' · ',d.failure),d.retest&&h('p',null,t('qRun'),' · ',d.retest),
            r.blockers.includes('recheck:'+d.id)&&h('p',{role:'alert'},t('qRecheck'))))),
          r.blockers.map(b=>h('p',{key:b},t(({case:'qCase',failure:'qUntriaged',defect:'qDefect',recheck:'qRecheck'})[b.split(':')[0]]||'qBlocked'),' · ',b.slice(b.indexOf(':')+1)))),
      writable&&q&&!q.mismatch&&!q.planChanged&&(busy?h('p',null,t('qBusy')):h('div',null,
        r&&h(QualityHandoff,{key:q.head,q,root,version,t}),
        r?.issues.filter(d=>(d.state==='retest'||r.blockers.includes('recheck:'+d.id))&&!q.actions.some(a=>a.id===d.id)).map(d=>h('p',{key:d.id,role:'status'},d.id,' · ',d.selfTest?t('qeSelf')+' ':'',t('qeRetest'))),
        h('label',null,t('qFiles'),h('textarea',{value:text,rows:2,maxLength:8192,onChange:e=>{edit(e.target.value);show(null)}})),
        h('button',{type:'button',onClick:preview},t('qBuild')),
        out?.error&&h('p',{role:'alert'},t('qWrong')),out?.json&&h('label',null,t('qHint'),h('textarea',{rows:4,readOnly:true,value:out.json,onFocus:e=>e.target.select()})))),
      h('strong',null,t('qStats')),!m?error(view.mError):h(React.Fragment,null,
        m.unattributed>0&&h('p',null,t('qUnattributed'),' · ',m.unattributed),
        m.excluded>0&&h('p',null,t('qExcluded'),' · ',m.excluded),
        m.conflicts>0&&h('p',{role:'alert'},t('qConflict'),' · ',m.conflicts),!m.groups.length&&h('p',null,t('qNoStats')),
        m.groups.map(g=>{
          const n=g.passed+g.returned
          return h('section',{key:JSON.stringify([g.complexity,g.actualModel])},h('b',null,g.complexity||t('qUnknown'),' · ',g.actualModel||t('qUnknown')),
            h('p',null,t('qCount'),' ',g.total,' · ',t('qSettled'),' ',n,' · ',t('qPending'),' ',g.pending),
            h('p',null,t('qFirst'),' ',rate(g.passed,n),' · ',t('qRework'),' ',rate(g.returned,n)),
            h('p',null,t('qPendingAgain'),' ',g.pendingAgain),
            h('p',null,t('qDuration'),' ',g.medianMs??'—',' · ',t('qTimed'),' ',g.durationSamples,' · ',t('qUnknownDuration'),' ',g.unknownDuration))
        }))
    ))
}

// The panel cannot run Git or write project files. No raw response text is rendered as markup.
function migrationIntent(root,purpose){
  if(typeof root!=='string'||!root.startsWith('/')||root.length>800||/[\p{Cc}\p{Cf}]/u.test(root)||
    root.slice(1).split('/').some(p=>!p||p==='.'||p==='..')||!['inventory','export','restore'].includes(purpose))throw Error('LOCATION')
  return {kind:'migration.preview.v1',id:globalThis.crypto.randomUUID(),root,purpose}
}
function migrationSummary(request,text){
  const check=ok=>{if(!ok)throw Error('REPORT')}
  const exact=(x,keys)=>x&&typeof x==='object'&&!Array.isArray(x)&&Object.keys(x).length===keys.length&&keys.every(k=>Object.hasOwn(x,k))
  const counts=(row,fields)=>exact(row,fields)&&fields.every(k=>Number.isSafeInteger(row[k])&&row[k]>=0)
  check(typeof text==='string'&&text.length<=16384)
  const r=JSON.parse(text)
  if(typeof r?.error==='string')throw Error('REFUSED')
  if(r?.kind==='migration.summary.v1'&&(r.id!==request.id||r.purpose!==request.purpose))throw Error('STALE')
  check(exact(r,['kind','id','purpose','git','categories','risks','blockers','complete_backup','authorized','executed']))
  check(r.kind==='migration.summary.v1'&&r.id===request.id&&r.purpose===request.purpose&&
    r.complete_backup===false&&r.authorized===false&&r.executed===false)
  const {dirty_or_uncertain:dirty,...g}=r.git
  check(counts(g,['committed','staged','worktree_review','untracked','ignored'])&&dirty===!!(g.staged||g.worktree_review||g.untracked))
  check(counts(r.risks,['head_risk','sensitive','links','special','gitlinks']))
  const names=['source_or_other','product_records','attachments']
  check(exact(r.categories,names)&&names.every(n=>counts(r.categories[n],['head','workspace','excluded','review','local_changes'])))
  check(names.reduce((sum,n)=>sum+r.categories[n].head,0)===g.committed)
  check(Array.isArray(r.blockers)&&new Set(r.blockers).size===r.blockers.length&&r.blockers.every(b=>
    ['dirty_or_uncertain','missing_committed_branch_or_product','unsafe_tracked_entries','partial_history','unsupported_branch'].includes(b)))
  check(r.blockers.includes('dirty_or_uncertain')===dirty&&(!r.risks.head_risk||r.blockers.includes('unsafe_tracked_entries')))
  return r
}
Object.assign(boardLabels,{
  mgTitle:['全项目迁移 · 手动元数据预检','Project migration · Manual metadata check'],mgPurpose:['检查用途','Purpose'],
  mg_inventory:['盘点工作区','Inventory workspace'],mg_export:['导出前检查','Before export'],mg_restore:['恢复后盘点（不比对）','Post-restore inventory (not comparison)'],
  mgSteps:['三种用途均只盘点相同元数据，不自动发送。① 生成完整请求交给可信本地会话，由会话独立核根后执行 handoff。② 粘回该次摘要。刷新、切换用途或重新生成会清空并更换请求。','All modes inventory the same metadata. Nothing is sent automatically. 1. Give the full request to a trusted local session for independent root verification and handoff. 2. Paste its summary. Refresh, mode changes and regeneration reset the request.'],
  mgRefused:['预检工具拒绝处理。请在本地核对根目录和工具诊断，未采纳此结果。','Tool refused the check. Review root and diagnostics locally. Result not used.'],
  mgStale:['摘要不属于本次请求或用途，未采纳。','Summary belongs to a different request or purpose. Not used.'],
  mgScope:['检查当前项目整个工作区，不限所选迭代。迁移包只含当前分支及其可达历史；不含未提交、未跟踪、忽略的本地改动。不是完整备份。','Checks the whole project, not just this iteration. Transfer covers the current branch and reachable history, not uncommitted, untracked or ignored changes. Not a full backup.'],
  mgBefore:['先核对历史中的隐私和附件。另行授权后才能导出至仓库外的新文件。','Review privacy and attachments throughout history. Export only to a new file outside the repository after separate approval.'],
  mgAfter:['仅在已恢复的新根盘点。须另核原始清单、分支、提交和文件字节，重新验证工具和权限。失败保留现场，切回原项目。','Inventory an already restored root. Compare source manifest, branch, commit and bytes separately. Recheck tools and permissions. Preserve failures and return to the original project.'],
  mgMake:['生成只读请求','Prepare read-only request'],mgRequest:['交给本地产品会话核对根目录并预检（含本机路径，不要公开）','Local session request: verify the root before preview (contains a private path)'],
  mgResponse:['本次预检摘要 JSON','Preview summary JSON'],mgShow:['核对摘要格式','Check summary format'],
  mgInvalid:['摘要格式、统计或请求不符，请核对原始输出。','Invalid summary, counts or request. Check original output.'],mgLocation:['无法生成本地 Linux 请求，请核对根目录与浏览器环境。','Cannot prepare local Linux request. Check root and browser support.'],
  mgDisclaimer:['仅为传入的元数据快照，不认证来源、时效或内容。即使没有阻断提示也不代表可导出。未执行迁移，未授权。','Supplied metadata only. Origin, freshness and content unverified. No blockers does not mean ready to export. No migration or authorization.'],
  mg_source_or_other:['源码及其他','Source and other'],mg_product_records:['产品记录','Product records'],mg_attachments:['附件','Attachments'],
  mgCounts:['已提交 / 工作区 / 本地变动 / 待核 / 排除或风险（列可重叠）','Committed / Workspace / Local changes / Review / Excluded or risky (may overlap)'],
  mgLocal:['暂存差异 / 工作区待核 / 未跟踪 / 忽略','Staged / Workspace review / Untracked / Ignored'],
  mgRisk:['风险计数（可能重叠）：敏感路径 / 链接 / 特殊文件 / 子模块','Risk counts (may overlap): Sensitive paths / Links / Special files / Submodules'],
  mg_dirty_or_uncertain:['工作区有变更或不确定项，暂停导出。','Workspace changed or uncertain. Hold export.'],
  mg_missing_committed_branch_or_product:['缺少已提交分支或产品记录。','Missing committed branch or product records.'],
  mg_unsafe_tracked_entries:['提交树含风险项，不能靠忽略文件移除。','Risk in committed tree. Ignore rules cannot remove it.'],
  mg_unsupported_branch:['分支名无法由现用迁移工具无损处理，停止迁移。','Branch name cannot round-trip through the current tool. Stop migration.'],
  mg_partial_history:['历史不完整或有替换，停止迁移。','Partial or rewritten history. Stop migration.']
})
function MigrationPanel({root,t}){
  const h=React.createElement,[mode,select]=React.useState('inventory'),[request,set]=React.useState(null)
  const [text,edit]=React.useState(''),[result,show]=React.useState(null)
  const clear=()=>{edit('');show(null);set(null)}
  function prepare(){clear();try{set(migrationIntent(root,mode))}catch{show({error:'mgLocation'})}}
  function display(){try{show(migrationSummary(request,text))}catch(e){show({error:e.message==='REFUSED'?'mgRefused':e.message==='STALE'?'mgStale':'mgInvalid'})}}
  const box={display:'block',width:'100%',boxSizing:'border-box',background:'var(--dsw-alias-bg-layer-1)',color:'inherit',border:'1px solid var(--dsw-alias-border-l2)'}
  const g=result?.git,r=result?.risks
  return h('details',{style:{overflowWrap:'anywhere'}},h('summary',null,t('mgTitle')),h('p',null,t('mgScope')),
    h('label',{className:'pm-picker'},t('mgPurpose'),h('select',{value:mode,onChange:e=>{clear();select(e.target.value)}},['inventory','export','restore'].map(k=>h('option',{key:k,value:k},t('mg_'+k))))),
    mode!=='inventory'&&h('p',null,t(mode==='export'?'mgBefore':'mgAfter')),
    h('p',null,t('mgSteps')),h('button',{type:'button',onClick:prepare},t('mgMake')),
    request&&h(React.Fragment,null,h('label',null,t('mgRequest'),h('textarea',{style:box,rows:4,readOnly:true,value:JSON.stringify(request),onFocus:e=>e.target.select()})),
      h('label',null,t('mgResponse'),h('textarea',{style:box,rows:4,value:text,maxLength:16384,onChange:e=>{edit(e.target.value);show(null)}})),
      h('button',{type:'button',disabled:!text.trim(),onClick:display},t('mgShow'))),
    result?.error&&h('p',{role:'alert'},t(result.error)),g&&h('section',{'aria-live':'polite'},h('strong',null,t('mgDisclaimer')),
      result.blockers.map(b=>h('p',{key:b,role:'alert'},t('mg_'+b))),h('p',null,t('mgLocal'),' · ',[g.staged,g.worktree_review,g.untracked,g.ignored].join(' / ')),
      h('p',null,t('mgRisk'),' · ',[r.sensitive,r.links,r.special,r.gitlinks].join(' / ')),h('strong',null,t('mgCounts')),
      Object.entries(result.categories).map(([name,c])=>h('p',{key:name},t('mg_'+name),' · ',[c.head,c.workspace,c.local_changes,c.review,c.excluded].join(' / ')))))
}

const reviewRules=(()=>{const module={exports:{}};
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
function stageGate(input){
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

function approvalCheck(input){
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

function reconcile(input){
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

function feedbackReopen(input){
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

/**
 * Advisory only. Caller supplies plain data: canonical absolute product root,
 * history = {root, ...qualityStats(samples isolated to that root)}, a dispatch
 * row's complexity/risk/model/effort, raw provider ID, and a fresh authorized
 * catalog = {...intersect(...), revision, checkedAt, expiresAt}. Compare with
 * independently current revision and now (milliseconds). Recheck on change.
 * actualModel must be the verified routesFrom key, never a requested model.
 */
// The ranking path is for isolated experiments only. Never infer trust from JSON.
function routeAdvice(input) { return evaluateRoutes(input,false) }
function routeDiagnostics(input) {
  const {reason,minimum,coverage}=evaluateRoutes(input,true)
  return {reason,minimum,reportedCandidates:coverage.length,source:'manual-unverified',
    recommendation:null,authorized:false,executed:false}
}
function evaluateRoutes(input,diagnosticOnly) {
  const {root, history, complexity, risk, model, effort, provider, catalog, revision, now} = input ?? {}
  const minimum = 5 // conservative screening heuristic, not statistical confidence
  const coverage = []
  const result = (reason, recommendation = null) => ({
    recommendation, reason, minimum, coverage,
    uncertainty: '仅比较同产品同复杂度的完整历史；样本可能偏倚，未区分推理强度，不保证未来表现。使用前须复核授权。'
  })
  const named = s => typeof s === 'string' && !!s && s.trim() === s && !/[\p{Cc}\p{Cf}]/u.test(s)
  const count = n => Number.isSafeInteger(n) && n >= 0
  if (!named(root) || root !== history?.root || !/^(?:\/|[A-Za-z]:[\\/])/.test(root) ||
      root.slice(root.startsWith('/') ? 1 : 3).split(/[\\/]/).some(p => !named(p) || p === '.' || p === '..'))
    return result('ROOT_MISMATCH')
  if (!['R1','R2'].includes(risk)) return result('RISK_REVIEW')
  if (!['L1','L2','L3','L4','L5'].includes(complexity)) return result('UNKNOWN_COMPLEXITY')
  if (!named(provider) || !named(model) || !named(effort) || (model === 'auto' && effort !== 'auto'))
    return result('UNKNOWN_SELECTION')
  if (!named(revision) || revision !== catalog?.revision || !count(now) || !count(catalog.checkedAt) ||
      !count(catalog.expiresAt) || now < catalog.checkedAt || now >= catalog.expiresAt)
    return result('STALE_CATALOG')
  if (catalog.partial !== false || catalog.failed || !Array.isArray(catalog.routes)) return result('INCOMPLETE_CATALOG')

  const routes = new Set()
  const candidates = new Set()
  const canonical = part => {
    const id = decodeURIComponent(part)
    return named(id) && id.length <= 512 && encodeURIComponent(id) === part
  }
  for (const route of catalog.routes) {
    const key = route?.key
    if (!named(key) || routes.has(key) || !Array.isArray(route.efforts) ||
        !route.efforts.every(named) || new Set(route.efforts).size !== route.efforts.length)
      return result('INVALID_CATALOG')
    routes.add(key)
    const parts = key.split('/')
    try {
      if (parts.length !== 2 || !parts.every(canonical)) return result('INVALID_CATALOG')
      if (decodeURIComponent(parts[0]) !== provider) continue
    } catch { return result('INVALID_CATALOG') }
    if (model === 'auto' || (model === key && (effort === 'auto' || route.efforts.includes(effort)))) candidates.add(key)
  }
  if (!candidates.size) return result(model === 'auto' ? 'NO_LOCAL_ROUTE' : 'EXPLICIT_UNAVAILABLE')
  if (history.conflicts !== 0 || !Array.isArray(history.groups)) return result('UNVERIFIED_HISTORY')

  const seen = new Set()
  const eligible = []
  for (const group of history.groups) {
    if (group?.complexity !== complexity || !candidates.has(group.actualModel)) continue
    const {actualModel, total, passed, returned, pending, durationSamples, medianMs} = group
    if (seen.has(actualModel) || ![total,passed,returned,pending,durationSamples].every(count) ||
        !total || passed + returned + pending !== total || durationSamples > total - pending ||
        (durationSamples === 0 ? medianMs !== null : !Number.isFinite(medianMs) || medianMs < 0 || medianMs > 8640000000000000))
      return result('INVALID_GROUP')
    seen.add(actualModel)
    // PM-32 counts first reviews; only eventual passes contribute durations.
    // Require complete timing to avoid rewarding unresolved or omitted work.
    const sufficient = total >= minimum && durationSamples === total && passed > returned
    const row = {actualModel,total,passed,returned,pending,durationSamples,medianMs,sufficient}
    coverage.push(row)
    if (sufficient) eligible.push(row)
  }
  for (const actualModel of candidates) {
    if (!seen.has(actualModel)) coverage.push({actualModel,total:0,sufficient:false})
  }
  if (!eligible.length) return result('INSUFFICIENT_EVIDENCE')
  if (diagnosticOnly) return result('UNVERIFIED_EXECUTION_SOURCE')
  // With complete coverage the first-return rate complements first-pass rate.
  const compare = (a,b) => b.passed/b.total - a.passed/a.total || a.medianMs - b.medianMs
  eligible.sort(compare)
  const [best, next] = eligible
  if (next && compare(best,next) === 0) return result('TIED_EVIDENCE')
  return result(model === 'auto' ? 'FIRST_PASS_THEN_MEDIAN' : 'EXPLICIT_ONLY', {model:best.actualModel, effort})
}

if (typeof module !== 'undefined') module.exports = {routeAdvice,routeDiagnostics}

return {stageGate,approvalCheck,reconcile,feedbackReopen,routeDiagnostics}})()
// Only manually supplied normalized JSON. No access to a host or product files.
const reviewModes=['stage','approval','incident','feedback','route']
function reviewRequest(root,version,mode){
  if(!reviewModes.includes(mode)||typeof version!=='string'||!/^\d+\.\d+\.\d+$/.test(version))throw Error('SCOPE')
  const {id}=migrationIntent(root,'inventory')
  return {kind:'review.preview.v1',id,root,version,mode}
}
function reviewSnapshot(request,text,now){
  if(typeof text!=='string'||text.length>65536)throw Error('SIZE')
  let packet
  try{packet=JSON.parse(text)}catch{throw Error('JSON')}
  const d=packet?.data
  if(!d||typeof d!=='object'||Array.isArray(d)||Object.keys(packet).length!==6||
    Object.keys(request).some(k=>packet[k]!==request[k]))throw Error('MISMATCH')
  const {root,version,mode}=request
  if(('root' in d&&d.root!==root)||('version' in d&&d.version!==version))throw Error('MISMATCH')
  if(mode==='stage'){
    const r=reviewRules.stageGate(d)
    return {stage:r.stage,next:r.next,blockers:r.blockers}
  }
  if(mode==='approval'){
    const r=reviewRules.approvalCheck({...d,now})
    return {id:r.id,scope:r.scope,expiresAt:d.expiresAt,checkedAt:now,reasons:r.reasons,requiresReapproval:r.requiresReapproval,consumed:false,authorized:false}
  }
  if(mode==='incident'){
    const r=reviewRules.reconcile(d)
    return {head:r.head,differences:r.diffs,unknown:r.unknown,next:'manual-review-only',authorized:false}
  }
  if(mode==='feedback'){
    const r=reviewRules.feedbackReopen({...d,at:now})
    return {review:r.review,reopen:r.reopened,risks:r.risks,unchanged:r.unchanged,requiresIndependentRetest:true}
  }
  if(mode==='route'&&d.root===root)return reviewRules.routeDiagnostics({...d,now})
  throw Error('MISMATCH')
}
Object.assign(boardLabels,{
  rvTitle:['下一步 · 阶段、审批、中断、反馈与调度（本机只读）','Next steps · Stages, approvals, interruptions, feedback and routing (local only)'],rvMode:['复核内容','Review'],
  rvSource:['请独立核对每轮执行的实际型号、版本和授权；手填确认标记无效。','Independently verify each attempt’s execution model, version and permission. Pasted verification flags do not count.'],
  rvSamples:['同复杂度的完整样本不足，或首次通过未超过退回。请核对计数和耗时。','Insufficient complete samples or first passes did not exceed returns. Check counts and timings.'],
  rvCatalog:['请重新核对当前目录、修订、有效期和可用权限。','Recheck the current catalog, revision, expiration and permissions.'],
  rvSelection:['请核对提供商、型号和强度。指定项不可用时不自动替换。','Check provider, model and effort. An unavailable selection is never replaced automatically.'],
  rvRisk:['风险不明或较高，须先人工复核。','Risk unknown or elevated. Review manually first.'],
  rvHistory:['请核对项目根、复杂度、历史来源及分组是否冲突。','Check project root, complexity, history source and grouping conflicts.'],
  rvFormat:['手动交接 v1 · 时间为 Unix 毫秒，最多 65,536 字符。切换或重新生成会清空内容。data 字段：','Manual v1 · Unix milliseconds, up to 65,536 characters. Switching or regenerating clears input. Fields in data:'],
  rvScope:['无法创建请求，请核对本机路径与版本。','Cannot create request. Check local path and version.'],
  rvJSON:['不是有效的 JSON，请检查格式。','Invalid JSON. Check syntax.'],rvSize:['超过 65,536 字符，未处理。','Over 65,536 characters. Not processed.'],
  rvExpiry:['仅为当时快照，不自动更新。预览未消费审批，不表示审批仍可用。','Point-in-time snapshot, not refreshed. Preview does not consume approval or establish continued validity.'],
  rv_stage:['阶段与证据','Stage evidence'],rv_approval:['审批范围','Approval scope'],rv_incident:['中断对账','Incident reconciliation'],rv_feedback:['反馈影响','Feedback impact'],rv_route:['调度证据检查','Routing evidence check'],
  rvNoAdvice:['不推荐型号：手动数据不能证明实际执行版本或当前授权。这里只检查输入中的风险、目录与样本缺口，不替换指定型号。','No model recommendation. Pasted data cannot establish execution version or current permission. Only risk, catalog and sample gaps are checked. Explicit selections stay unchanged.'],
  rvSteps:['生成请求，交给可信本机会话独立核对根目录与版本。请会话原样保留请求字段，增加 data 对象（对应规则输入），粘回完整 JSON。勿含凭据。不会自动发送或保存。','Generate a request for a trusted local session. Independently check root and version. Preserve request fields, add data with the rule input and paste the full JSON. No credentials. Nothing is sent or saved.'],
  rvMake:['生成新请求并清空旧结果','New request and clear results'],rvInput:['本次数据 JSON','Response JSON'],rvCheck:['预览差异','Preview findings'],
  rvBad:['数据不完整或格式不符，未采纳。请核对规则字段与时间。','Invalid data. Check fields and timestamps.'],rvMismatch:['请求或范围不符，未采纳。','Request or scope mismatch.'],
  rvWarning:['仅反映预览时的输入，未验证来源。无差异也不代表批准、恢复或签收。操作前重新核验；不重派、不调用模型。','Snapshot of unverified inputs. No differences does not imply approval, recovery or sign-off. Recheck before acting. No dispatch or model call.']
})
function routeHint(reason){
  if(reason==='UNVERIFIED_EXECUTION_SOURCE')return 'rvSource'
  if(reason==='RISK_REVIEW')return 'rvRisk'
  if(reason==='INSUFFICIENT_EVIDENCE')return 'rvSamples'
  if(['STALE_CATALOG','INCOMPLETE_CATALOG','INVALID_CATALOG'].includes(reason))return 'rvCatalog'
  if(['EXPLICIT_UNAVAILABLE','NO_LOCAL_ROUTE','UNKNOWN_SELECTION'].includes(reason))return 'rvSelection'
  return 'rvHistory'
}
function ReviewPanel({root,version,t}){
  const h=React.createElement,[mode,select]=React.useState('stage'),[req,set]=React.useState(null)
  const [text,edit]=React.useState(''),[result,show]=React.useState(null)
  const clear=()=>{set(null);edit('');show(null)}
  const fields={stage:'version, baseline, stage, mode, requirements[], risks[], proofs[]',approval:'id, preview, action, root, version, baseline, permission, revision, issuedAt, expiresAt, used, current',incident:'head, plan[], board[], receipts[], runs[], host',feedback:'feedback {id, summary, affects[], owner, reviewAt}, items[], risks[], actor',route:'root, history, complexity, risk, model, effort, provider, catalog, revision'}
  function make(){clear();try{set(reviewRequest(root,version,mode))}catch{show({error:'rvScope'})}}
  function preview(){try{const now=Date.now();show({time:new Date(now).toISOString(),authorized:false,data:reviewSnapshot(req,text,now)})}catch(e){show({error:({MISMATCH:'rvMismatch',SIZE:'rvSize',JSON:'rvJSON'})[e.message]||'rvBad'})}}
  const box={width:'100%',boxSizing:'border-box',display:'block',color:'inherit',background:'var(--dsw-alias-bg-layer-1)',border:'1px solid var(--dsw-alias-border-l2)'}
  return h('details',{style:{overflowWrap:'anywhere'}},h('summary',null,t('rvTitle'),' · ',version),
    h('label',{className:'pm-picker'},t('rvMode'),h('select',{value:mode,onChange:e=>{clear();select(e.target.value)}},reviewModes.map(m=>h('option',{key:m,value:m},t('rv_'+m))))),
    mode==='route'&&h('p',null,t('rvNoAdvice')),h('p',null,t('rvSteps')),h('button',{type:'button',onClick:make},t('rvMake')),
    mode==='route'&&h('code',null,'history: {root, conflicts, groups: [{complexity, actualModel, total, passed, returned, pending, durationSamples, medianMs}]}; catalog: {revision, checkedAt, expiresAt, partial, routes: [{key, efforts}]}'),
    h('p',null,t('rvFormat'),h('code',null,fields[mode])),mode==='approval'&&h('p',null,t('rvExpiry')),
    req&&h('textarea',{style:box,readOnly:true,value:JSON.stringify(req),'aria-label':t('rvMode')}),
    req&&h('label',null,t('rvInput'),h('textarea',{style:box,rows:5,value:text,spellCheck:false,onChange:e=>{show(null);edit(e.target.value)}})),
    req&&h('button',{type:'button',disabled:!text.trim(),onClick:preview},t('rvCheck')),
    h('p',null,t('rvWarning')),result&&h('div',{role:'status'},mode==='route'&&result.data&&h('p',null,t(routeHint(result.data.reason))),result.error?t(result.error):h('pre',{style:{whiteSpace:'pre-wrap'}},JSON.stringify(result,null,2))))
}

// Runs only on request, inside a separate, mounted BoardView in the current page.
Object.assign(boardLabels,{
  stRun:['运行自测','Run self-test'],stStop:['停止自测','Stop test'],stRetry:['重新自测','Run again'],
  stHint:['隔离样例 · 不保存、不上传，不检查视觉效果或真实写入。请保持页面在前台，超时可重试。','Isolated sample · no saves or uploads. Does not test appearance or real writes. Keep this tab active; retry on timeout.'],
  stReview:['评审关联与复议','Review links and reopening'],stRisk:['风险关闭与重开','Risk closure and reopening'],stRestore:['恢复预览与撤回','Restore preview and undo'],
  stFlow:['范围、设计评审与任务证据','Scope, design review and task evidence'],
  stRunning:['运行中','Running'],stPassed:['通过','Passed'],stFailed:['失败','Failed'],stStopped:['已停止','Stopped'],stIdle:['未运行','Not run']
})
const trialGroups=['stReview','stRisk','stRestore','stFlow']
function trialFixture(){
  const version='0.0.0'
  const change={version,base:0,kind:'requirement',item:{id:'PM-16',title:'Trial',priority:'P1',status:'open',expected:'A'}}
  const record={change,board:boardModel.applyChange(boardModel.emptyBoard(version),change),at:'2026-01-01T00:00:00.000Z'}
  return {record,root:'isolated-trial',editable:true,trialCache:new Map(),cacheKey:'sample',
    load:async path=>path==='.product/iterations/v0.0.0/board/000001.json'?JSON.stringify(record):null}
}

// The caller invalidates this run synchronously on stop, retry or unmount.
function scheduleTrial(execute,progress,end,limit=20000){
  const ctrl=new AbortController()
  let start,deadline
  function cancel(){
    ctrl.abort();clearTimeout(start);clearTimeout(deadline)
  }
  function finish(key,code){
    if(ctrl.signal.aborted)return
    cancel();end(key,code)
  }
  deadline=setTimeout(()=>finish('stFailed','timeout'),limit)
  start=setTimeout(async()=>{
    try {
      await execute(ctrl.signal,n=>{if(!ctrl.signal.aborted)progress(n)})
      finish('stPassed')
    } catch(e){finish('stFailed',/^[\w-]{1,30}$/.test(e?.message||'')?e.message:'control')}
  },0)
  return cancel
}

async function trialSteps(root,t,signal,progress){
  const deadline=Date.now()+20000
  const guard=()=>{if(signal.aborted||!root.isConnected||Date.now()>deadline)throw Error('timeout')}
  const tick=async()=>{await new Promise(resolve=>setTimeout(resolve,40));guard()}
  const find=selector=>{guard();return root.querySelector(selector)}
  const expect=async (predicate,code)=>{
    for(let i=0;i<40;i++){guard();if(predicate())return;await tick()}
    throw Error(code)
  }
  const click=async (key,selector='button',prefix='')=>{
    guard()
    const matches=[...root.querySelectorAll(selector)].filter(el=>!el.disabled && el.textContent.trim()===prefix+t(key))
    if(matches.length!==1)throw Error(key)
    matches[0].click();await tick()
  }
  const card=async id=>{
    const summary=find('.wb-card summary')
    if(!summary?.textContent.includes(id))throw Error(id)
    if(!summary.parentElement.open)summary.click()
    await tick()
  }
  const fill=async (key,value)=>{
    const el=find(key==='history'?'select':`form [data-field="${key}"]`)
    if(!el||el.disabled)throw Error(key)
    // Use native controls so the mounted component receives normal input/change events.
    Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el),'value').set.call(el,value)
    el.dispatchEvent(new Event(el.tagName==='SELECT'?'change':'input',{bubbles:true}))
    await tick()
    if(el.value!==value)throw Error(key)
  }
  const count=(key,n)=>expect(()=>find(`[data-stat="${key}"] strong`)?.textContent===String(n),key)
  const stage=async n=>{await click('wbStage');await count('wbDraftCount',n)}
  const reject=async code=>{await click('wbStage');await expect(()=>find('form [role=alert]')?.textContent.includes(code),code)}
  const reset=async()=>{await click('wbDrop');await click('wbConfirm');await count('wbDraftCount',0)}
  await click('wbRequirement','nav button');await card('PM-16');await click('wbStart')
  await fill('id','Q-16');await fill('owner','QA');await stage(1);await count('wbQueue',1)
  await card('Q-16');await click('wbEdit');await fill('status','recorded');await reject('BASIS')
  await fill('basis','checked');await stage(2);await count('wbQueue',0)
  await click('wbRequirement','nav button');await card('PM-16')
  await expect(()=>find('.wb-card .wb-notice')?.textContent.includes('Q-16'),'trace')
  await click('wbEdit');await fill('expected','B');await stage(3);await count('wbQueue',1);await reset()
  guard();progress(1)
  await click('wbRisk','nav button');await click('wbRisk','button','+ '+t('wbNew')+' · ')
  for(const [k,v] of Object.entries({id:'RK-16',title:'Trial',owner:'QA',action:'check',review:'next',status:'closed'}))await fill(k,v)
  await reject('EVIDENCE');await fill('evidence','checked');await stage(1);await count('wbOpenRisks',0)
  await card('RK-16');await click('wbEdit');await fill('level','R4');await reject('STALE_EVIDENCE')
  await fill('status','open');await stage(2);await count('wbOpenRisks',1);await reset()
  guard();progress(2)
  await click('wbHistory','nav button');await fill('history','0')
  await expect(()=>find('.wb-notice p')?.textContent.includes('PM-16'),'diff')
  await click('wbRestore');await count('wbDraftCount',1);await click('wbUndo');await count('wbDraftCount',0)
  await click('wbRequirement','nav button');await card('PM-16')
  await expect(()=>find('header')?.textContent.includes('#1')&&!find('form'),'revision')
  guard();progress(3)
  await click('wbScope','nav button');await click('wbScope','button',t('wbNew')+' · ')
  await fill('scope','C04');await stage(1);await expect(()=>find('.wb-entry')?.textContent==='C04','scope')
  await click('wbDesign','nav button');await click('wbDesign','button','+ '+t('wbNew')+' · ')
  await fill('id','D-16');await fill('requirement','PM-16');await fill('title','Plan');await fill('proposal','A');await stage(2)
  await card('D-16');await click('wbStart');await fill('id','Q-D');await fill('owner','QA')
  await fill('status','recorded');await fill('basis','reviewed');await stage(3);await count('wbQueue',0)
  await click('wbDesign','nav button');await card('D-16');await click('wbEdit');await fill('proposal','B');await stage(4);await count('wbQueue',1)
  await click('wbTask','nav button');await click('wbTask','button','+ '+t('wbNew')+' · ')
  for(const [k,v] of Object.entries({id:'T-16',design:'D-16',title:'Task',owner:'QA',criteria:'B',status:'blocked'}))await fill(k,v)
  await stage(5);await count('wbBlocked',1);await count('wbDone','0/1')
  await card('T-16');await click('wbEdit');await fill('status','done');await reject('EVIDENCE')
  await fill('evidence','B-tested');await stage(6);await count('wbBlocked',0);await count('wbDone','1/1')
  await card('T-16');await click('wbEdit');await fill('criteria','C');await reject('STALE_EVIDENCE');await click('wbCancel')
  await click('wbRequirement','nav button');await card('PM-16')
  await expect(()=>['D-16','Q-D','T-16','B-tested'].every(id=>find('.wb-card .wb-notice')?.textContent.includes(id)),'flow')
  await reset();await count('wbDone','0/0');await count('wbQueue',0)
}

function trialBoundary(){return class TrialBoundary extends React.Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onFailure()}
  render(){return this.state.failed?null:this.props.children}
}}
function BoardSelfTest({t}){
  const h=React.createElement, ref=React.useRef(null),cancel=React.useRef(null)
  const [run,setRun]=React.useState(null)
  const [result,setResult]=React.useState({key:'stIdle',n:0})
  const start=()=>{
    if(run)return
    setResult({key:'stRunning',n:0});setRun({fixture:trialFixture(),t,Boundary:trialBoundary()})
  }
  const end=(key,code='')=>{
    cancel.current?.()
    setRun(null);setResult(prev=>({key,n:key==='stPassed'?trialGroups.length:prev.n,code}))
  }
  React.useEffect(()=>{
    if(!run)return
    const stop=scheduleTrial((signal,progress)=>trialSteps(ref.current,run.t,signal,progress),
      n=>setResult({key:'stRunning',n}),end)
    cancel.current=stop
    return ()=>{stop();cancel.current=null;run.fixture.trialCache.clear()}
  },[run])
  return h('section',{'aria-label':t('stRun')},
    h('div',{className:'wb-tools'},h('button',{type:'button',onClick:run?()=>end('stStopped'):start},t(run?'stStop':result.key==='stIdle'?'stRun':'stRetry')),
      h('strong',{role:'status'},t(result.key),' · ',result.n,'/'+trialGroups.length,run||result.key==='stFailed'?' · '+t(trialGroups[result.n]):'',result.code?' · '+result.code:'')),
    h('small',null,t('stHint')),
    result.key!=='stIdle' && h('ol',null,trialGroups.map((name,i)=>h('li',{key:name},t(name),' · ',t(i<result.n?'stPassed':i===result.n?result.key:'stIdle')))),
    run && h('div',{hidden:true,ref,style:{display:'none'}},h(run.Boundary,{onFailure:()=>end('stFailed','render')},h(BoardView,{...run.fixture,t:run.t}))))
}

// Included in the client factory by build.mjs. Only project data is displayed verbatim.
const labels = {
  browse:['查看迭代','View iteration'], returnTarget:['返回目标版','Back to target'],
  iterationSignoff:['所选版本签收','Selected version acceptance'],
  browsing:['仅切换下方需求与计划，上方仍为项目现状。','Only the requirements and plan below change. The summary stays current.'],
  partialIndex:['版本列表不完整，部分目录未显示。','Some versions are not listed.'],
  indexError:['无法读取版本列表，仍可查看目标计划。','Cannot list versions. The target plan remains available.'],
  noIndex:['未找到版本目录。','No version directories found.'],
  requirements:['需求清单','Requirements'], filter:['搜索编号、需求或验证结果','Search ID, requirement or result'],
  clear:['清空','Clear'], noMatch:['没有匹配的需求，请更换关键词或清空搜索。','No matches. Change or clear your search.'],
  noTable:['未识别到需求表，请核对迭代计划原文。','No recognized requirements table. Check the plan source.'],
  noPlan:['未找到迭代计划，暂无需求可展示。','No iteration plan available.'],
  operation:['前置与操作','Setup and steps'], expected:['预期','Expected'], evidence:['实际与证据','Evidence'],
  conflict:['编号或结果重复，请核对原文','Duplicate ID or result. Check source.'],
  source:['查看计划原文','View plan source'], back:['返回清单','Back to list'], unverified:['未验证','Unverified'],
  raw:['查看原文','View source'], preview:['返回预览','Show preview'],
  title:['产品概览','Product overview'], refresh:['刷新','Refresh'], retry:['重试','Retry'],
  loading:['正在读取研发记录…','Reading project records…'], unknown:['未知','Unknown'],
  empty:['当前目录未初始化。请在产品根目录打开会话。','No records here. Open a session in the product root.'],
  failed:['读取失败，请检查工作目录、文件大小和访问权限。','Read failed. Check folder, document size and permissions.'],
  missing:['未找到此记录','Record not found'], definition:['产品定义','Definition'],
  status:['研发记录','Status'], plan:['迭代计划','Iteration plan'],
  version:['当前版本','Version'], target:['目标版本','Target'], mode:['自主级别','Autonomy'],
  phase:['阶段','Phase'], owner:['负责人','Owner'], work:['在办','In progress'],
  next:['下一步','Next step'], blocker:['阻塞','Blockers'], validation:['技术验证','Verification'],
  signoff:['用户签收','User acceptance'], done:['已完成','Completed'], acceptance:['验收记录','Acceptance notes']
}
const language = i => Object.fromEntries(Object.entries(labels).map(([k,v]) => [k,v[i]]))
const messages = {en:language(1),zh:language(0)}
if (typeof boardLabels!=='undefined') for(const [key,[zh,en]] of Object.entries(boardLabels)) {
  messages.zh[key]=zh; messages.en[key]=en
}

function parseStatus(text) {
  const fields = new Map()
  let fence = ''
  for (const line of text.split(/\r?\n/)) {
    const marker = line.trim().match(/^(`{3,}|~{3,})/)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && marker === line.trim()) fence = ''
      continue
    }
    if (marker) { fence = marker; continue }
    if (/^(?: {4}|\t)/.test(line)) continue
    const pair = line.trim().replace(/^[-*+]\s+/, '').replace(/\*\*/g,'').match(/^([^：:]{1,20})[：:]\s*(.+)$/)
    if (pair) {
      const key = pair[1].trim()
      fields.set(key,fields.has(key) ? undefined : pair[2].trim())
    }
  }
  const result = Object.fromEntries(Object.entries(labels).map(([key,[zh]])=>[key,fields.get(zh)]))
  result.phase ||= fields.get('当前阶段')
  result.acceptance ||= fields.get('验收')
  result.work ||= fields.get('在办任务')
  const parts = result.version?.match(/^([^；;]+)[；;]\s*目标(?:版本)?[：:]\s*(.+)$/)
  if (parts) { result.version=parts[1]; result.target ||= parts[2] }
  return result
}

function versionOf(value) {
  return value?.match(/^v?(\d+\.\d+\.\d+)(?:$|[（(\s])/i)?.[1]
}

function versions(listing,target) {
  const names = new Set(target ? [target] : [])
  for (const entry of listing?.entries || []) {
    if (entry.type==='directory' && /^v\d+\.\d+\.\d+$/.test(entry.name) && entry.name.length<=80) names.add(entry.name.slice(1))
  }
  return [...names].sort((a,b)=>b.localeCompare(a,'en',{numeric:true}))
}

async function snapshot(read) {
  const [definition,status] = await Promise.all(['PRODUCT.md','STATUS.md'].map(f=>read('.product/'+f)))
  if (definition == null && status == null) return {state:'empty'}
  const fields = parseStatus(status || '')
  const name = definition?.match(/^#\s+(.+)$/m)?.[1]
  const v = versionOf(fields.target || fields.version)
  let plan = null
  if (v) {
    try { plan = await read(`.product/iterations/v${v}/PLAN.md`) }
    catch (error) { return {state:'ready',name,fields,definition,status,planError:true,diagnostic:error?.diagnostic} }
  }
  return {state:'ready',name,fields,definition,status,plan}
}

// A bounded Markdown subset for local records. Never interpret HTML, URLs or images.
function recordBlocks(text) {
  const lines = text.split(/\r?\n/)
  const cells = line => line.trim().replace(/^\||\|$/g,'').split('|').map(s=>s.trim())
  const blocks = []
  for (let i=0;i<lines.length;) {
    const line = lines[i++]
    if (!line.trim()) continue
    const fence = line.trim().match(/^(`{3,}|~{3,})/)?.[1]
    const header = line.match(/^(#{1,6})\s+(.+)/)
    const item = line.match(/^\s*([-*+]|\d+\.)\s+(.+)/)
    if (fence) {
      const start = i
      while (i<lines.length && !(lines[i].trim().startsWith(fence) && /^(`+|~+)$/.test(lines[i].trim()))) i++
      blocks.push({type:'pre',text:lines.slice(start,i++).join('\n')})
    } else if (header) {
      blocks.push({type:'h'+Math.min(6,header[1].length+2),text:header[2]})
    } else if (line.includes('|') && lines[i]?.includes('|') && cells(lines[i]).every(v=>/^:?-{3,}:?$/.test(v)) && cells(line).length===cells(lines[i]).length) {
      const rows = [cells(line)]
      i++
      while (lines[i]?.includes('|')) rows.push(cells(lines[i++]))
      blocks.push({type:'table',rows})
    } else if (item) {
      const type = item[1].endsWith('.') ? 'ol' : 'ul'
      if (blocks.at(-1)?.type!==type) blocks.push({type,items:[]})
      blocks.at(-1).items.push(item[2])
    } else blocks.push({type:'p',text:line})
  }
  return blocks
}

function requirements(text) {
  const stories = [], ids = new Set(), duplicates = new Set(), results = new Map()
  for (const {rows} of recordBlocks(text)) {
    if (!rows) continue
    const [columns,...body] = rows
    const col = name => columns.indexOf(name)
    if (col('编号')<0) continue
    const story = col('前置与操作')>=0 && col('预期')>=0
    const result = col('结论')>=0 && col('实际与证据')>=0
    if (!story && !result) continue
    for (const row of body) {
      if (row.length!==columns.length) continue
      const match = row[col('编号')].match(/^([A-Za-z][A-Za-z0-9_-]*-\d+)(?:\s+(.+))?$/)
      if (!match) continue
      const id = match[1].toUpperCase()
      if (story) {
        if (ids.has(id)) duplicates.add(id)
        ids.add(id)
        stories.push({id,title:match[2]||'',operation:row[col('前置与操作')],expected:row[col('预期')]})
      }
      if (result) {
        if (results.has(id)) duplicates.add(id)
        results.set(id,{conclusion:row[col('结论')],evidence:row[col('实际与证据')]})
      }
    }
  }
  return stories.map(item=>duplicates.has(item.id) ? {...item,conflict:true} : {...item,...results.get(item.id)})
}

function filterRequirements(items,query) {
  const term = query.trim().toLowerCase()
  if (/^[a-z][a-z0-9_-]*-\d+$/.test(term)) return items.filter(item=>item.id.toLowerCase()===term)
  return items.filter(item=>Object.values(item).some(v=>typeof v==='string' && v.toLowerCase().includes(term)))
}

function RequirementList({plan,t,version}) {
  const h = React.createElement
  const [query,setQuery] = React.useState('')
  const [raw,setRaw] = React.useState(false)
  const items = React.useMemo(()=>requirements(plan||''),[plan])
  const visible = filterRequirements(items,query)
  const title = [t('requirements'),version].filter(Boolean).join(' · ')
  return h('section',{className:'pm-req','aria-label':title},
    h('header',null,h('h3',null,title,' ',h('span',{'aria-live':'polite'},`${visible.length}/${items.length}`)),
      plan!=null && h('button',{type:'button',onClick:()=>setRaw(!raw)},t(raw?'back':'source'))),
    raw ? h('pre',null,plan) : !items.length ? h('p',null,t(plan==null?'noPlan':'noTable')) :
    h(React.Fragment,null,
      h('div',{className:'pm-search'},h('input',{type:'search',value:query,'aria-label':t('filter'),placeholder:t('filter'),onChange:e=>setQuery(e.target.value)}),
        h('button',{type:'button',disabled:!query,onClick:()=>setQuery('')},t('clear'))),
      !visible.length && h('p',{role:'status'},t('noMatch')),
      visible.map(item=>h('details',{key:item.conflict?`${item.id}:${items.indexOf(item)}`:item.id},
        h('summary',null,item.id,' ',item.title,' · ',h('span',null,t('validation'),' · ',item.conflict?t('conflict'):item.conclusion||t('unverified'))),
        ['operation','expected','evidence'].map(key=>h('div',{className:'pm-row',key},h('small',null,t(key)),h('span',null,item[key]||t('unknown'))))))))
}

function RecordView({text,t}) {
  const h = React.createElement
  const [raw,setRaw] = React.useState(false)
  const inline = value => value.split(/(`[^`]+`|\*\*[^*]+\*\*)/g).map((part,k)=>k%2===0 ? part :
    part.startsWith('`') ? h('code',{key:k},part.slice(1,-1)) : h('strong',{key:k},part.slice(2,-2)))
  function block({type,text,rows,items},key) {
    if (items) return h(type,{key},items.map((item,i)=>h('li',{key:i},inline(item))))
    if (!rows) return h(type,{key},type==='pre'?text:inline(text))
    const row = (values,i) => h('tr',{key:i},values.map((value,k)=>h(i?'td':'th',{key:k},inline(value))))
    return h('div',{className:'pm-scroll',key,tabIndex:0},h('table',null,
      h('thead',null,row(rows[0],0)),h('tbody',null,rows.slice(1).map((r,i)=>row(r,i+1)))))
  }
  return h('div',{className:'pm-doc'},
    h('button',{type:'button',onClick:()=>setRaw(!raw)},t(raw?'preview':'raw')),
    raw ? h('pre',null,text) : recordBlocks(text).map(block))
}

function IterationPlan({version,initial,load,t}) {
  const h = React.createElement
  const [result,setResult] = React.useState(initial)
  const [attempt,retry] = React.useState(0)
  const [open,setOpen] = React.useState(false)
  React.useEffect(()=>{
    if (!version || (initial && !attempt)) return
    const controller = new AbortController()
    const finish = value=>{if (!controller.signal.aborted) setResult(value)}
    load(`.product/iterations/v${version}/PLAN.md`,controller.signal).then(
      plan=>finish({plan}),error=>finish({planError:true,diagnostic:error?.diagnostic}))
    return ()=>controller.abort()
  },[version,attempt,initial,load])
  if (!result) return h('p',{role:'status'},t('loading'))
  if (result.planError) return h('div',{role:'alert'},t('plan')+' · '+t('failed'),h('small',null,result.diagnostic),
    h('button',{type:'button',onClick:()=>{setResult(null);retry(i=>i+1)}},t('retry')))
  const {plan} = result
  return h(React.Fragment,null,
    h('div',{className:'pm-row',role:'status'},h('small',null,t('qPlanNote')),h('span',null,qualityDisplayNote(plan||'',version)||t('unknown'))),
    h(RequirementList,{plan,t,version}),
    plan!=null && h('details',{onToggle:e=>setOpen(e.currentTarget.open)},h('summary',null,t('plan'),' · ',version),open && h(RecordView,{text:plan,t})))
}

function Iterations({ctx,sessionId,cwd,hostId,data,t}) {
  const h = React.createElement
  const current = versionOf(data.fields.version)
  const target = versionOf(data.fields.target||data.fields.version)
  const [selected,select] = React.useState(target||'')
  const [index,setIndex] = React.useState(null)
  const [attempt,retry] = React.useState(0)
  const readSelected = React.useCallback((path,signal)=>readProduct(ctx,sessionId,{path:cwd,hostId,signal},path),[ctx,sessionId,cwd,hostId])
  const load = React.useMemo(()=>hostId?readSelected:qualityPlanLoader(readSelected,selected,selected===target?data.plan:undefined),[readSelected,hostId,selected,target,data.plan])
  React.useEffect(()=>{
    const controller = new AbortController()
    const finish = value=>{if (!controller.signal.aborted) setIndex(value)}
    load('.product/iterations',controller.signal).then(listing=>finish({listing}),()=>finish({failed:true}))
    return ()=>controller.abort()
  },[load,attempt])
  const choices = versions(index?.listing,target)
  const notice = !index ? 'loading' : index.failed ? 'indexError' : index.listing?.truncated ? 'partialIndex' : !versions(index.listing).length ? 'noIndex' : null
  return h('section',{className:'pm-iterations','aria-label':t('browse')},
    h('div',{className:'pm-picker'},h('label',null,t('browse'),
      h('select',{value:selected,disabled:!choices.length,onChange:e=>select(e.target.value)},
        !target && h('option',{value:''},t('unknown')),
        choices.map(v=>h('option',{key:v,value:v},[v,v===target&&t('target'),v===current&&t('version')].filter(Boolean).join(' · '))))),
      target && selected!==target && h('button',{type:'button',onClick:()=>select(target)},t('returnTarget'))),
    notice && h('small',{role:'status'},t(notice),index?.failed && h('button',{type:'button',onClick:()=>{setIndex(null);retry(i=>i+1)}},t('retry'))),
    selected && selected!==target && h('small',null,t('browsing')),
    !hostId && data.definition && h(MigrationPanel,{key:JSON.stringify([sessionId,cwd]),root:cwd,t}),
    !hostId && data.definition && selected && h(ReviewPanel,{key:JSON.stringify(['review',sessionId,cwd,selected]),root:cwd,version:selected,t}),
    selected && h(Workbench,{key:`board:${selected}`,version:selected,root:cwd,load,t,ctx,sessionId,localQuality:!hostId,
      editable:selected===boardModel.boardTarget(data.status||'') && !!data.definition && !!data.plan && !hostId,
      cacheKey:JSON.stringify([sessionId,hostId,cwd,selected]),plan:selected===target?data.plan:null}),
    h(IterationPlan,{key:selected,version:selected,initial:!selected||selected===target?data:null,load,t}))
}

function Overview({ctx,sessionId,cwd,hostId}) {
  const h = React.createElement
  const t = ctx.locale.bind('productDashboard')
  const [tick,reload] = React.useState(0)
  const [data,setData] = React.useState(null)
  const [open,setOpen] = React.useState({})
  React.useEffect(()=>{
    let live = true
    const controller = new AbortController()
    const load = file => readProduct(ctx,sessionId,{path:cwd,hostId,signal:controller.signal},file)
    snapshot(load).then(value=>{if(live) setData(value)},error=>{if(live) setData({state:'failed',diagnostic:error?.diagnostic})})
    return ()=>{live=false;controller.abort()}
  },[ctx,sessionId,cwd,hostId,tick])
  const state = data?.state || 'loading'
  const field = key => data.fields[key] || t('unknown')
  const tile = key => h('div',{key},h('small',null,t(key)),h('strong',null,field(key)))
  const row = key => h('div',{key,className:'pm-row'},h('small',null,t(key)),h('span',null,field(key)))
  const document = key => h('details',{key,open:!!open[key],onToggle:event=>{
    const visible = event.currentTarget.open
    setOpen(old=>!!old[key]===visible ? old : {...old,[key]:visible})
  }},h('summary',null,t(key)),open[key] && (
    data[key] == null ? h('p',null,t('missing')) : h(RecordView,{text:data[key],t})))
  const diagnostic = data?.diagnostic && h('small',null,data.diagnostic)
  return h('section',{className:'pm-workbench','aria-label':t('title')},
    h('style',null,`
.pm-workbench{height:100%;min-height:0;overflow:auto;color:var(--dsw-alias-label-primary);font-size:14px;line-height:1.6;overflow-wrap:anywhere}
.pm-workbench article{max-width:780px;margin:auto;padding:clamp(14px,4%,36px)}
.pm-workbench header{display:flex;justify-content:space-between;align-items:center;gap:8px;margin-bottom:8px}
.pm-workbench button,.pm-workbench summary{cursor:pointer;color:inherit;font:inherit}
.pm-workbench button{background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:4px 14px}
.pm-workbench button:hover,.pm-workbench summary:hover{color:var(--dsw-alias-brand-primary)}
.pm-workbench small{font-size:13px;color:var(--dsw-alias-label-secondary);display:block}
.pm-workbench h2{font-size:22px;line-height:1.3;margin:18px 0}
.pm-workbench .pm-grid{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(135px,100%),1fr));gap:16px;padding:16px;background:var(--dsw-alias-bg-layer-1);border-radius:12px}
.pm-workbench .pm-next{padding:0 14px;border-inline-start:3px solid var(--dsw-alias-brand-primary);margin:22px 0}
.pm-workbench .pm-row{display:grid;grid-template-columns:28% 1fr;gap:10px;padding:10px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.pm-workbench summary{padding:12px 0;font-weight:600}
.pm-iterations{margin-top:24px}
.pm-picker,.pm-picker label{display:flex;align-items:center;gap:10px;flex-wrap:wrap;max-width:100%;font-weight:600}
.pm-picker select{max-width:100%;min-width:0;font:inherit;color:inherit;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);border-radius:8px;padding:6px 10px}
.pm-iterations>small{margin-block:8px}
.pm-req{margin:22px 0;border-bottom:1px solid var(--dsw-alias-border-l1)}
.pm-req header,.pm-search{display:flex;gap:8px;flex-wrap:wrap}
.pm-req h3{font-size:17px;font-weight:600;margin:0}
.pm-req h3 span,.pm-req summary span{font-size:13px;color:var(--dsw-alias-label-secondary);font-weight:400}
.pm-search input{flex:1 1 160px;min-width:0;border:1px solid var(--dsw-alias-border-l2);padding:6px 10px;border-radius:8px;background:var(--dsw-alias-bg-layer-1);font:inherit;color:inherit}
.pm-search button:disabled{opacity:.55;cursor:default}
.pm-req details{border-top:1px solid var(--dsw-alias-border-l1);margin-top:6px}
.pm-req details[open]{padding-bottom:12px}
.pm-doc{line-height:1.75;padding-block:4px 20px}
.pm-doc :is(h3,h4,h5,h6){font-weight:650;line-height:1.4;margin:1.2em 0 .6em}
.pm-doc h3{font-size:19px}.pm-doc h4{font-size:16px}
.pm-doc p,.pm-doc pre{margin:10px 0}
.pm-doc ul,.pm-doc ol{padding-inline-start:24px;list-style:disc outside}
.pm-doc ol{list-style-type:decimal}.pm-doc li{margin:5px 0}
.pm-doc code,.pm-workbench .pm-doc pre{font-family:monospace;font-size:13px}
.pm-doc code{background:var(--dsw-alias-bg-layer-1);border-radius:4px;padding:2px 4px}
.pm-scroll{overflow-x:auto;margin-block:12px}
.pm-doc table{border-collapse:collapse;width:100%;font-size:13px;line-height:1.65}
.pm-doc th,.pm-doc td{text-align:start;vertical-align:top;min-width:6em;padding:10px;border:1px solid var(--dsw-alias-border-l2)}
.pm-doc th{background:var(--dsw-alias-bg-layer-1);font-weight:600}
.pm-workbench pre{white-space:pre-wrap;overflow-wrap:anywhere;font:inherit;background:var(--dsw-alias-bg-layer-1);padding:14px;border-radius:10px;margin:0}
`),
    h('article',null,
      h('header',null,h('b',null,t('title')),h('button',{type:'button',disabled:!data,onClick:()=>{setData(null);reload(i=>i+1)}},t(state==='failed'?'retry':'refresh'))),
      h('small',null,hostId ? hostId+' · '+cwd : cwd),
      state!=='ready' ? h('p',{role:'status'},t(state),diagnostic,!data && h('progress',{'aria-label':t('loading')})) :
      h(React.Fragment,null,
        h('h2',null,data.name || t('unknown')),
        h('div',{className:'pm-grid'},['version','target','phase','mode'].map(tile)),
        h('div',{className:'pm-next'},tile('next')),
        ['owner','work','blocker','validation','signoff'].map(row),
        h('details',null,h('summary',null,t('done')+' · '+t('acceptance')),['done','acceptance'].map(row)),
        h(Iterations,{ctx,sessionId,cwd,hostId,data,t}),
        ['definition','status'].map(document))))
}

    return {
      inject: ['slots', 'locale', 'remote', 'remote:workspaceFiles'],
      apply(ctx) {
        ctx.inject(['remote','remote:session'], scope => {
          sessionScopes.set(ctx,scope);
          return ()=>{if(sessionScopes.get(ctx)===scope)sessionScopes.delete(ctx)};
        });
        // Optional: environments without these namespaces still get the rest of the board.
        ctx.inject(['remote','remote:settings','remote:models'], scope => {
          modelScopes.set(ctx,scope);
          return ()=>{if(modelScopes.get(ctx)===scope)modelScopes.delete(ctx)};
        });
        ctx.effect(() => ctx.locale.register('productDashboard', messages));
        const translate = ctx.locale.bind('productDashboard');
        function ProductView({sessionId, useSession, useProjection}) {
          const initial = useSession(state => state.cwd);
          const projected = useProjection('workingDirectory');
          const host = useProjection('workingDirectoryHost');
          const hostId = host?.id;
          const cwd = hostId ? host.cwd : typeof projected === 'string' ? projected : initial;
          React.useSyncExternalStore(fn => ctx.locale.subscribe(fn), () => ctx.locale.getSnapshot());
          if (!cwd) return React.createElement('progress', {'aria-label': translate('title')});
          return React.createElement(Overview, {key: JSON.stringify([sessionId, hostId, cwd]), ctx, sessionId, cwd, hostId});
        }
        ctx.slots.inject('conversation.view', () => ctx.slots.register({
          name: 'conversation.view', id: 'product-dashboard', order: 20,
          label: () => translate('title'),
        }, ProductView));
      },
    };
  },
});
