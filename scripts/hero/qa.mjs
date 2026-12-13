/** Local, isolated rig inspection. Bundled in memory and routed from disk.
 * Example: node scripts/hero/qa.mjs run jump vault hang */
import { readFile, mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { chromium } from '@playwright/test'
import { build } from 'vite'

const output = path.join('artifacts','hero')
const args=process.argv.slice(2)
const gpu=args.includes('--gpu')
const small=args.includes('--small')
const jobs=args.filter(a=>!a.startsWith('--'))
const bundle=await build({configFile:false, publicDir:false, logLevel:'error',
  resolve:{alias:[{ find: /^three$/, replacement: 'three/webgpu' }]},
  build:{write:false,target:'es2022',minify:false,rollupOptions:{input:'scripts/hero/studio.ts'}}})
const script=bundle.output.find(o=>o.isEntry).code
const chromePath=process.env.CHROME_PATH || (process.platform==='win32'?'C:/Program Files/Google/Chrome/Application/chrome.exe':undefined)
const browser=await chromium.launch({executablePath:chromePath,headless:true,args:[
  '--disable-background-timer-throttling','--disable-renderer-backgrounding','--enable-unsafe-webgpu',
  '--enable-unsafe-swiftshader','--ignore-gpu-blocklist',
]})
const page=await browser.newPage({viewport:{width:394,height:426}})
const url='http://127.0.0.1:59321/'
const index=url+'?gpu='+Number(gpu)+'&small='+Number(small)
const errors=[]
page.on('pageerror',e=>{errors.push(e.message);console.error(e)})
page.on('console',m=>{ if(['warning','error'].includes(m.type())) console.log(m.text().slice(0,650)) })
await page.route('**/*',async r=>{
  const u=r.request().url()
  if(u===url+'scene.js') return r.fulfill({contentType:'text/javascript',body:script})
  if(u===url+'hero/rumi.glb') return r.fulfill({contentType:'model/gltf-binary',body:await readFile('public/hero/rumi.glb')})
  if(u===index) return r.fulfill({contentType:'text/html',body:'<!doctype html><body><script type=module src="/scene.js"></script>'})
  return r.fulfill({status:404,body:''})
})
try {
  await mkdir(output,{recursive:true})
  await page.goto(index)
  await page.waitForFunction(()=>window.grid!==undefined,null,{timeout:15000})
  const backend=await page.evaluate(()=>window.backend)
  console.log(backend)
  const groups=jobs.length?jobs:args.includes('--race')?['0','1','2','3']:args.includes('--portrait')?['stage']:['idle','run','balance','land','slide','vault','jump','kick','fall','wall','spider','hang','grapple','salmon','rope','ledge','climb','mantle','buzzer']
  for(const action of groups){
    if(args.includes('--portrait')){
      const uri=await page.evaluate(()=>window.portrait())
      await writeFile(path.join(output,'portrait-'+action+'.jpg'),Buffer.from(uri.split(',')[1],'base64'))
      console.log('Portrait',action)
      continue
    }
    if(args.includes('--sequence')){
      const params=action.split(':').map(Number)
      const uri=await page.evaluate(a=>window.sequence(...a),params)
      await writeFile(path.join(output,'seq-'+params.join('-')+(small?'-small':'')+'.jpg'),Buffer.from(uri.split(',')[1],'base64'))
      console.log('Sequence',action)
      continue
    }
    if(args.includes('--race')){
      const interval=Number(args.find(a=>a.startsWith('--interval='))?.split('=')[1]||2)
      const bias=Number(args.find(a=>a.startsWith('--bias='))?.split('=')[1]||0)
      const focus=args.find(a=>a.startsWith('--focus='))?.split('=')[1]||''
      // Batch different approaches in one GLB load. A job of the form
      // 1:2:0.72:17 samples stage 1 at 60 Hz and writes race17 for analysis.
      const [id,rate=interval,shift=bias,outputId=id]=action.split(':').map(Number)
      const result=await page.evaluate(a=>window.race(...a),[id,rate,shift,focus])
      const size=2097152
      const chunks=[]
      for(let offset=0;offset<result.bytes;offset+=size){
        const chunk=await page.evaluate(a=>window.readPalette(...a),[offset,size])
        chunks.push(Buffer.from(chunk,'base64'))
      }
      await writeFile(path.join(output,'race'+outputId+'.bin'),Buffer.concat(chunks))
      await writeFile(path.join(output,'race'+outputId+'-data.json'),JSON.stringify(result))
      await writeFile(path.join(output,'bones.json'),JSON.stringify(result.names))
      console.log('Race',action,result.frames.length+' poses',result.ms.toFixed(3)+'ms')
      continue
    }
    if(args.includes('--measure')){
      const count=action==='climb'?739:action==='buzzer'?595:action==='finish'?733:action==='mantle'?465:action==='idle'?49:145
      const {names,ms,data}=await page.evaluate(([a,n])=>window.measure(a,n),[action,count])
      await writeFile(path.join(output,action+'.bin'),Buffer.from(data,'base64'))
      await writeFile(path.join(output,'bones.json'),JSON.stringify(names))
      console.log(action,count,ms.toFixed(3)+'ms')
      continue
    }
    const phase=action==='buzzer'?[0,.05,.106,.143,.4,.64,.8,1]:[0,.125,.25,.375,.5,.625,.75,.875]
    const first=action==='ledge'? -66: action==='idle'?155: action==='wall'? -94: 101
    const second=action==='idle'?42:action==='ledge'?24:action==='slide'?31: action==='wall'?31:174
    const frames=action==='victory'?[.4,.51,.55,.586,.62,.65,.68,.71,.752,.82,.92,1].map(t=>['buzzer',t,5,4])
      :[...phase.map(t=>[action,t,first,4]),...phase.filter((_,i)=>!(i%2)).map(t=>[action,t,second,11])]
    const uri=await page.evaluate(f=>window.grid(f),frames)
    await writeFile(path.join(output,action+(gpu?'-gpu':'')+(small?'-small':'')+'.jpg'),Buffer.from(uri.split(',')[1],'base64'))
    console.log(action)
  }
  const uri=await page.evaluate(()=>window.grid([['idle',0,169,4,0],['idle',0,169,4,1],['run',.23,24,7,0],['run',.23,24,7,1]]))
  await writeFile(path.join(output,'ghost.jpg'),Buffer.from(uri.split(',')[1],'base64'))
  await page.evaluate(()=>window.dispose())
  if(errors.length) throw Error(errors.join('\n'))
} finally {
  await browser.close()
}
