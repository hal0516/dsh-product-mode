import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import vm from 'node:vm';
import model from './board.js';
const { emptyBoard, validateBoard, applyChange } = model;
const version = '2.3.0';
const req = { id: 'R-1', title: '需求', priority: 'P0', status: 'active', expected: '验收' };
const design = { id: 'D', requirement: req.id, title: '设计', proposal: '方案', review: '' };
const task = { id: 'A', design: 'D', title: '实现', owner: '研发', criteria: '检查', depends: '', status: 'todo', evidence: '' };
const risk = { id: 'RISK', title: '风险', level: 'R1', owner: '研发', action: '防范', status: 'open', evidence: '', review: '发布前' };
const steps = [{kind:'requirement', item:req}, {kind:'design', item:design}, {kind:'task', item:task}, {kind:'risk', item:risk}];
const change = (board, kind, item) => applyChange(board, {version, base:board.revision, kind, item});
const start = () => change(emptyBoard(version), 'batch', steps);
const fails = (message, fn) => assert.throws(fn, {name:'Error', message});

test('empty board, ordered insert, row replacement, immutability', () => {
  let board = emptyBoard(version);
  assert.deepEqual(board, {version, revision:0, scope:'', requirements:[], designs:[], tasks:[], risks:[]});
  for (const {kind,item} of [{kind:'scope', item:'范围'}, ...steps]) {
    const before = structuredClone(board);
    const next = change(board, kind, item);
    assert.deepEqual(board, before);
    assert.equal(next.revision, before.revision + 1);
    assert.equal(validateBoard(next), next);
    board = next;
  }
  const update = {...design, review:'通过'};
  const next = change(board, 'design', update);
  update.review = '';
  assert.deepEqual(next.designs, [{...design, review:'通过'}]);
  assert.deepEqual(board.designs, [design]);
});

test('batch validates in order, all or nothing, one revision, 1..20 and no nesting', () => {
  const board = emptyBoard(version);
  const batch = items => change(board, 'batch', items);
  const twenty = Array.from({length:20}, (_,i) => ({kind:'scope', item:String(i)}));
  assert.equal(batch(steps).revision, 1);
  assert.equal(batch(twenty).scope, '19');
  assert.equal(batch(steps.slice(0,1)).revision, 1);
  for (const invalid of [null, 'x', [], [...twenty, steps[0]]]) fails('BATCH', () => batch(invalid));
  fails('KIND', () => batch([{kind:'batch', item:steps}]));
  fails('FIELDS', () => batch([{...steps[0], base:0}]));
  fails('REFERENCE', () => batch([steps[0], steps[2], steps[1]]));
  assert.deepEqual(board, emptyBoard(version));
});

test('stale base, wrong version, invalid revision, overflow, unchanged values', () => {
  const board = start();
  const run = patch => applyChange(board, {version, base:1, kind:'scope', item:'更新', ...patch});
  fails('CONFLICT', () => run({base:0}));
  fails('VERSION', () => run({version:'2.3.1'}));
  for (const base of [-1, 0.5, '1', 2**53, NaN]) {
    fails('REVISION', () => run({base}));
    fails('REVISION', () => validateBoard({...board, revision:base}));
  }
  fails('REVISION', () => change({...board, revision:Number.MAX_SAFE_INTEGER}, 'scope', '新'));
  fails('NO_CHANGE', () => run({kind:'requirement', item:Object.fromEntries(Object.entries(req).reverse())}));
  fails('NO_CHANGE', () => run({kind:'batch', item:[{kind:'task', item:{...task, status:'doing'}}, steps[2]]}));
  fails('NO_CHANGE', () => run({kind:'batch', item:[steps[0], {kind:'scope',item:'新'}]}));
  fails('NO_CHANGE', () => change(run({}), 'scope', '更新'));
  fails('FIELDS', () => run({unknown:1}));
  for (const kind of ['tasks', 'constructor', '__proto__', null]) fails('KIND', () => run({kind}));
});

test('exact fields and required text on every row', () => {
  const board = start();
  for (const invalid of [null, [], {}, {...board, extra:true}, {...board, risks:null}, {...board, tasks:Array(1)}]) {
    fails('FIELDS', () => validateBoard(invalid));
  }
  for (const {kind,item} of steps) {
    fails('FIELDS', () => change(board, kind, {...item, extra:''}));
    for (const key of Object.keys(item)) {
      const partial = {...item};
      delete partial[key];
      fails('FIELDS', () => change(board, kind, partial));
    }
    for (const title of [null, '  ', 0, [], {}]) fails('TEXT', () => change(board, kind, {...item,title}));
  }
  fails('TEXT', () => change(board, 'risk', {...risk, review:''}));
  fails('TEXT', () => change(board, 'scope', '\n'));
  for (const [kind, item] of [['requirement',{...req,priority:'P3'}], ['task',{...task,status:'open'}], ['risk',{...risk,level:'R0'}]]) {
    fails('ENUM', () => change(board, kind, item));
  }
});

test('versions, identifiers, unique IDs, typed references', () => {
  for (const v of ['v1.0.0', '1.0', '1.2.3-beta', 123, '1.2.3\n']) fails('VERSION', () => emptyBoard(v));
  const board = start();
  const add = id => change(board, 'risk', {...risk,id});
  add('A'+'-'.repeat(31));
  for (const id of ['1', '', 'a', 'A_', 'A'.repeat(33), 'A\n', null]) fails('ID', () => add(id));
  fails('DUPLICATE_ID', () => add('A'));
  fails('DUPLICATE_ID', () => validateBoard({...board, tasks:[task,task]}));
  fails('REFERENCE', () => change(board, 'design', {...design, requirement:'A'}));
  fails('REFERENCE', () => change(board, 'task', {...task, design:'X'}));
  fails('REFERENCE', () => change(board, 'task', {...task, depends:'D'}));
  fails('ID', () => change(board, 'task', {...task, depends:'A,B'}));
});

test('dependency cycles, readiness, completion and downstream regressions', () => {
  const second = {...task, id:'B', depends:'A', status:'blocked'};
  const board = change(start(), 'task', second);
  for (const depends of ['A','B']) fails('CYCLE', () => change(board, 'task', {...task,depends}));
  for (const status of ['doing','done']) fails('DEPENDENCY', () => change(board, 'task', {...second,status,evidence:'测试'}));
  const finish = b => change(b, 'requirement', {...req,status:'done'});
  fails('UNFINISHED_TASK', () => finish(board));
  fails('EVIDENCE', () => change(board, 'task', {...task,status:'done'}));
  const ready = change(board, 'task', {...task,status:'done',evidence:'通过'});
  const doing = change(ready, 'task', {...second,status:'doing'});
  fails('DEPENDENCY', () => change(doing, 'task', task));
  const done = finish(change(doing, 'task', {...second,status:'done',evidence:'通过'}));
  fails('UNFINISHED_TASK', () => change(done, 'task', second));
  fails('EVIDENCE', () => change(done, 'risk', {...risk,status:'closed',evidence:' '}));
  assert.equal(change(done, 'risk', {...risk,status:'closed',evidence:'通过'}).risks[0].status, 'closed');
});

test('text and compact UTF-8 JSON limits are inclusive', () => {
  const board = start();
  change(board, 'scope', '字'.repeat(2000));
  fails('TOO_LONG', () => change(board, 'task', {...task, criteria:'字'.repeat(2001)}));
  const bytes = () => Buffer.byteLength(JSON.stringify(board));
  while (bytes() < 200*1024 - 6200) board.risks.push({...risk, id:'K'+board.risks.length, title:'字'.repeat(2000)});
  for (const key of ['action','review','owner','evidence']) {
    const left = 200*1024 - bytes();
    const row = board.risks[0];
    row[key] += 'x'.repeat(Math.min(2000-row[key].length,left));
  }
  assert.equal(bytes(),200*1024);
  assert.equal(validateBoard(board),board);
  fails('TOO_LARGE', () => change(board, 'scope', 'x'));
});

test('embedded JS works without Node module globals', () => {
  const source = readFileSync(new URL('./board.js', import.meta.url),'utf8');
  const result = vm.runInNewContext(source + '\napplyChange(emptyBoard(change.version), change)', {
    TextEncoder, change:{version, base:0, kind:'batch', item:steps}
  });
  assert.equal(JSON.stringify(result), JSON.stringify(start()));
});
