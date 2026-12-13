/** Production optimizations, real shaders and a repeatable controller tape.
 * The profile build has a separate entry that is excluded from normal builds. */
import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { preview } from 'vite'

const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts/profiles',args.out||'latest')
await mkdir(out,{recursive:true})
const cases={
  desktop:[1600,900,1,'auto','webgpu',false],
  phone:[390,844,2.75,'auto','webgpu',true],
  fallback:[1366,768,1,'auto','webgl',false],
  budget:[844,390,2.5,'fast','webgl',true],
  cinema:[1920,1080,1,'high','webgpu',false],
  tablet:[768,1024,2,'auto','webgl',true],
}
const previewServer=await preview({mode:'profile',build:{outDir:'artifacts/profile-build'},
  preview:{host:'127.0.0.1',port:4198,strictPort:true}})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding','--enable-precise-memory-info']})
try{
  for(const name of (args.tier||'desktop,phone,budget').split(',')){
    const [width,height,dpr,quality,backend,mobile]=cases[name]
    const page=await browser.newPage({viewport:{width,height},hasTouch:mobile,isMobile:mobile,deviceScaleFactor:dpr})
    const errors=[]
    page.on('console',m=>{if(m.type()==='error')errors.push(m.text().slice(0,397))})
    page.on('pageerror',m=>errors.push(m.toString()))
    page.on('response',m=>{if(m.status()>=400)errors.push(m.status()+' '+m.url())})
    for(const stage of (args.stage||'1').split(',')){
      const url=new URL('/tests/lab.html','http://127.0.0.1:4198')
      url.search=new URLSearchParams({stage,q:quality,backend,timestamps:'yes'})
      const entered=Date.now()
      await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000})
      await page.waitForFunction(()=>window.lab,{},{timeout:55000})
      const loadMs=Date.now()-entered
      const samples=[]
      for(const t of (args.times||'.73,10.6,22.94,28.5,35.81').split(',').map(Number)){
        const sample=await page.evaluate(async t=>{
          // A scene pass updates once per animation frame. A second seek on
          // the same paint would see only the final compositing quad.
          await new Promise(requestAnimationFrame)
          const {arena,seek}=window.lab
          const gfx=arena.gfx
          const costs={},restore=[]
          let materialCount=0
          const materials=new Set()
          // Count actual draws per object, including the reflection view.
          gfx.scene.traverse(o=>{
            if(!o.isMesh&&!o.isPoints&&!o.isLine)return
            const prior=o.onBeforeRender
            restore.push(()=>o.onBeforeRender=prior)
            o.onBeforeRender=function(renderer,scene,camera,geometry,mat,group) {
              const view=camera===gfx.camera?'direct':'other'
              const count=group?.count??geometry.index?.count??geometry.attributes.position.count
              const range=Math.min(count,geometry.drawRange.count)
              const instances=geometry.isInstancedBufferGeometry?geometry.instanceCount:o.isInstancedMesh?o.count:1
              const tris=o.isMesh?range/3*instances:0
              const partName=(o.name||o.parent?.name||'unnamed').split(' • ')[0].replace(/^Grip |^Rig /,'')
              const label=partName==='Stands'?partName+'/'+mat.name:partName
              const part=costs[label]??={calls:0,direct:0,other:0}
              part.calls++
              part[view]+=Math.round(tris)
              if(!materials.has(mat)){materials.add(mat);materialCount++}
              prior?.apply(this,arguments)
            }
          })
          const state=seek(t)
          restore.forEach(fn=>fn())
          if(!materialCount||state.triangles<1000)throw new Error('Empty draw sample at '+t)
          const memory={...gfx.renderer.info.memory}
          const heapBytes=performance.memory?.usedJSHeapSize??0
          const samples=gfx.frame.renderTarget.samples
          return {t,state,memory,heapBytes,materialCount,samples,costs}
        },t)
        samples.push(sample)
        if(args.images==='1')await page.screenshot({path:path.join(out,name+'-'+stage+'-'+t+'.png'),scale:'css'})
      }
      const timing=await page.evaluate(async ({seconds,n})=>{
        const {arena,frame,seek}=window.lab
        const renderer=arena.gfx.renderer
        const ts=!!renderer.backend.trackTimestamp
        const paint=()=>new Promise(requestAnimationFrame)
        const resolve=()=>ts?renderer.resolveTimestampsAsync('render'):null
        const percentile=(a,p)=>a[Math.min(a.length-1,Math.floor(a.length*p))]
        function summary(samples){
          const times=samples.filter(t=>Number.isFinite(t)&&t>=0).sort((a,b)=>a-b)
          const num=x=>Math.round(x*100)/100
          const avg=times.reduce((n,t)=>n+t,0)/times.length
          return times.length?{n:times.length,mean:num(avg),p50:num(percentile(times,.5)),
            p95:num(percentile(times,.95)),p99:num(percentile(times,.99)),peak:num(times.at(-1))}:null
        }
        await paint()
        seek(seconds)
        await resolve()
        const frameTimes=[],gpuTimes=[],cpuTimes=[]
        for(let i=0;i<32;i++){await paint();frame(2);await resolve()}
        const begin=performance.now()
        let last=begin
        const pending=[]
        for(let i=0;i<n;i++){
          await paint()
          const start=performance.now()
          frame(2)
          const end=performance.now()
          frameTimes.push(start-last);last=start;cpuTimes.push(end-start)
          if(ts)pending.push(resolve().then(t=>gpuTimes.push(t)))
        }
        const fps=n*1000/(performance.now()-begin)
        await Promise.all(pending)
        return {fps:+fps.toFixed(1),display:summary(frameTimes),submit:summary(cpuTimes),gpu:summary(gpuTimes)}
      },{seconds:+(args.start||.73),n:+(args.frames||144)})
      const file=path.join(out,name+'-'+stage+'.json')
      const metrics={name,stage:+stage,width,height,dpr,quality,backend,mobile,loadMs,timing,samples,errors}
      await writeFile(file,JSON.stringify(metrics,null,2))
      const first=samples[0],value=first.state
      console.log(name,stage,value.backend,loadMs+'ms',value.width+'x'+value.height,first.samples+'x MSAA',
        timing.fps+' fps','GPU/CPU p50',timing.gpu?.p50,timing.submit.p50,'RAF p95',timing.display.p95)
      console.log(samples.map(s=>s.state.calls+'/'+Math.round(s.state.triangles/1000)+'k').join(' '),
        'mem MB',Math.round(first.memory.texturesSize/1e6),Math.round(first.memory.attributesSize/1e6),Math.round(first.heapBytes/1e6))
      if(errors.length){console.error(errors.slice(0,4));process.exitCode=1}
    }
    await page.close()
  }
} finally {
  await browser.close()
  await previewServer.close()
}
