// Manual, local CLI only. A review digest detects stale/mismatched input;
// it is not a credential or a substitute for human authorization.
import fs from 'node:fs'
import path from 'node:path'
import { homedir } from 'node:os'
import { createRequire } from 'node:module'
import { createHash, randomUUID } from 'node:crypto'
import { isDeepStrictEqual } from 'node:util'
const { emptyBoard, validateBoard, applyChange, applyRequest, boardTarget } = createRequire(import.meta.url)('./board.js')
const LIMIT = 256 * 1024, INPUT = 40 * 1024
const flags = fs.constants
const dirs = []
const check = (ok, reason) => { if (!ok) throw new Error(reason) }
const exact = (obj, keys) => obj && typeof obj === 'object' && !Array.isArray(obj) &&
  Object.keys(obj).length === keys.length && keys.every(k => Object.hasOwn(obj,k))

function readText(fd, limit) {
  const data = Buffer.allocUnsafe(limit + 1)
  let size = 0, n
  while ((n = fs.readSync(fd, data, size, data.length - size, null))) {
    size += n
    check(size <= limit, 'SIZE')
  }
  return new TextDecoder('utf-8', { fatal:true, ignoreBOM:true }).decode(data.subarray(0,size))
}

// Walk only known components. On Linux pin each parent for subsequent operations.
function directory(name, optional = false) {
  const stat = fs.lstatSync(name,{throwIfNoEntry:false})
  if (!stat && optional) return null
  check(stat?.isDirectory(), 'DIRECTORY')
  if (process.platform !== 'linux') return name
  const fd = fs.openSync(name, flags.O_RDONLY | flags.O_DIRECTORY | flags.O_NOFOLLOW)
  dirs.push(fd)
  return `/proc/self/fd/${fd}`
}
function file(name) {
  const regular = s => s.isFile() && s.nlink === 1 && s.size <= LIMIT
  check(regular(fs.lstatSync(name)), 'FILE')
  const fd = fs.openSync(name, flags.O_RDONLY | flags.O_NOFOLLOW | flags.O_NONBLOCK)
  try {
    check(regular(fs.fstatSync(fd)), 'FILE')
    return readText(fd,LIMIT)
  } finally { fs.closeSync(fd) }
}
function project(version) {
  const root = process.cwd()
  check(root !== path.parse(root).root && root !== homedir() && fs.realpathSync('.') === root, 'ROOT')
  const product = directory('.product')
  file(path.join(product,'PRODUCT.md'))
  check(typeof version==='string' && version === boardTarget(file(path.join(product,'STATUS.md'))), 'TARGET')
  const iterations = directory(path.join(product,'iterations'))
  const plan = directory(path.join(iterations,`v${version}`))
  file(path.join(plan,'PLAN.md'))
  return path.join(plan,'board')
}

const filename = revision => String(revision).padStart(6,'0') + '.json'
function advance(board, change, dir) {
  if (change?.kind !== 'restore') return applyChange(board,change)
  const { version, base, item } = change
  check(exact(change,['version','base','kind','item']) && version === board.version && base === board.revision, 'CONFLICT')
  check(Number.isSafeInteger(item) && item >= 0 && item < base, 'RESTORE')
  // Earlier snapshots have already been replayed, including any earlier restore.
  const old = item ? JSON.parse(file(path.join(dir,filename(item)))).board : emptyBoard(version)
  check(old.version === version && old.revision === item, 'HISTORY')
  return validateBoard({...old, revision:base+1})
}
function replay(dir, version, hash) {
  let board = emptyBoard(version)
  if (!dir) return board
  const names = fs.readdirSync(dir,{withFileTypes:true})
    .filter(entry => !(entry.isFile() && /^\.pending-[0-9a-f-]{36}$/.test(entry.name)))
    .map(entry => entry.name).sort()
  for (const name of names) {
    check(name === filename(board.revision+1) && /^\d{6}\.json$/.test(name), 'GAP')
    const text = file(path.join(dir,name))
    const record = JSON.parse(text)
    check(exact(record,['board','change','at']) && typeof record.at === 'string' &&
      new Date(record.at).toISOString() === record.at, 'HISTORY')
    check(Buffer.byteLength(JSON.stringify(record.change)) <= INPUT, 'SIZE')
    const next = advance(board,record.change,dir)
    check(isDeepStrictEqual(next,record.board), 'HISTORY')
    hash.update(text).update('\0')
    board = next
  }
  return board
}
function append(folder, dir, next, data, verify) {
  if (!dir) {
    // No recursive creation: another writer winning mkdir is a conflict.
    fs.mkdirSync(folder,{mode:0o700})
    dir = directory(folder)
  }
  const tmp = path.join(dir,`.pending-${randomUUID()}`)
  const fd = fs.openSync(tmp,'wx',0o600)
  let published = false
  try {
    try {
      fs.writeFileSync(fd,data)
      fs.fsyncSync(fd)
    } finally { fs.closeSync(fd) }
    verify(dir)
    check(file(tmp) === data, 'STAGING')
    fs.linkSync(tmp,path.join(dir,filename(next))) // atomic; never overwrite
    published = true
  } finally {
    try { fs.unlinkSync(tmp) } catch (e) {
      if (!published) throw e
      console.error('PUBLISHED: temporary link cleanup failed; inspect board before retrying')
    }
  }
}
function main(args) {
  const [mode,approval] = args
  check((mode === 'review' && args.length === 1) ||
    (mode === 'apply' && args.length === 2 && /^[0-9a-f]{64}$/.test(approval)), 'Usage: review | apply <code>')
  const input = readText(0,INPUT)
  const request = JSON.parse(input)
  check(exact(request,['root','change']) && request.root===process.cwd(), 'PROJECT')
  const {change} = request
  const version = change?.version
  const folder = project(version)
  const dir = directory(folder,true)
  const digest = () => createHash('sha256').update(JSON.stringify([process.cwd(),version,input])).update('\0')
  const hash = digest()
  const before = replay(dir,version,hash)
  check(before.revision < 999999,'FULL')
  const after = change?.kind==='restore' ? advance(before,change,dir) : applyRequest(before,change)
  const data = JSON.stringify({board:after,change,at:new Date().toISOString()}) + '\n'
  check(Buffer.byteLength(data) <= LIMIT,'SIZE')
  const code = hash.update(JSON.stringify(after)).digest('hex')
  if (mode === 'review') return {root:process.cwd(),before,change,after,code}
  check(code === approval,'REVIEW')
  append(folder,dir,after.revision,data,staged => {
    const live = directory(project(version))
    const a = fs.statSync(staged), b = fs.statSync(live)
    check(a.dev === b.dev && a.ino === b.ino,'DIRECTORY')
    const current = digest()
    replay(live,version,current)
    check(current.update(JSON.stringify(after)).digest('hex') === code,'CONFLICT')
  })
  return {version,revision:after.revision}
}
try { console.log(JSON.stringify(main(process.argv.slice(2)),null,2)) }
catch (error) {
  console.error(error instanceof SyntaxError ? 'JSON' : error.code || error.message)
  process.exitCode = 1
} finally { for (const fd of dirs) fs.closeSync(fd) }
