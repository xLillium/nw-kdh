/** Build the ordinary streaming site and the single-page offline edition.
 * No binaries or local server are required on the player's machine. */
import { build } from 'vite'
import { mkdir, readFile, readdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { fileURLToPath } from 'node:url'
import { createHash } from 'node:crypto'
import { zipSync } from 'three/addons/libs/fflate.module.js'
import assert from 'node:assert/strict'

const root=fileURLToPath(new URL('../',import.meta.url))
const release=path.join(root,'artifacts/release')
await mkdir(release,{recursive:true})
const name='Ninja-Rush'
const notices=(await Promise.all([
  'node_modules/three/LICENSE','public/fonts/LICENSES.txt',
  'node_modules/@fontsource/black-han-sans/LICENSE','node_modules/@fontsource-variable/archivo/LICENSE'
].map(p=>readFile(path.join(root,p),'utf8')))).join('\n\n')
const mime={'.webp':'image/webp','.mp3':'audio/mpeg','.svg':'image/svg+xml','.glb':'model/gltf-binary',
  '.woff2':'font/woff2','.png':'image/png','.jpg':'image/jpeg','.webm':'video/webm'}
const type=key=>{
  const m=mime[path.extname(key)]
  if(!m)throw new Error('Unrecognised resource '+key)
  return m
}
const files=async dir=>{
  const map=new Map()
  for(const entry of await readdir(dir,{recursive:true,withFileTypes:true})){
    if(!entry.isFile())continue
    const location=path.join(entry.parentPath,entry.name)
    const key=path.relative(dir,location).split(path.sep).join('/')
    map.set(key,await readFile(location))
  }
  // Keep the embedded HTML payload and ZIP entries independent of OS order.
  return new Map([...map].sort(([a],[b])=>a<b?-1:a>b?1:0))
}
const summary={}
const save=async(filename,contents)=>{
  const data=Buffer.from(contents)
  await writeFile(path.join(release,filename),data)
  const sha256=createHash('sha256').update(data).digest('hex')
  summary[filename]={bytes:data.length,sha256}
  console.log(filename,(data.length/1e6).toFixed(2)+' MB',sha256.slice(0,12))
}
async function portable(){
  const dir=path.join(root,'artifacts/portable-build')
  if(!process.argv.includes('--reuse'))await build({root,mode:'portable',logLevel:'warn'})
  const f=await files(dir)
  const scripts=[...f.keys()].filter(k=>k.endsWith('.js'))
  assert.equal(scripts.length,1,'Portable games must have exactly one code bundle')
  const js=f.get(scripts[0]).toString().replace(/<\/script/gi,'<\\/script')
  assert(!/\bimport\(["']\.\//.test(js),'There is a split chunk in the portable game')
  let html=f.get('index.html').toString()
  const data=key=>{
    assert(f.has(key),'Missing file '+key)
    return 'data:'+type(key)+';base64,'+f.get(key).toString('base64')
  }
  html=html.replace(/<link rel="preload".+?>\s*/g,'')
    .replace(/<meta (?:property="og:|name="twitter:)[^>]+>\s*/g,'')
    .replace(/<script type="module"[^>]+><\/script>/,'')
    .replace(/href="\.\/spark.svg"/,()=>`href="${data('spark.svg')}"`)
    .replace(/(?:srcset|src)="\.\/(art\/[\w-]+\.webp)"/g,'data-cover="$1"')
    .replace(/<link rel="stylesheet"[^>]*href="\.\/([^"]+)"[^>]*>/g,(_,key)=>{
      const css=f.get(key).toString().replace(/url\((['"]?)([^'")]+)\1\)/g,(s,_,file)=>{
        if(file.startsWith('data:'))return s
        return 'url('+data(path.posix.join(path.posix.dirname(key),file))+')'
      })
      return '<style>'+css+'</style>'
    })
  const archive=[]
  for(const [key,bytes] of f) {
    if(!/^(?:art|hero|audio)\//.test(key)||key.endsWith('.txt'))continue
    if(/^(?:art\/(?:course-\d+|cup))\.webp$/.test(key))continue // inlined in CSS
    assert(/^[a-zA-Z0-9_./-]+$/.test(key))
    archive.push(`<script type="application/octet-stream" id="rush:${key}" data-mime="${type(key)}">${bytes.toString('base64')}</script>`)
  }
  assert(archive.length>16)
  assert(!/\b(?:src|href|srcset)=["']\.?\//.test(html),'File edition has paths to external files')
  const legal=notices.replace(/<\/script/gi,'<\\/script')
  html=html.replace('</body>',()=>archive.join('\n')+'\n<script type="text/plain" id="licenses">'+legal+
    '</script>\n<script type="module">'+js+'</script>\n</body>')
  await save(name+'.html',html)
}
async function site(){
  if(!process.argv.includes('--reuse'))await build({root,mode:'production',logLevel:'warn'})
  const dir=path.join(root,'dist')
  await writeFile(path.join(dir,'THIRD-PARTY-NOTICES.txt'),notices,'utf8')
  const f=await files(dir)
  assert(f.has('index.html')&&f.has('hero/rumi.glb')&&!f.has('tests/lab.html'))
  // ZIP stores wall time without a zone. Use its epoch in local time so a
  // second build has the same digest, even on a different time zone.
  const mtime=new Date(1980,0,1)
  const archive=Object.fromEntries([...f].map(([key,b])=>[key,[b,{mtime,level:/\.(?:mp3|webp|woff2)$/.test(key)?0:6}]]))
  await save(name+'-Web.zip',zipSync(archive))
}
if(!process.argv.includes('--site-only'))await portable()
if(!process.argv.includes('--portable-only'))await site()
if(Object.keys(summary).length===2)await writeFile(path.join(release,'build.json'),JSON.stringify(summary,null,2))
