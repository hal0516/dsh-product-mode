// Shared by the embedded dashboard and Node. No storage or host APIs.
const boardRules = {
  decision: { id:'id', subject:'id', title:'text', owner:'text', status:['pending','changes','recorded'], basis:'optional' },
  requirement: { id: 'id', title: 'text', priority: ['P0', 'P1', 'P2'], status: ['open', 'active', 'done'], expected: 'text' },
  design: { id: 'id', requirement: 'id', title: 'text', proposal: 'text', review: 'optional' },
  task: { id: 'id', design: 'id', title: 'text', owner: 'text', criteria: 'text', depends: 'dependency', status: ['todo', 'doing', 'blocked', 'done'], evidence: 'optional' },
  risk: { id: 'id', title: 'text', level: ['R1', 'R2', 'R3', 'R4'], owner: 'text', action: 'text', status: ['open', 'mitigating', 'verify', 'monitor', 'closed'], evidence: 'optional', review: 'text' }
};

function emptyBoard(version) {
  return validateBoard({ version, revision: 0, scope: '', requirements: [], designs: [], tasks: [], risks: [] });
}

function boardFields(value, keys) {
  if (!value || typeof value !== 'object' || Array.isArray(value) ||
      Reflect.ownKeys(value).length !== keys.length ||
      !keys.every(key => Object.prototype.propertyIsEnumerable.call(value, key))) throw Error('FIELDS');
}

function boardText(value, optional = false) {
  if (typeof value !== 'string' || (!optional && !value.trim())) throw Error('TEXT');
  if (value.length > 2000) throw Error('TOO_LONG');
}

function boardRevision(value) {
  if (!Number.isSafeInteger(value) || value < 0) throw Error('REVISION');
}

function boardRow(kind, item) {
  const rules = boardRules[kind];
  boardFields(item, Object.keys(rules));
  for (const [key, rule] of Object.entries(rules)) {
    const value = item[key];
    if (Array.isArray(rule)) {
      if (!rule.includes(value)) throw Error('ENUM');
    } else if (rule === 'id' || rule === 'dependency') {
      if (rule === 'dependency' && value === '') continue;
      if (typeof value !== 'string' || !/^[A-Z][A-Z0-9-]{0,31}$/.test(value)) throw Error('ID');
    } else {
      boardText(value, rule === 'optional');
    }
  }
  if (((kind === 'task' && item.status === 'done') || (kind === 'risk' && item.status === 'closed')) &&
      !item.evidence.trim()) throw Error('EVIDENCE');
  if (kind==='decision' && item.status!=='pending' && !item.basis.trim()) throw Error('BASIS');
}

function validateBoard(board) {
  // No migration or mutation of previously reviewed rc.1 snapshots.
  const keys=['version','revision','scope','requirements','designs','tasks','risks'];
  if (board && Object.hasOwn(board,'decisions')) keys.push('decisions');
  boardFields(board,keys);
  if (typeof board.version !== 'string' || !/^\d+\.\d+\.\d+$/.test(board.version)) throw Error('VERSION');
  boardText(board.version);
  boardRevision(board.revision);
  boardText(board.scope, true);
  const ids = new Set();
  const index = {};
  for (const kind of Object.keys(boardRules)) {
    const rows = kind==='decision' && !Object.hasOwn(board,'decisions') ? [] : board[kind + 's'];
    if (!Array.isArray(rows) || Reflect.ownKeys(rows).length !== rows.length + 1) throw Error('FIELDS');
    index[kind] = new Map();
    for (const row of rows) {
      boardRow(kind, row);
      if (ids.has(row.id)) throw Error('DUPLICATE_ID');
      ids.add(row.id);
      index[kind].set(row.id, row);
    }
  }
  if (new TextEncoder().encode(JSON.stringify(board)).length > 200 * 1024) throw Error('TOO_LARGE');
  for (const design of board.designs) {
    if (!index.requirement.has(design.requirement)) throw Error('REFERENCE');
  }
  for(const row of board.decisions||[]) {
    if(!index.requirement.has(row.subject) && !index.design.has(row.subject) && !index.task.has(row.subject) && !index.risk.has(row.subject)) throw Error('REFERENCE');
  }
  // Walk dependency chains iteratively so even a long chain uses constant stack space.
  const checked = new Set();
  for (const task of board.tasks) {
    const path = new Set();
    let cursor = task;
    while (!checked.has(cursor)) {
      if (path.has(cursor)) throw Error('CYCLE');
      path.add(cursor);
      if (!cursor.depends) break;
      cursor = index.task.get(cursor.depends);
      if (!cursor) throw Error('REFERENCE');
    }
    for (const row of path) checked.add(row);
    const design = index.design.get(task.design);
    if (!design) throw Error('REFERENCE');
    if (task.depends && (task.status === 'doing' || task.status === 'done') &&
        index.task.get(task.depends).status !== 'done') throw Error('DEPENDENCY');
    if (task.status !== 'done' && index.requirement.get(design.requirement).status === 'done') throw Error('UNFINISHED_TASK');
  }
  return board;
}

function applyChange(board, change) {
  validateBoard(board);
  boardFields(change, ['version', 'base', 'kind', 'item']);
  if (change.version !== board.version) throw Error('VERSION');
  boardRevision(change.base);
  if (change.base !== board.revision) throw Error('CONFLICT');
  const steps = change.kind === 'batch' ? change.item : [{ kind: change.kind, item: change.item }];
  if (!Array.isArray(steps) || steps.length < 1 || steps.length > 20) throw Error('BATCH');
  const next = { ...board, revision: board.revision + 1 };
  boardRevision(next.revision);
  for (const step of steps) {
    boardFields(step, ['kind', 'item']);
    const { kind, item } = step;
    if (kind === 'scope') {
      boardText(item);
      if (next.scope === item) throw Error('NO_CHANGE');
      next.scope = item;
    } else {
      if (typeof kind !== 'string' || !Object.hasOwn(boardRules, kind)) throw Error('KIND');
      boardRow(kind, item);
      const key = kind + 's';
      const rows = (next[key]||[]).slice();
      const pos = rows.findIndex(row => row.id === item.id);
      if (pos < 0) rows.push({ ...item });
      else {
        if (Object.keys(item).every(field => rows[pos][field] === item[field])) throw Error('NO_CHANGE');
        if (kind==='decision' && rows[pos].subject!==item.subject) throw Error('REFERENCE');
        // A decision applies to the reviewed content, never silently to its replacement.
        if (next.decisions && kind!=='decision') {
          const affected=new Set([item.id]);
          if (kind==='requirement') for (const d of next.designs) if(d.requirement===item.id) affected.add(d.id);
          next.decisions=next.decisions.map(d=>affected.has(d.subject)&&d.status==='recorded' ? {...d,status:'pending',basis:''}:d);
        }
        rows[pos] = { ...item };
      }
      next[key] = rows;
    }
    validateBoard(next);
  }
  // A batch can reverse its own edits. Compare values independent of field order.
  if (next.scope === board.scope && Object.keys(boardRules).every(kind => {
    const rows = next[kind + 's']||[];
    const previous = board[kind + 's']||[];
    return rows.length === previous.length && rows.every((row, i) => row === previous[i] ||
      Object.keys(row).every(field => previous[i][field] === row[field]));
  })) throw Error('NO_CHANGE');
  return next;
}

// Legacy free-form targets remain readable, but the editor and CLI require one explicit field.
function boardTarget(status) {
  const targets = []
  let fence = ''
  for (const line of status.split(/\r?\n/)) {
    const marker = line.trim().match(/^(`{3,}|~{3,})/)?.[1]
    if (fence) {
      if (marker?.startsWith(fence) && marker === line.trim()) fence = ''
    } else if (marker) fence = marker
    else if (!/^(?: {4}|\t)/.test(line)) {
      const field = line.trim().replace(/^[-*+]\s+/, '').replace(/\*\*/g,'').match(/^目标版本\s*[：:]\s*(.*)$/)
      if (field) targets.push(field[1])
    }
  }
  return targets.length === 1 && /^v?\d+\.\d+\.\d+$/.test(targets[0]) ? targets[0].replace(/^v/, '') : null
}
// New requests only. Historical replay must keep the original transition rules.
function applyRequest(board,change) {
  const next=applyChange(board,change);
  const seen=new Map();
  for(const {kind,item} of change.kind==='batch'?change.item:[change]) {
    if(kind!=='task' && kind!=='risk') continue;
    const fields=kind==='task'?['title','criteria','design','depends']:['title','level','action','review'];
    const terminal=kind==='task'?'done':'closed';
    const prior=seen.get(item.id) || board[kind+'s'].filter(row=>row.id===item.id);
    if(item.status===terminal && prior.some(row=>row.evidence.trim()===item.evidence.trim() &&
      fields.some(field=>row[field]!==item[field]))) throw Error('STALE_EVIDENCE');
    prior.push(item);
    seen.set(item.id,prior);
  }
  return next;
}
if (typeof module !== 'undefined') module.exports = { emptyBoard, validateBoard, applyChange, applyRequest, boardTarget };
