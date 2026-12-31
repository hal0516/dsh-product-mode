const nonblank = value => typeof value === 'string' && value.trim().length > 0;

export function complete(row) {
  if (row === null || typeof row !== 'object' || Array.isArray(row)) return false;
  const { status, owner, reviewer, evidence, review } = row;
  return status === 'done' && review === 'passed' &&
    nonblank(owner) && nonblank(reviewer) && owner.trim() !== reviewer.trim() &&
    nonblank(evidence);
}
