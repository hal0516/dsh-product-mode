// Node only. Normalize a trusted runner's output for review. This does not authenticate it.
const {createHash}=require('node:crypto')
function qualityEvidence(report,{rootHash,version,digest,actor,baseline,offset=0,head,after}){
  const hash=v=>typeof v==='string'&&/^[a-f0-9]{64}$/.test(v)
  const check=(ok,code)=>{if(!ok)throw Error(code)}
  const {runId,baseline:source,cases,counts,complete,summaries,status,exitCode,signal}=report||{}
  check(hash(rootHash)&&hash(digest)&&source?.root===rootHash&&source.version===version&&source.digest===digest,'SCOPE')
  const {digest:stored,...data}=source
  check(createHash('sha256').update(JSON.stringify(data)).digest('hex')===stored,'DIGEST')
  const {startedAt,endedAt}=report
  const iso=v=>typeof v==='string'&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v
  check(iso(startedAt)&&iso(endedAt)&&Date.parse(startedAt)<=Date.parse(endedAt)&&Date.parse(endedAt)<=Date.now(),'TIME')
  if(head!==undefined){
    check(hash(head)&&source.binding?.head===head&&source.binding.project===baseline&&source.binding.actor===actor,'BINDING')
    check(iso(after)&&Date.parse(startedAt)>Date.parse(after),'STALE_RUN')
  }
  check(hash(baseline)&&Number.isSafeInteger(offset)&&offset>=0&&typeof actor==='string'&&/^[A-Za-z0-9][A-Za-z0-9._:-]{0,127}$/.test(actor),'CONTEXT')
  check(typeof runId==='string'&&/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(runId),'RUN')
  check(complete===true&&signal===null&&Array.isArray(cases)&&cases.length>0&&cases.length+offset<=2000&&cases.length===counts?.tests,'INCOMPLETE')
  check(Array.isArray(source.scope)&&source.scope.length>0&&source.scope.length<=32&&Array.isArray(summaries)&&summaries.length===source.scope.length,'FILES')
  const ids=new Set(),files=new Set()
  for(const item of source.scope){
    check(hash(item?.id)&&hash(item.sha256)&&!files.has(item.id),'FILES');files.add(item.id)
  }
  const tally=(rows,c)=>{
    check(rows.length&&rows.length===c?.tests&&c.cancelled===0,'COUNT')
    for(const [label,field] of [['pass','passed'],['fail','failed'],['skip','skipped'],['todo','todo']]){
      check(rows.filter(r=>r.status===label).length===c[field],'COUNT')
    }
  }
  const events=cases.map((row,i)=>{
    check(hash(row?.id)&&!ids.has(row.id)&&files.has(row.file)&&['pass','fail','skip','todo'].includes(row.status),'CASE')
    ids.add(row.id)
    return {seq:offset+i+1,kind:'test',version,baseline,actor,evidence:source.digest,case:row.id,startedAt,endedAt,exitCode,
      run:runId+':'+row.id,result:row.status==='todo'?'skip':row.status}
  })
  for(const summary of summaries){
    check(files.delete(summary.file),'FILES')
    tally(cases.filter(c=>c.file===summary.file),summary.counts)
  }
  tally(cases,counts)
  const expected=counts.failed?'failed':counts.skipped||counts.todo?'skipped':'passed'
  check(status===expected&&exitCode===(expected==='failed'?1:0),'STATUS')
  return events
}
if(typeof module!=='undefined')module.exports={qualityEvidence}
