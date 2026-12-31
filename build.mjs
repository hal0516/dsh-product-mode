import {readFileSync, writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
const read = name => readFileSync(new URL(name,import.meta.url),'utf8')
const model = `const boardModel = (()=>{const module={exports:{}};\n${read('board.js')}\nreturn module.exports})()`
const dispatch = `const dispatchModel = (()=>{const module={exports:{}};\n${read('dispatch.js')}\nreturn module.exports})()`
const runs = `const runModel=(()=>{\n${read('team-run.mjs').replace(/^export function /gm,'function ')}\nreturn {ledger,observe}})()`
export function compose({candidate=false}={}){
  if(![false,true,'2.5.0'].includes(candidate))throw Error('UNKNOWN_CANDIDATE')
  let reader=read('reader.js'),workbench=read('workbench.js'),overview=read('overview.js')
  const panels=[]
  if(candidate){
    const anchor="    h('small',null,t(steps.length&&!stale?'wbDraftView':'wbStatsHint')),"
    if(workbench.split(anchor).length!==2||reader.split('board|dispatch-local').length!==3)throw Error('CANDIDATE_ANCHOR')
    reader=reader.replaceAll('board|dispatch-local','board|quality-local|dispatch-local')
      .replace("relativePath.includes('/dispatch-local/')","(relativePath.includes('/dispatch-local/')||relativePath.includes('/quality-local'))")
    overview=overview.replace('root:cwd,load,t,ctx,sessionId,','root:cwd,load,t,ctx,sessionId,localQuality:!hostId,')
    const note="t('iterationSignoff')),h('span',null,parseStatus(plan||'').signoff"
    if(overview.split(note).length!==2)throw Error('SIGNOFF_ANCHOR')
    overview=overview.replace(note,"t('qPlanNote')),h('span',null,qualityDisplayNote(plan||'',version)")
    const loadAnchor='  const load = React.useCallback((path,signal)=>readProduct(ctx,sessionId,{path:cwd,hostId,signal},path),[ctx,sessionId,cwd,hostId])'
    if(overview.split(loadAnchor).length!==2)throw Error('PLAN_LOADER_ANCHOR')
    overview=overview.replace(loadAnchor,`  const readSelected = React.useCallback((path,signal)=>readProduct(ctx,sessionId,{path:cwd,hostId,signal},path),[ctx,sessionId,cwd,hostId])
  const load = React.useMemo(()=>hostId?readSelected:qualityPlanLoader(readSelected,selected,selected===target?data.plan:undefined),[readSelected,hostId,selected,target,data.plan])`)
    const migrate="    selected && h(Workbench,"
    if(overview.split(migrate).length!==2)throw Error('MIGRATION_ANCHOR')
    workbench=workbench.replace('trialCache,ctx,sessionId})','trialCache,ctx,sessionId,localQuality})')
    if(!overview.includes('localQuality:!hostId')||!workbench.includes('sessionId,localQuality})')||!reader.includes("relativePath.includes('/quality-local')"))throw Error('LOCAL_GUARD')
    workbench=workbench.replace(anchor,`    localQuality && !trialCache && h(QualityPanel,{key:'quality:'+cacheKey,version:base.version,root,load,t,editable,busy:!!(draft||editor||stale)}),\n${anchor}`)
    panels.push(...['quality.js','quality-history.js','quality-stats.js','quality-reader.js','quality-view.js'].map(read))
    if(candidate===true){
    panels.push(read('migration-view.js'))
    overview=overview.replace(migrate,`    !hostId && data.definition && h(MigrationPanel,{key:JSON.stringify([sessionId,cwd]),root:cwd,t}),\n${migrate}`)
    overview=overview.replace(migrate,`    !hostId && data.definition && selected && h(ReviewPanel,{key:JSON.stringify(['review',sessionId,cwd,selected]),root:cwd,version:selected,t}),\n${migrate}`)
    panels.push(`const reviewRules=(()=>{const module={exports:{}};\n${read('v27-rules.js').replace(/^export function /gm,'function ')}\n${read('route-advice.js')}\nreturn {stageGate,approvalCheck,reconcile,feedbackReopen,routeDiagnostics}})()`,read('review-view.js'))
    }
  }
  const output=read('mount.js').replace('/*OVERVIEW*/',()=>[model,dispatch,runs,reader,read('run-reader.js'),workbench,read('team-view.js'),read('monitor.js'),...panels,read('selftest.js'),overview].join('\n'))
  new Script(output)
  return output
}
if(import.meta.main){
  if(process.argv.length!==2)throw Error('No arguments. Use compose({candidate:true}) for in-memory validation.')
  writeFileSync(new URL('dashboard/client.js',import.meta.url),compose({candidate:true}))
}
