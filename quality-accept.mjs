// Pure Node adapter. Pass a fresh, trusted quality-store check response, never a
// project-supplied JSON file. Matching two editable records is not authentication.
import {createHash} from 'node:crypto'
import {isDeepStrictEqual} from 'node:util'

const hash=text=>createHash('sha256').update(text).digest('hex')
const matches=(re,s)=>typeof s==='string'&&re.test(s)
const digest=s=>matches(/^[a-f0-9]{64}$/,s)
const number=(v,min,max)=>Number.isSafeInteger(v)&&v>=min&&v<=max
const empty=a=>Array.isArray(a)&&a.length===0
const fields=(obj,names)=>obj&&Object.getPrototypeOf(obj)===Object.prototype&&
  isDeepStrictEqual(Object.keys(obj).sort(),names.split(' ').sort())
const requires=['scope-review','identity-evidence','critical-scenarios','explicit-user-confirmation']
const guard=(ok,reason)=>{if(!ok)throw Error(reason)}
const unsigned='- 用户签收：未签收'
const flags={authorized:false,signed:false,authenticated:false}

export function qualityAcceptance(check){
  guard(fields(check,'scope baseline fileCount identityVerified fullProjectVerified version rootHash revision head planHash links recordedCasesPassed coverage blockers assessmentScope latestAttemptVerified latestAttemptStatus latestRunId requires authorized signed attemptHead unarchived reconciliationHead reconciledCount'),'CHECK')
  guard(number(check.reconciledCount,0,1024)&&(check.reconciledCount?digest(check.reconciliationHead):check.reconciliationHead===null),'HISTORY')
  const {attemptHead,unarchived}=check
  guard(digest(attemptHead)&&Array.isArray(unarchived)&&unarchived.length<=1024,'HISTORY')
  const ids=new Set()
  for(const row of unarchived){
    guard(fields(row,'runId status')&&matches(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,row.runId)&&
      !ids.has(row.runId)&&row.runId!==check.latestRunId&&matches(/^(running|failed|skipped|incomplete|empty|timeout|interrupted|changed|limit|spawn|runner-error)$/,row.status),'HISTORY')
    ids.add(row.runId)
  }
  const pending=unarchived.length?['attempt-reconciliation']:[]
  const {version,rootHash,planHash,baseline,revision,head,latestRunId,fileCount,links,coverage}=check
  guard(check.scope==='operator-selected-files'&&check.assessmentScope==='archived-records-only'&&
    check.identityVerified===false&&check.fullProjectVerified===false&&check.authorized===false&&check.signed===false&&
    isDeepStrictEqual(check.requires,[...pending,...requires]),'SCOPE')
  guard(matches(/^\d{1,6}\.\d{1,6}\.\d{1,6}$/,version)&&[rootHash,planHash,baseline,head].every(digest)&&
    number(fileCount,2,256)&&number(revision,2,128),'BINDING')
  guard(check.latestAttemptVerified===true&&check.latestAttemptStatus==='passed'&&
    matches(/^[a-f0-9]{8}-[a-f0-9]{4}-4[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/,latestRunId),'ATTEMPT')
  guard(links===null||fields(links,'revision digest blockers')&&number(links.revision,1,Number.MAX_SAFE_INTEGER)&&
    digest(links.digest)&&empty(links.blockers),'LINKS')
  guard(check.recordedCasesPassed===true&&isDeepStrictEqual(check.blockers,pending)&&Array.isArray(coverage)&&number(coverage.length,1,2000),'BLOCKED')
  const cases=new Set(),counts=new Map(),rows=[]
  for(const row of coverage){
    guard(fields(row,'requirement case result run')&&row.result==='pass'&&digest(row.case)&&!cases.has(row.case)&&
      row.run===latestRunId+':'+row.case&&matches(/^[A-Z][A-Z0-9_-]{0,125}-\d+$/,row.requirement)&&row.requirement.length<=128,'COVERAGE')
    const n=(counts.get(row.requirement)||0)+1
    counts.set(row.requirement,n);cases.add(row.case)
    guard(n<=100&&counts.size<=500,'COVERAGE')
    rows.push([row.requirement,row.case])
  }
  const body=[`# V${version} 本机验收证据包`, '',
    '仅核对已选文件与归档用例。须另核范围、身份、关键场景及用户明确确认；记录不证明授权，不能据此发布。','',
    `- 项目根摘要：${rootHash}`,`- 冻结计划摘要：${planHash}`,`- 源码基线：${baseline}`,`- 所选文件数：${fileCount}`,
    `- 质量修订：${revision}`,`- 归档头：${head}`,`- 最近运行号：${latestRunId}`,
    `- 尝试日志头：${attemptHead}`,`- 未归档异常：${unarchived.length}`,
    `- 已对账异常：${check.reconciledCount}（复核人身份未认证）`,`- 对账日志头：${check.reconciliationHead??'无'}`,
    ...(pending.length?['**暂停验收：以下异常须逐项对账，重跑通过不代表已查明。**',...unarchived.map(r=>`- ${r.runId} · ${r.status}`)]:[]),
    `- 关联看板：${links?links.revision+' / '+links.digest:'无关联缺陷'}`,
    `- 用例映射摘要：${hash(JSON.stringify(rows))}`,`- 本次归档通过：${cases.size}/${cases.size}`,'',
    ...Array.from(counts,([id,n])=>`- \`${id}\`：${n}/${n}`),''].join('\n')
  const fingerprint=hash(body)
  return {...flags,blockers:pending,digest:fingerprint,markdown:body+`\n- 证据包摘要：${fingerprint}\n${unsigned}\n`}
}

// Format after a separate, explicit human decision: change ONLY the final
// unsigned line; append the matching decision section. No writer is provided.
export function qualityAcceptanceRecord(check,report,decisions){
  const state=(status,extra={})=>({...flags,status,...extra})
  let packet
  try{packet=qualityAcceptance(check)}catch{return state('invalid')}
  if(packet.blockers.length)return state('reconciliation-required')
  if(report==null)return state('missing')
  if(typeof report!=='string'||report.length>131072)return state('invalid')
  const text=report.replaceAll('\r\n','\n')
  const lines=text.split('\n'),field=lines.at(-2)
  if(lines.at(-1)!==''||!field)return state('invalid')
  const prefix=lines.slice(0,-2).join('\n')+'\n'
  if(prefix+unsigned+'\n'!==packet.markdown){
    const previous=lines.at(-3)?.match(/^- 证据包摘要：([a-f0-9]{64})$/)?.[1]
    return state(previous&&previous!==packet.digest&&hash(lines.slice(0,-3).join('\n'))===previous?'stale':'invalid')
  }
  if(field===unsigned)return state('unsigned')
  const record=field.match(/^- 用户签收：本机已正式签收（(\d{4}-\d{2}-\d{2})，(D-(?!0+）)\d{3,6})）$/)
  if(!record||typeof decisions!=='string'||decisions.length>262144)return state('invalid')
  const [,date,id]=record
  if(!Number.isFinite(Date.parse(date))||new Date(date).toISOString().slice(0,10)!==date)return state('invalid')
  const log=decisions.replaceAll('\r\n','\n')
  // Restricted journal syntax: don't interpret fenced examples, hidden blocks,
  // duplicate IDs or a later contradictory entry as an affirmative record.
  if(/```|~~~|<|[\r\p{Cf}\p{Zl}\p{Zp}]/u.test(log))return state('invalid')
  // Require exactly one reference, including near-duplicate heading variants
  // and later decisions that refer back to this one (e.g. a revocation).
  const compact=log.normalize('NFKC').replace(/[\t *_]/g,'')
  const mentions=compact.match(new RegExp(`D-0*${Number(id.slice(2))}(?![0-9])`,'gi'))
  if(mentions?.length!==1)return state('invalid')
  const version=check.version.replaceAll('.','\\.')
  if(compact.match(new RegExp(`签收证据包:V${version}/`,'gi'))?.length!==1)return state('invalid')
  if(compact.match(new RegExp(`^##[^\\n]*V${version}(?![.0-9])[^\\n]*签收`,'gmi'))?.length!==1)return state('invalid')
  const title=`## ${id} · ${date} · V${check.version} 本机正式签收`
  const binding=`- 签收证据包：V${check.version} / ${packet.digest}`
  const sections=log.split(/(?=^## )/m)
  const relevant=sections.filter(s=>s.startsWith(`## ${id} `)||s.includes(`- 签收证据包：V${check.version} / `)||s.includes(packet.digest))
  if(relevant.length!==1||relevant[0].trimEnd()!==`${title}\n\n${binding}`)return state('invalid')
  return state('matched-unverified',{date,decision:id,digest:packet.digest})
}
