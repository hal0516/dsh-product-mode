import assert from 'node:assert/strict';
import { test } from 'node:test';
import { createRequire } from 'node:module';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const { qualityStats } = createRequire(import.meta.url)('./quality-stats.js');
test('reviewed attempts survive retry and release, late reports and unreviewed stops are excluded',()=>{
  const summarize=vm.runInNewContext(readFileSync(new URL('./quality-reader.js',import.meta.url),'utf8')+';qualitySummarize',{qualityStats})
  const events=(run,attempt,actions)=>actions.map((action,i)=>JSON.stringify({at:new Date(1000+i).toISOString(),raw:JSON.stringify({assignments:[{task:'A',complexity:'L2'}]}),event:{task:'A',run,attempt,action}}))
  for(const end of ['release','retry']){
    const {groups:[g],excluded}=summarize([...events('old',1,['running','submitted','returned','stopped',end,'late']),...events('new',end==='retry'?2:1,['running','submitted','reviewed']),...events('other',1,['running','stopped'])])
    assert.equal(g.total,2);assert.equal(g.passed,1);assert.equal(g.returned,1);assert.equal(g.durationSamples,1);assert.equal(excluded,1)
  }
})
const row = (task, overrides = {}) => ({ task, attempt: 1, review: 1, verdict: 'passed',
  complexity: 'L1', actualModel: 'm1', start: 0, end: 10, ...overrides });

test('empty and invalid samples do not create groups', () => {
  for (const rows of [null, [], {}, [null, row(' '), row('A', {attempt: 0}), row('A', {review: '1'}), row('A', {verdict: 'ok'})]]) {
    assert.deepEqual(qualityStats(rows), { groups: [], conflicts: 0 });
  }
});

test('pending cannot have a later review; mixed models conflict; reversed time never contributes',()=>{
  const rows=[row('A',{verdict:'pending'}),row('A',{review:2,verdict:'returned'}),
    row('B',{verdict:'returned'}),row('B',{review:2,actualModel:'other'}),
    row('C',{verdict:'returned',start:20,end:60}),row('C',{review:2,start:70,end:30})];
  const r=qualityStats(rows);
  assert.equal(r.conflicts,2);assert.equal(r.groups[0].durationSamples,0);
});

test('duplicates fold by delivery; only settled first reviews form the denominator', () => {
  const first = Object.freeze(row('A', {verdict: 'returned'}));
  const rows = Object.freeze([row('A', {review: 2, start: 10, end: 51}), first, first,
    row('A', {attempt: 2}), row('B', {verdict: 'pending'}), row('C', {verdict: 'returned'})]);
  assert.deepEqual(qualityStats(rows), { conflicts: 0, groups: [
    {complexity: 'L1', actualModel: 'm1', total: 4, passed: 1, returned: 2, pending: 1, pendingAgain: 0, unknownDuration: 0, medianMs: 30.5, durationSamples: 2}
  ] });
});

test('missing first review, gaps and contradictory duplicates each conflict once', () => {
  const rows = [row('A', {review: 2}), row('B'), row('B', {review: 3}),
    row('C'), row('C', {verdict: 'returned'}), row('C', {end: 11})];
  assert.deepEqual(qualityStats(rows), { groups: [], conflicts: 3 });
  assert.deepEqual(qualityStats(rows.reverse()), { groups: [], conflicts: 3 });
});

test('unknown model differs from literal <unknown> and never falls back to requested model', () => {
  const { groups } = qualityStats([row('A', {actualModel: null, requestedModel: '<unknown>'}),
    row('B', {actualModel: '<unknown>'}), row('C', {complexity: null, actualModel: null})]);
  assert.deepEqual(groups.map(g => [g.complexity, g.actualModel]), [[null, null], ['L1', null], ['L1', '<unknown>']]);
});

test('no substitute for missing endpoints; incomplete, invalid or reversed times excluded', () => {
  const rows = [row('A', {verdict: 'returned', start: null}), row('A', {review: 2}),
    row('B', {verdict: 'returned'}), row('B', {review: 2, end: null}), row('C', {end: Infinity}),
    row('D', {start: 11}), row('E', {start: 0.1}), row('F', {verdict: 'pending'}), row('G', {verdict: 'returned'})];
  const [g] = qualityStats(rows).groups;
  assert.equal(g.durationSamples, 0);
  assert.equal(g.unknownDuration, 5);
  assert.equal(g.medianMs, null);
  const [withZero] = qualityStats([...rows, row('H', {end: 0})]).groups;
  assert.equal(withZero.durationSamples, 1);
  assert.equal(withZero.medianMs, 0);
});

test('PM-32 resubmissions stay in first returns; invalid intermediate clocks exclude only durations',()=>{
  const sum=vm.runInNewContext(readFileSync(new URL('./quality-reader.js',import.meta.url),'utf8')+';qualitySummarize',{qualityStats})
  const events=(run,actions,times)=>actions.split(' ').map((action,i)=>JSON.stringify({event:{run,attempt:1,task:'A',action},at:new Date(times[i]).toISOString(),raw:JSON.stringify({assignments:[{task:'A',complexity:'L2'}]})}))
  const journal=[...events('a','running submitted returned running submitted',[1,2,3,4,5]),
    ...events('b','running submitted reviewed',[10,5,30]),...events('c','running submitted',[1,2])]
  const [g]=sum(journal).groups
  assert.deepEqual([g.total,g.passed,g.returned,g.pending,g.pendingAgain,g.durationSamples,g.unknownDuration],[3,1,1,1,1,0,1])
  const [done]=sum([...journal,...events('a','reviewed',[11])]).groups
  assert.deepEqual([done.total,done.returned,done.pendingAgain,done.medianMs,done.durationSamples,done.unknownDuration],[3,1,0,10,1,1])
})
