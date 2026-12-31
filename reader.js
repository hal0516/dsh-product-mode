// cwd comes exclusively from the selected Session, never from product text.
async function readProduct(ctx, sessionId, cwd, relativePath) {
  const root = typeof cwd === 'string' ? cwd : cwd?.path
  const listing = relativePath === '.product/iterations' || /^\.product\/iterations\/v\d+\.\d+\.\d+\/(?:board|dispatch-local\/runs)$/.test(relativePath)
  const allowed = /^\.product\/(?:(?:PRODUCT|STATUS|RISKS|QUALITY|ROADMAP|DECISIONS)\.md|iterations\/v\d+\.\d+\.\d+\/(?:PLAN\.md|(?:board|dispatch-local\/runs)\/\d{6}\.json))$/
  if(cwd?.hostId && typeof relativePath==='string' && relativePath.includes('/dispatch-local/'))throw Error('invalid-product-location')
  if (!sessionId || !root || !/^(?:\/|[A-Za-z]:[\\/]|\\\\)/.test(root) ||
      root.includes('\0') || /(?:^|[\\/])\.\.(?:[\\/]|$)/.test(root) ||
      typeof relativePath !== 'string' || (!listing && !allowed.test(relativePath))) {
    throw new Error('invalid-product-location')
  }
  const sep = root.startsWith('/') ? '/' : '\\'
  const location = path => cwd.hostId ? {path, hostId: cwd.hostId} : {path}
  const api = ctx.remote.workspaceFiles
  const parts = relativePath.split('/')
  const file = listing ? parts.at(-1) : parts.pop()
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
