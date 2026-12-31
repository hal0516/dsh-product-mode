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

function BoardView({record,t,load,cacheKey,editable,plan,root,trialCache,ctx,sessionId}) {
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
