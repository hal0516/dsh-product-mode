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
