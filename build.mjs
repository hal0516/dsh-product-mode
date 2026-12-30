import {readFileSync, writeFileSync} from 'node:fs'
import {Script} from 'node:vm'
const read = name => readFileSync(new URL(name,import.meta.url),'utf8')
const model = `const boardModel = (()=>{const module={exports:{}};\n${read('board.js')}\nreturn module.exports})()`
const output = read('mount.js').replace('/*OVERVIEW*/',()=>[model,read('reader.js'),read('workbench.js'),read('selftest.js'),read('overview.js')].join('\n'))
new Script(output)
writeFileSync(new URL('dashboard/client.js',import.meta.url),output)
