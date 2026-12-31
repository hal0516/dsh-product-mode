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
