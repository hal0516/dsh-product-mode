import test from 'node:test'
import assert from 'node:assert/strict'
import fs from 'node:fs'
import path from 'node:path'
import {fileURLToPath} from 'node:url'
const root=path.dirname(fileURLToPath(import.meta.url))
const read=f=>fs.readFileSync(path.join(root,f),'utf8')
const json=f=>JSON.parse(read(f))
const exists=f=>fs.existsSync(path.join(root,f))

test('PM-48 GitHub URL install: root package is one DSH bundle for preset and workbench',()=>{
  const pkg=json('package.json'),dashboard=json('dashboard/package.json')
  const clientId=/id:\s*'([^']+)'/.exec(read('dashboard/client.js').slice(0,400))?.[1]
  assert.equal(pkg.name,'@local/product-dashboard')
  assert.equal(pkg.name,clientId)
  assert.equal(pkg.version,dashboard.version)
  assert.equal(pkg.type,undefined,'root .js must stay CommonJS')
  assert.deepEqual(pkg.dsh.client,dashboard.dsh.client)
  assert.deepEqual(pkg.dsh.bundle.patch,['preset/cordis.patch.yml','dashboard/cordis.patch.yml'])
  for(const file of pkg.dsh.bundle.patch){assert.ok(exists(file),file);assert.ok(pkg.files.includes(file),file);assert.match(read(file),/insert:/)}
  for(const file of ['index.mjs','dashboard/client.js','preset/cordis.patch.yml','dashboard/cordis.patch.yml'])assert.ok(pkg.files.includes(file),file)
  assert.equal(pkg.exports['./client'],'./dashboard/client.js')
  assert.equal(read(pkg.exports['.']),read('index.mjs'))
  assert.ok(exists(pkg.exports['./client']))
  assert.match(read('preset/cordis.patch.yml'),/id: preset-product-mode/)
  assert.match(read('dashboard/cordis.patch.yml'),/id: product-dashboard/)
  assert.match(read('dashboard/cordis.patch.yml'),/@local\/product-dashboard/)
})

test('PM-49 local two-package install still works beside the root bundle',()=>{
  const preset=json('preset/package.json'),dashboard=json('dashboard/package.json')
  assert.equal(preset.name,'@local/dsh-product-mode')
  assert.equal(preset.dsh.bundle.patch,'./cordis.patch.yml')
  assert.equal(dashboard.name,'@local/product-dashboard')
  assert.equal(dashboard.dsh.bundle.patch,'./cordis.patch.yml')
  assert.equal(dashboard.type,'module')
  assert.ok(exists('preset/cordis.patch.yml'))
  assert.ok(exists('dashboard/cordis.patch.yml'))
})
