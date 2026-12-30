// Runs only on request, inside a separate, mounted BoardView in the current page.
Object.assign(boardLabels,{
  stRun:['运行自测','Run self-test'],stStop:['停止自测','Stop test'],stRetry:['重新自测','Run again'],
  stHint:['隔离样例 · 不保存、不上传，不检查视觉效果或真实写入。请保持页面在前台，超时可重试。','Isolated sample · no saves or uploads. Does not test appearance or real writes. Keep this tab active; retry on timeout.'],
  stReview:['评审关联与复议','Review links and reopening'],stRisk:['风险关闭与重开','Risk closure and reopening'],stRestore:['恢复预览与撤回','Restore preview and undo'],
  stRunning:['运行中','Running'],stPassed:['通过','Passed'],stFailed:['失败','Failed'],stStopped:['已停止','Stopped'],stIdle:['未运行','Not run']
})
const trialGroups=['stReview','stRisk','stRestore']
function trialFixture(){
  const version='0.0.0'
  const change={version,base:0,kind:'requirement',item:{id:'PM-16',title:'Trial',priority:'P1',status:'open',expected:'A'}}
  const record={change,board:boardModel.applyChange(boardModel.emptyBoard(version),change),at:'2026-01-01T00:00:00.000Z'}
  return {record,root:'isolated-trial',editable:true,trialCache:new Map(),cacheKey:'sample',
    load:async path=>path==='.product/iterations/v0.0.0/board/000001.json'?JSON.stringify(record):null}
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
  await card('RK-16');await click('wbEdit');await fill('status','open');await stage(2);await count('wbOpenRisks',1);await reset()
  guard();progress(2)
  await click('wbHistory','nav button');await fill('history','0')
  await expect(()=>find('.wb-notice p')?.textContent.includes('PM-16'),'diff')
  await click('wbRestore');await count('wbDraftCount',1);await click('wbUndo');await count('wbDraftCount',0)
  await click('wbRequirement','nav button');await card('PM-16')
  await expect(()=>find('header')?.textContent.includes('#1')&&!find('form'),'revision')
}

function trialBoundary(){return class TrialBoundary extends React.Component {
  state={failed:false}
  static getDerivedStateFromError(){return {failed:true}}
  componentDidCatch(){this.props.onFailure()}
  render(){return this.state.failed?null:this.props.children}
}}
function BoardSelfTest({t}){
  const h=React.createElement, ref=React.useRef(null)
  const [run,setRun]=React.useState(null)
  const [result,setResult]=React.useState({key:'stIdle',n:0})
  const start=()=>{
    if(run)return
    setResult({key:'stRunning',n:0});setRun({fixture:trialFixture(),t,Boundary:trialBoundary()})
  }
  const end=(key,code='')=>{
    setRun(null);setResult(prev=>({key,n:key==='stPassed'?trialGroups.length:prev.n,code}))
  }
  React.useEffect(()=>{
    if(!run)return
    const ctrl=new AbortController()
    const timer=setTimeout(()=>{
      trialSteps(ref.current,run.t,ctrl.signal,n=>setResult({key:'stRunning',n})).then(
        ()=>{if(!ctrl.signal.aborted)end('stPassed')},
        e=>{if(!ctrl.signal.aborted)end('stFailed',/^[\w-]{1,30}$/.test(e.message)?e.message:'control')})
    },0)
    return ()=>{ctrl.abort();clearTimeout(timer);run.fixture.trialCache.clear()}
  },[run])
  return h('section',{'aria-label':t('stRun')},
    h('div',{className:'wb-tools'},h('button',{type:'button',onClick:run?()=>end('stStopped'):start},t(run?'stStop':result.key==='stIdle'?'stRun':'stRetry')),
      h('strong',{role:'status'},t(result.key),' · ',result.n,'/3',run||result.key==='stFailed'?' · '+t(trialGroups[result.n]):'',result.code?' · '+result.code:'')),
    h('small',null,t('stHint')),
    result.key!=='stIdle' && h('ol',null,trialGroups.map((name,i)=>h('li',{key:name},t(name),' · ',t(i<result.n?'stPassed':i===result.n?result.key:'stIdle')))),
    run && h('div',{hidden:true,ref,style:{display:'none'}},h(run.Boundary,{onFailure:()=>end('stFailed','render')},h(BoardView,{...run.fixture,t:run.t}))))
}
