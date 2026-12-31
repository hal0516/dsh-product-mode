// Conservative subset of the iteration format. No silent row skipping.
function planIds(plan){
  const check=(ok,code)=>{if(!ok)throw Error(code)}
  const lines=plan.split(/\r?\n/).map(line=>line.trim())
  const cells=line=>line.replace(/^\|/,'').replace(/\|$/,'').split('|').map(c=>c.trim())
  const ids=new Set(),results=new Set()
  let tables=0,section=null
  for(let i=0;i<lines.length;i++){
    const line=lines[i]
    if(!line){section=null;continue}
    // Permit plain text diagrams only. Never hide a possible table in a fence.
    if(!section&&line==='```text'){
      while(++i<lines.length&&lines[i]!=='```')check(!lines[i].includes('|')&&!/^(?:```|~~~)/.test(lines[i]),'PLAN_FORMAT')
      check(i<lines.length,'PLAN_FORMAT');continue
    }
    const row=cells(line),header=row.join('|')
    if(header==='编号|前置与操作|预期'||header==='编号|实际与证据|结论'){
      check(!section,'PLAN_FORMAT')
      section=header.includes('预期')?ids:results
      if(section===ids)tables++
      const separator=cells(lines[++i]??'')
      check(separator?.length===3&&separator.every(c=>/^:?-{3,}:?$/.test(c)),'PLAN_FORMAT')
      continue
    }
    if(!section){
      check(!/^(```|~~~)/.test(line),'PLAN_FORMAT')
      const ref=line.match(/^([A-Z][A-Z0-9_-]*-\d+)(?:\s|$)/i)
      if(ref)check(ids.has(ref[1])&&/^\S+\s+[^`|:：]+[:：]/.test(line),'PLAN_FORMAT')
      if(line.includes('|')){
        // Only single-backtick test commands in prose; do not relax table cells.
        check(!/``|\\`/.test(line),'PLAN_FORMAT')
        const prose=line.replace(/`node --test [^`]+`/g,'')
        check(!/[`|]/.test(prose),'PLAN_FORMAT')
      }
      continue
    }
    const id=row[0].match(/^([A-Z][A-Z0-9_-]*-\d+)(?:\s+.+)?$/)?.[1]
    check(id&&row.length===3&&row.every(Boolean)&&!section.has(id),'PLAN_FORMAT')
    // A separator cannot complete a code span or be an escaped literal pipe.
    check(row.every(cell=>!/(?:``|\\`|\\$)/.test(cell)&&cell.split('`').length%2===1),'PLAN_FORMAT')
    section.add(id)
  }
  check(tables===1&&ids.size>0&&ids.size<=500&&[...results].every(id=>ids.has(id)),'PLAN_FORMAT')
  return [...ids].sort()
}

// Only the latest complete archived suite, not the most recent process attempt.
function qualityLatest(data){
  const tests=data.events.filter(e=>e.kind==='test')
  if(!tests.length)return null
  const last=tests.at(-1),id=last.run.split(':')[0]
  const rows=tests.filter(e=>e.run.startsWith(id+':'))
  const iso=s=>typeof s==='string'&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString()===s
  const hash=s=>typeof s==='string'&&/^[a-f0-9]{64}$/.test(s)
  const {startedAt,endedAt,exitCode,baseline,evidence}=last
  const cases=new Set(data.requirements.flatMap(r=>r.cases))
  if(!/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(id)||
    !iso(startedAt)||!iso(endedAt)||Date.parse(startedAt)>Date.parse(endedAt)||!hash(baseline)||!hash(evidence)||
    rows.length!==cases.size||!rows.every((e,i)=>e.run===id+':'+e.case&&cases.delete(e.case)&&
      e.seq===last.seq-rows.length+1+i&&e.actor===last.actor&&e.baseline===baseline&&e.evidence===evidence&&
      e.startedAt===startedAt&&e.endedAt===endedAt&&e.exitCode===exitCode&&['pass','fail','skip'].includes(e.result)))throw Error('HISTORY')
  const count=result=>rows.filter(e=>e.result===result).length
  const failed=count('fail')
  if(exitCode!==undefined&&exitCode!==(failed?1:0))throw Error('HISTORY')
  return {id,startedAt,endedAt,exitCode:exitCode??null,baseline,evidence,stale:baseline!==data.baseline,
    total:rows.length,passed:count('pass'),failed,skipped:count('skip')}
}
// Validate each revision before advancing the replay cursor, including old suites.
function qualityRevision(data,prior,after,at){
  const time=Date.parse(at)
  if(!Number.isFinite(time)||new Date(time).toISOString()!==at||time>Date.now()||
    (after&&time<Date.parse(after)))throw Error('TIME')
  const added=data.events.slice(prior?.events.length||0)
  if(!prior){if(added.length)throw Error('HISTORY');return}
  if(!added.length)throw Error('HISTORY')
  if(added.some(e=>e.kind==='test')){
    const suite=qualityLatest({...data,events:added})
    if(suite.total!==added.length||suite.stale||Date.parse(suite.startedAt)<=Date.parse(after)||
      Date.parse(suite.endedAt)>time)throw Error('HISTORY')
  }else if(added.length!==1)throw Error('HISTORY')
}
if(typeof module!=='undefined')module.exports={planIds,qualityLatest,qualityRevision}
