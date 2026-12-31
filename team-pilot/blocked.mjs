export function blocked(row) {
  if (row.status === 'blocked' || row.missingInput === true) return true;
  return row.status === 'review' &&
    (typeof row.reviewer !== 'string' || row.reviewer.trim() === '');
}
