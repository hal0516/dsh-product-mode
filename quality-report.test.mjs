import test from 'node:test'
import assert from 'node:assert/strict'
import {execFileSync} from 'node:child_process'
import {createHash} from 'node:crypto'
import {fileURLToPath} from 'node:url'
import {qualityEvidence} from './quality-report.js'
import {qualityReview} from './quality.js'

test('PM-29 to PM-31: genuine multicase run, one ID per case, no signoff',()=>{
  const cwd=fileURLToPath(new URL('.',import.meta.url))
  const argv=['--trust','quality.test.mjs']
  const cli=(...args)=>JSON.parse(execFileSync(process.execPath,['quality-run.mjs',...args,...argv],{cwd,timeout:10000}))
  const version='2.5.0',hash=s=>createHash('sha256').update(s).digest('hex')
  const context={rootHash:hash(cwd.slice(0,-1)),version,digest:cli('preview',version).baseline.digest,actor:'audit',baseline:hash('fixture-revision')}
  const report=cli('run',version,context.digest)
  const events=qualityEvidence(report,context)
  assert.ok(events.length>=5)
  const requirements=[{id:'PM-31',cases:events.map(e=>e.case)}]
  const review=qualityReview({...context,requirements,events})
  assert.equal(review.readyForReview,true);assert.equal(review.signed,false)
  for(const override of [{version:'2.6.0'},{rootHash:hash('other')},{digest:hash('stale')}])assert.throws(()=>qualityEvidence(report,{...context,...override}),/SCOPE/)
  for(const override of [{status:'failed'},{complete:false},{cases:[]},{summaries:[]},{exitCode:1}])assert.throws(()=>qualityEvidence({...report,...override},context))
  const bad=structuredClone(report);bad.cases[1].id=bad.cases[0].id
  assert.throws(()=>qualityEvidence(bad,context),/CASE/)
})
