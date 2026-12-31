/**
 * Advisory only. Caller supplies plain data: canonical absolute product root,
 * history = {root, ...qualityStats(samples isolated to that root)}, a dispatch
 * row's complexity/risk/model/effort, raw provider ID, and a fresh authorized
 * catalog = {...intersect(...), revision, checkedAt, expiresAt}. Compare with
 * independently current revision and now (milliseconds). Recheck on change.
 * actualModel must be the verified routesFrom key, never a requested model.
 */
// The ranking path is for isolated experiments only. Never infer trust from JSON.
function routeAdvice(input) { return evaluateRoutes(input,false) }
function routeDiagnostics(input) {
  const {reason,minimum,coverage}=evaluateRoutes(input,true)
  return {reason,minimum,reportedCandidates:coverage.length,source:'manual-unverified',
    recommendation:null,authorized:false,executed:false}
}
function evaluateRoutes(input,diagnosticOnly) {
  const {root, history, complexity, risk, model, effort, provider, catalog, revision, now} = input ?? {}
  const minimum = 5 // conservative screening heuristic, not statistical confidence
  const coverage = []
  const result = (reason, recommendation = null) => ({
    recommendation, reason, minimum, coverage,
    uncertainty: '仅比较同产品同复杂度的完整历史；样本可能偏倚，未区分推理强度，不保证未来表现。使用前须复核授权。'
  })
  const named = s => typeof s === 'string' && !!s && s.trim() === s && !/[\p{Cc}\p{Cf}]/u.test(s)
  const count = n => Number.isSafeInteger(n) && n >= 0
  if (!named(root) || root !== history?.root || !/^(?:\/|[A-Za-z]:[\\/])/.test(root) ||
      root.slice(root.startsWith('/') ? 1 : 3).split(/[\\/]/).some(p => !named(p) || p === '.' || p === '..'))
    return result('ROOT_MISMATCH')
  if (!['R1','R2'].includes(risk)) return result('RISK_REVIEW')
  if (!['L1','L2','L3','L4','L5'].includes(complexity)) return result('UNKNOWN_COMPLEXITY')
  if (!named(provider) || !named(model) || !named(effort) || (model === 'auto' && effort !== 'auto'))
    return result('UNKNOWN_SELECTION')
  if (!named(revision) || revision !== catalog?.revision || !count(now) || !count(catalog.checkedAt) ||
      !count(catalog.expiresAt) || now < catalog.checkedAt || now >= catalog.expiresAt)
    return result('STALE_CATALOG')
  if (catalog.partial !== false || catalog.failed || !Array.isArray(catalog.routes)) return result('INCOMPLETE_CATALOG')

  const routes = new Set()
  const candidates = new Set()
  const canonical = part => {
    const id = decodeURIComponent(part)
    return named(id) && id.length <= 512 && encodeURIComponent(id) === part
  }
  for (const route of catalog.routes) {
    const key = route?.key
    if (!named(key) || routes.has(key) || !Array.isArray(route.efforts) ||
        !route.efforts.every(named) || new Set(route.efforts).size !== route.efforts.length)
      return result('INVALID_CATALOG')
    routes.add(key)
    const parts = key.split('/')
    try {
      if (parts.length !== 2 || !parts.every(canonical)) return result('INVALID_CATALOG')
      if (decodeURIComponent(parts[0]) !== provider) continue
    } catch { return result('INVALID_CATALOG') }
    if (model === 'auto' || (model === key && (effort === 'auto' || route.efforts.includes(effort)))) candidates.add(key)
  }
  if (!candidates.size) return result(model === 'auto' ? 'NO_LOCAL_ROUTE' : 'EXPLICIT_UNAVAILABLE')
  if (history.conflicts !== 0 || !Array.isArray(history.groups)) return result('UNVERIFIED_HISTORY')

  const seen = new Set()
  const eligible = []
  for (const group of history.groups) {
    if (group?.complexity !== complexity || !candidates.has(group.actualModel)) continue
    const {actualModel, total, passed, returned, pending, durationSamples, medianMs} = group
    if (seen.has(actualModel) || ![total,passed,returned,pending,durationSamples].every(count) ||
        !total || passed + returned + pending !== total || durationSamples > total - pending ||
        (durationSamples === 0 ? medianMs !== null : !Number.isFinite(medianMs) || medianMs < 0 || medianMs > 8640000000000000))
      return result('INVALID_GROUP')
    seen.add(actualModel)
    // PM-32 counts first reviews; only eventual passes contribute durations.
    // Require complete timing to avoid rewarding unresolved or omitted work.
    const sufficient = total >= minimum && durationSamples === total && passed > returned
    const row = {actualModel,total,passed,returned,pending,durationSamples,medianMs,sufficient}
    coverage.push(row)
    if (sufficient) eligible.push(row)
  }
  for (const actualModel of candidates) {
    if (!seen.has(actualModel)) coverage.push({actualModel,total:0,sufficient:false})
  }
  if (!eligible.length) return result('INSUFFICIENT_EVIDENCE')
  if (diagnosticOnly) return result('UNVERIFIED_EXECUTION_SOURCE')
  // With complete coverage the first-return rate complements first-pass rate.
  const compare = (a,b) => b.passed/b.total - a.passed/a.total || a.medianMs - b.medianMs
  eligible.sort(compare)
  const [best, next] = eligible
  if (next && compare(best,next) === 0) return result('TIED_EVIDENCE')
  return result(model === 'auto' ? 'FIRST_PASS_THEN_MEDIAN' : 'EXPLICIT_ONLY', {model:best.actualModel, effort})
}

if (typeof module !== 'undefined') module.exports = {routeAdvice,routeDiagnostics}
