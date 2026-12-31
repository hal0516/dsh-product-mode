// Run this trusted verifier separately, never a script from a proposed package.
// Local, stationary Linux trees only. Pins are for this development rehearsal.
import fs from 'node:fs'
import path from 'node:path'
import {homedir} from 'node:os'
import {createHash} from 'node:crypto'
import {spawnSync} from 'node:child_process'
import {fileURLToPath} from 'node:url'

export const pins=Object.freeze({
  'preset/cordis.patch.yml':'86bf34fc2bbc79eacc27a816261c7b73a83690c0a3870c2776d232e018b7ac7d',
  'preset/package.json':'b035fcada4610d826cf811b46e580dd5e226fca95e187591bbe42f420530d92b',
  'dashboard/package.json':'c4c6400ba6c8de4121155d5db8d673a67812d0bed6b70f9abd56e2f6213fb29b',
  'dashboard/index.js':'0bd44a9a8e05bc6f41d45d0fa01876bccccdb56cd1b4c2f5ed194bb83e91676e',
  'dashboard/cordis.patch.yml':'bbb9cb07c98fe9837a9ef937c6ccdfd15da0c49e260e088250add6b4b6eddde7',
  'dashboard/client.js':'b0fa8be4f35775915b7afe5815852ca238c4b583f83c400e1de0211c1fe00ef3',
  'board.js':'0ddad2d25d3f1ef042909e48b32bcc3013a3fef1e9a89ff4decc3fdc1e2e351d',
  'board-cli.mjs':'344062f770da2084fcfa58b5cd119c44563f29cce32e0238750556ca73b695f9',
  'dispatch.js':'9a20c171153db441318c9d87fc6d01cb635e7822562d724b567ca977573f1b9d',
  'team-run.mjs':'1700fe263fc04cad54b4577daece41d2d337caec4b3db3da71e0da54c02a4134',
  'product.py':'eca4e564cae430d511e13bb42beb618eaac23c57bc1982a15dbb64812af5c955',
  'V2.md':'0b9a221c94aaff2c3d854d42db42110a5bdc38e3c1bdbe72d3f362bc14615c56'
})
const hash=b=>createHash('sha256').update(b).digest('hex')
const source=path.dirname(fileURLToPath(import.meta.url))
const files=Object.keys(pins)
function snapshot(root,strict){
  const errors=[],stamp=[],matched=[]
  function walk(dir,prefix){
    const st=fs.lstatSync(dir,{bigint:true})
    if(!st.isDirectory()){errors.push('DIRECTORY:'+prefix);return}
    stamp.push([st.dev,st.ino,st.ctimeNs].join(':'))
    const names=new Set(files.filter(f=>f.startsWith(prefix)).map(f=>f.slice(prefix.length).split('/')[0]))
    if(strict||prefix){
      const listing=fs.opendirSync(dir)
      try{
        let entry
        while((entry=listing.readSync()))if(!names.has(entry.name)){errors.push('UNEXPECTED_ENTRY:'+prefix);break}
      }finally{listing.closeSync()}
    }
    for(const n of names){
      const key=prefix+n,p=path.join(dir,n)
      const s=fs.lstatSync(p,{bigint:true,throwIfNoEntry:false})
      if(!s){errors.push('MISSING:'+key);continue}
      if(!Object.hasOwn(pins,key)){walk(p,key+'/');continue}
      if(!s.isFile()||s.nlink!==1n||s.size>1048576n){errors.push('UNSAFE:'+key);continue}
      const fd=fs.openSync(p,fs.constants.O_RDONLY|fs.constants.O_NOFOLLOW|fs.constants.O_NONBLOCK)
      try{
        const live=fs.fstatSync(fd,{bigint:true})
        if(s.dev!==live.dev||s.ino!==live.ino||s.ctimeNs!==live.ctimeNs)throw Error('CHANGED')
        stamp.push([s.dev,s.ino,s.ctimeNs].join(':'))
        const bytes=Buffer.alloc(Number(s.size)+1)
        let size=0,nread
        while(size<bytes.length&&(nread=fs.readSync(fd,bytes,size,bytes.length-size)))size+=nread
        if(size!==Number(s.size)||fs.fstatSync(fd,{bigint:true}).ctimeNs!==s.ctimeNs)throw Error('CHANGED')
        if(hash(bytes.subarray(0,size))===pins[key])matched.push(key)
        else errors.push('DIFFERENT:'+key)
      }finally{fs.closeSync(fd)}
    }
  }
  walk(root,'')
  return {errors,stamp,matched}
}

// Probe only fixed system tools, never PATH entries from the package or its cwd.
function version(binary,args){
  const p=spawnSync('/usr/bin/'+binary,args,{cwd:'/',env:{PATH:'/usr/bin:/bin'},encoding:'utf8',timeout:3000})
  return p.status===0?p.stdout.trim():''
}
export function preflight(mode,root,dsh){
  const report={mode:mode==='source'?'source':'copy',expected:{preset:'1.0.0',dashboard:'2.5.0',engine:'^0.4.0-rc.1'},
    rehearsalDigest:hash(JSON.stringify(pins)),matched:[],errors:[],preflightPassed:false,
    releaseBlockers:['SOURCE_COMMIT_UNVERIFIED','RELEASE_ARTIFACT_UNVERIFIED',
      'ROLLBACK_NOT_VERIFIED','CLEAN_INSTALL_NOT_VERIFIED','PUBLICATION_NOT_AUTHORIZED'],
    releaseReady:false,authorized:false,installed:false,published:false}
  try{
    if(process.platform!=='linux'||!['source','copy'].includes(mode)||!path.isAbsolute(root)||root==='/'||root===homedir()||
      fs.realpathSync.native(root)!==root||(mode==='source'?root!==source:root===source||root.startsWith(source+'/')||source.startsWith(root+'/')))throw Error('ROOT')
    if(mode==='copy'){
      // An enclosing Node package may change .js from CommonJS to ESM.
      for(let dir=path.dirname(root);;dir=path.dirname(dir)){
        if(fs.lstatSync(path.join(dir,'package.json'),{throwIfNoEntry:false}))throw Error('PACKAGE_SCOPE')
        if(dir==='/')break
      }
    }
    const a=snapshot(root,mode==='copy')
    if(dsh!=='0.4.0-rc.2')a.errors.push('DSH_OUTSIDE_TESTED_MATRIX')
    if(!process.version.startsWith('v24.'))a.errors.push('NODE')
    if(!/^Python 3\.(?:[89]|[1-9]\d+)\./.test(version('python3',['-I','-B','--version'])))a.errors.push('PYTHON')
    if(!/^git version 2\./.test(version('git',['--version'])))a.errors.push('GIT')
    const b=snapshot(root,mode==='copy')
    if(fs.realpathSync.native(root)!==root||JSON.stringify(a.stamp)!==JSON.stringify(b.stamp)||JSON.stringify(a.matched)!==JSON.stringify(b.matched))throw Error('CHANGED')
    report.errors=[...new Set([...a.errors,...b.errors])];report.matched=b.matched
    report.preflightPassed=!report.errors.length&&b.matched.length===files.length
  }catch(e){report.errors=[['CHANGED','ROOT','PACKAGE_SCOPE'].includes(e.message)?e.message:'UNREADABLE']}
  return report
}
if(import.meta.main??(!!process.argv[1]&&fs.realpathSync(process.argv[1])===fileURLToPath(import.meta.url))){
  const [mode,root,dsh,...rest]=process.argv.slice(2)
  const result=preflight(rest.length?'invalid':mode,root,dsh)
  console.log(JSON.stringify(result));if(!result.preflightPassed)process.exitCode=2
}
