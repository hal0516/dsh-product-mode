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
