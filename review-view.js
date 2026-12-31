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
