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
