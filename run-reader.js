// Read-only replay. Checks for corruption, not identity, authorization or verified stops.
async function readTeamLog(load,version,root,signal){
  const check=(ok,reason='HISTORY')=>{if(!ok)throw Error(reason)}
  check(typeof version==='string'&&/^\d+\.\d+\.\d+$/.test(version)&&typeof root==='string'&&root.trim(),'PROJECT')
  const folder=`.product/iterations/v${version}/dispatch-local/runs`
  const file=n=>String(n).padStart(6,'0')+'.json'
  const read=async name=>{
    signal?.throwIfAborted()
    const data=await load(name,signal)
    signal?.throwIfAborted()
    return data
  }
  const list=async()=>{
    const listing=await read(folder)
    if(listing===null)return 0
    check(!listing?.truncated&&Array.isArray(listing?.entries),'PARTIAL')
    check(listing.entries.length<=128,'LIMIT')
    const names=listing.entries.map(e=>{check(e?.type==='file'&&typeof e.name==='string','GAP');return e.name}).sort()
    check(names.every((name,i)=>name===file(i+1)),'GAP')
    return names.length
  }
  const state=runModel.ledger(),count=await list()
  if(!count)return state
  check(globalThis.crypto?.subtle,'CRYPTO')
  const encoder=new TextEncoder(),boards=new Map(),requests=new Map()
  let remaining=4*1024*1024
  const record=async name=>{
    const text=await read(name)
    check(typeof text==='string','MISSING')
    const size=encoder.encode(text).byteLength
    remaining-=size
    check(size<=256*1024&&remaining>=0,'LIMIT')
    try{return JSON.parse(text)}catch{throw Error('JSON')}
  }
  const hash=async value=>{
    const buf=await globalThis.crypto.subtle.digest('SHA-256',encoder.encode(JSON.stringify(value)))
    return Array.from(new Uint8Array(buf),v=>v.toString(16).padStart(2,'0')).join('')
  }
  for(let i=1;i<=count;i++){
    const entry=await record(`${folder}/${file(i)}`)
    check(entry&&typeof entry==='object'&&Object.keys(entry).length===6)
    const {checksum,...body}=entry
    check(typeof body.raw==='string'&&typeof body.id==='string'&&/^[a-f0-9]{32}$/.test(body.id)&&
      typeof body.at==='string'&&Number.isFinite(Date.parse(body.at))&&new Date(body.at).toISOString()===body.at)
    check(checksum===await hash(body)&&body.previous===await hash(state))
    let packet
    try{packet=JSON.parse(body.raw)}catch{throw Error('JSON')}
    check(packet?.root===root&&packet.version===version,'PROJECT')
    check(['team.plan.v1','team.plan.v2'].includes(packet.kind)&&Number.isSafeInteger(packet.base)&&packet.base>0&&packet.base<=999999)
    if(!boards.has(packet.base)){
      const snapshot=await record(`.product/iterations/v${version}/board/${file(packet.base)}`)
      const board=boardModel.validateBoard(snapshot?.board)
      check(board.version===version&&board.revision===packet.base&&snapshot.change?.version===version&&snapshot.change.base===packet.base-1)
      boards.set(packet.base,board)
    }
    dispatchModel.replayPlan({...packet,kind:'team.plan.v2'},root,boards.get(packet.base))
    const request=packet.requestId.toLowerCase()
    check(!requests.has(request)||requests.get(request)===body.raw,'RECEIPT')
    requests.set(request,body.raw)
    runModel.observe(state,packet,body.event,body.id)
  }
  check(await list()===count,'CONFLICT')
  return state
}
