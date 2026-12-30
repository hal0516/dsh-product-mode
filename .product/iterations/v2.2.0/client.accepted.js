// Generated from mount.js, reader.js and overview.js by build.mjs.
window.__ModuleLoader__.load({
  id: '@local/product-dashboard',
  factory(require) {
    const React = require('react');
    // cwd comes exclusively from the selected Session, never from product text.
async function readProduct(ctx, sessionId, cwd, relativePath) {
  const root = typeof cwd === 'string' ? cwd : cwd?.path
  const listing = relativePath === '.product/iterations'
  const allowed = /^\.product\/(?:PRODUCT\.md|STATUS\.md|iterations\/v\d+\.\d+\.\d+\/PLAN\.md)$/
  if (!sessionId || !root || !/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(root) ||
      root.includes('\0') || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(root) ||
      typeof relativePath !== 'string' || (!listing && !allowed.test(relativePath))) {
    throw new Error('invalid-product-location')
  }
  const sep = root.startsWith('/') ? '/' : '\\'
  const location = path => cwd.hostId ? {path, hostId: cwd.hostId} : {path}
  const api = ctx.remote.workspaceFiles
  const parts = relativePath.split('/')
  const file = listing ? 'iterations' : parts.pop()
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
        ['owner','work','blocker','done','validation','signoff','acceptance'].map(row),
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
