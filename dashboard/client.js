// Generated from mount.js, board.js, reader.js, workbench.js, selftest.js and overview.js by build.mjs.
window.__ModuleLoader__.load({
  id: '@local/product-dashboard',
  factory(require) {
    const React = require('react');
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
// cwd comes exclusively from the selected Session, never from product text.
async function readProduct(ctx, sessionId, cwd, relativePath) {
  const root = typeof cwd === 'string' ? cwd : cwd?.path
  const listing = relativePath === '.product/iterations' || /^\.product\/iterations\/v\d+\.\d+\.\d+\/board$/.test(relativePath)
  const allowed = /^\.product\/(?:(?:PRODUCT|STATUS|RISKS|QUALITY|ROADMAP|DECISIONS)\.md|iterations\/v\d+\.\d+\.\d+\/(?:PLAN\.md|board\/\d{6}\.json))$/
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

function BoardView({record,t,load,cacheKey,editable,plan,root,trialCache}) {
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
.pm-board :is(input,select,textarea){width:100%;min-width:0;box-sizing:border-box;font:inherit;color:inherit;background:var(--dsw-alias-bg-layer-1);border:1px solid var(--dsw-alias-border-l2);padding:8px;border-radius:8px;resize:vertical}
.pm-board :is(input,select,textarea,button):focus-visible{outline:2px solid var(--dsw-alias-brand-primary);outline-offset:2px}
.pm-board pre{max-height:360px;overflow:auto;font:13px/1.6 monospace}
.pm-board .wb-card{margin:10px 0;border-top:1px solid var(--dsw-alias-border-l2)}
.wb-card summary small{display:inline;font-weight:400;margin-inline-end:8px}
.wb-entry{white-space:pre-wrap;margin:8px 0}
.wb-notice{padding-inline-start:12px;border-inline-start:3px solid var(--dsw-alias-brand-primary);margin-top:16px}
`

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
    h('div',{className:'pm-row',role:'status'},h('small',null,t('iterationSignoff')),h('span',null,parseStatus(plan||'').signoff||t('unknown'))),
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
  const load = React.useCallback((path,signal)=>readProduct(ctx,sessionId,{path:cwd,hostId,signal},path),[ctx,sessionId,cwd,hostId])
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
    selected && h(Workbench,{key:`board:${selected}`,version:selected,root:cwd,load,t,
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
