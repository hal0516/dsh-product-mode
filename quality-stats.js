/**
 * Summarize delivery review quality without trusting caller input.
 * @param {unknown} samples
 * @returns {{groups:Array, conflicts:number}}
 */
function qualityStats(samples) {
  const rows = Array.isArray(samples) ? samples : [];
  const deliveries = new Map();
  const conflicts = new Set();

  for (const raw of rows) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) continue;
    const task = typeof raw.task === 'string' && raw.task.trim() ? raw.task : null;
    const attempt = Number.isSafeInteger(raw.attempt) && raw.attempt > 0 ? raw.attempt : null;
    const review = Number.isSafeInteger(raw.review) && raw.review > 0 ? raw.review : null;
    const verdict = raw.verdict === 'passed' || raw.verdict === 'returned' || raw.verdict === 'pending'
      ? raw.verdict : null;
    if (task === null || attempt === null || review === null || verdict === null) continue;
    const key = `${task}\u0000${attempt}`;
    const record = {
      task, attempt, review, verdict,
      complexity: raw.complexity === 'L1' || raw.complexity === 'L2' || raw.complexity === 'L3' || raw.complexity === 'L4' || raw.complexity === 'L5' ? raw.complexity : null,
      actualModel: typeof raw.actualModel === 'string' && raw.actualModel.trim() ? raw.actualModel : null,
      start: Number.isSafeInteger(raw.start) && Math.abs(raw.start) <= 8640000000000000 ? raw.start : null,
      end: Number.isSafeInteger(raw.end) && Math.abs(raw.end) <= 8640000000000000 ? raw.end : null
    };
    let delivery = deliveries.get(key);
    if (!delivery) {
      delivery = new Map();
      deliveries.set(key, delivery);
    }
    const prior = delivery.get(review);
    if (prior) {
      if (JSON.stringify(prior) !== JSON.stringify(record)) conflicts.add(key);
    } else {
      delivery.set(review, record);
    }
  }

  const groups = new Map();
  for (const [key, reviews] of deliveries) {
    // Distinct positive review numbers are contiguous iff none exceeds their count.
    for (const review of reviews.keys()) if (review > reviews.size) conflicts.add(key);
    if (conflicts.has(key)) continue;
    const first = reviews.get(1);
    let chronological = true, previousEnd = 0;
    for (let index=1; index<=reviews.size; index++) {
      const r=reviews.get(index);
      if ((index<reviews.size && r.verdict!=='returned') || r.actualModel!==first.actualModel || r.complexity!==first.complexity) conflicts.add(key);
      if (r.start===null || r.end===null || r.start<previousEnd || r.end<r.start) chronological=false;
      previousEnd=r.end;
    }
    if (conflicts.has(key)) continue;
    const groupKey = JSON.stringify([first.complexity, first.actualModel]);
    let group = groups.get(groupKey);
    if (!group) {
      group = { complexity: first.complexity, actualModel: first.actualModel, total: 0, passed: 0, returned: 0, pending: 0, pendingAgain: 0, unknownDuration: 0, durations: [] };
      groups.set(groupKey, group);
    }
    group.total += 1;
    if (first.verdict === 'passed') group.passed += 1;
    else if (first.verdict === 'returned') group.returned += 1;
    else group.pending += 1;

    const last = reviews.get(reviews.size);
    if (reviews.size > 1 && last.verdict === 'pending') group.pendingAgain++;
    if (last.verdict === 'passed') {
      if (chronological) group.durations.push(last.end - first.start);
      else group.unknownDuration++;
    }
  }

  const resultGroups = [...groups.values()].map(group => {
    const values = group.durations.sort((a, b) => a - b);
    let medianMs = null;
    if (values.length) {
      const middle = Math.floor(values.length / 2);
      medianMs = values.length % 2 ? values[middle] : (values[middle - 1] + values[middle]) / 2;
    }
    return {
      complexity: group.complexity,
      actualModel: group.actualModel,
      total: group.total,
      passed: group.passed,
      returned: group.returned,
      pending: group.pending,
      pendingAgain: group.pendingAgain,
      unknownDuration: group.unknownDuration,
      medianMs,
      durationSamples: values.length
    };
  }).sort((a, b) => {
    const ac = a.complexity === null ? '' : a.complexity;
    const bc = b.complexity === null ? '' : b.complexity;
    return ac.localeCompare(bc) || String(a.actualModel === null ? '' : a.actualModel).localeCompare(String(b.actualModel === null ? '' : b.actualModel));
  });

  return { groups: resultGroups, conflicts: conflicts.size };
}

if(typeof module!=='undefined') module.exports={qualityStats};
