/** Check the two player downloads, the exact static payload and optionally
 * the public deployment. No credentials or Vercel CLI required. */
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
import { readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { unzipSync } from 'three/addons/libs/fflate.module.js'

const root=fileURLToPath(new URL('../',import.meta.url))
const dist=path.join(root,'dist')
const releases=path.join(root,'artifacts/release')
const checksum=bytes=>createHash('sha256').update(bytes).digest('hex')
const manifest=JSON.parse(await readFile(path.join(releases,'build.json'),'utf8'))
const checked=async name=>{
  const data=await readFile(path.join(releases,name))
  assert.equal(data.length,manifest[name].bytes,name+' size changed')
  assert.equal(checksum(data),manifest[name].sha256,name+' hash changed')
  return data
}
await checked('Ninja-Rush.html')
const archive=unzipSync(await checked('Ninja-Rush-Web.zip'))
const files=(await readdir(dist,{recursive:true,withFileTypes:true}))
  .filter(entry=>entry.isFile())
  .map(entry=>path.relative(dist,path.join(entry.parentPath,entry.name)).split(path.sep).join('/')).sort()
assert.deepEqual(files,Object.keys(archive).sort(),'dist and the web archive have different contents')
const hashes=new Map()
for(const key of files){
  assert(/^(?:index\.html|ninja-rush\.jpg|spark\.svg|THIRD-PARTY-NOTICES\.txt|(?:art|assets|audio|fonts|hero)\/[\w-]+\.(?:webp|mp3|woff2|glb|js|css|txt))$/.test(key),'Unexpected public path '+key)
  const sha=checksum(await readFile(path.join(dist,key)))
  assert.equal(sha,checksum(archive[key]),'Web archive differs at '+key)
  hashes.set(key,sha)
}
console.log('Verified both downloads and all',files.length,'static files.')
if(process.argv.includes('--public')){
  const base='https://ninja-rush-seoul.vercel.app/'
  const results=[]
  for(let i=0;i<files.length;i+=6){
    results.push(...await Promise.all(files.slice(i,i+6).map(async key=>{
      const response=await fetch(base+(key==='index.html'?'':key),{redirect:'error',signal:AbortSignal.timeout(20000)})
      const data=new Uint8Array(await response.arrayBuffer())
      const sha256=checksum(data)
      const ok=response.ok&&sha256===hashes.get(key)
      return {key,ok,status:response.status,bytes:data.byteLength,mime:response.headers.get('content-type'),sha256}
    })))
  }
  const bad=results.filter(entry=>!entry.ok)
  const report={base,ready:!bad.length,total:files.length,results}
  await writeFile(path.join(root,'artifacts/production-verify.json'),JSON.stringify(report,null,2))
  assert.deepEqual(bad,[],'Public site differs from dist')
  console.log('Verified',results.length,'public HTTPS responses,',results.reduce((n,r)=>n+r.bytes,0),'bytes.')
}
