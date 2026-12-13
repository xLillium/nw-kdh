/** Cross-engine performance and interaction check. A real WebKit process on
 * Windows is a useful engine check, but it does not duplicate an iPhone GPU. */
import * as browsers from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { strict as assert } from 'node:assert'
import { PNG } from 'pngjs'

const flags=Object.fromEntries(process.argv.slice(2).map(key=>key.split(/=(.*)/s)))
const location=new URL(flags.url||'http://127.0.0.1:5188/')
location.searchParams.set('inspect','1')
if(flags.backend)location.searchParams.set('backend',flags.backend)
const directory=path.resolve('artifacts/engines',flags.out||'latest')
await mkdir(directory,{recursive:true})
const duration=Number(flags.duration||12)
const stage=Number(flags.stage||0)
async function measure(engine,quality){
  const mobile=flags.touch===undefined?engine==='webkit':flags.touch==='1'
  const name=[engine,quality,mobile?'touch':'keyboard'].join('-')
  const file=tag=>path.join(directory,name+tag)
  const {chromium,webkit,firefox}=browsers
  const browser=await ({chromium,webkit,firefox})[engine].launch(engine==='chromium'?{channel:process.env.CHROME_CHANNEL||'chrome'}:{})
  const width=Number(flags.width||(mobile?390:1280)),height=Number(flags.height||(mobile?844:720))
  const report={engine,version:browser.version(),url:location.href,mobile,width,height,quality,stage,
    scenarios:[],errors:[],warnings:[]}
  const bad=m=>{if(report.errors.length<30)report.errors.push(String(m).slice(0,1600))}
  try{
    const page=await browser.newPage({viewport:{width,height},isMobile:mobile&&engine!=='firefox',hasTouch:mobile,
      deviceScaleFactor:Number(flags.dpr||(mobile?2:1))})
    page.setDefaultTimeout(15500)
    page.on('pageerror',err=>bad(err.stack||err))
    page.on('console',m=>{
      if(m.type()==='error')bad(m.text())
      else if(m.type()==='warning'&&report.warnings.length<16)report.warnings.push(m.text().slice(0,540))
    })
    page.on('requestfailed',req=>{
      if(!/abort|cancel/i.test(req.failure()?.errorText||'')&&!req.url().startsWith('blob:'))bad(req.url())
    })
    await page.routeWebSocket('**/*',()=>{})
    if(quality!=='auto')await page.addInitScript(quality=>{
      localStorage.setItem('ninja-rush/preferences/v1',JSON.stringify({quality}))
    },quality)
    const observe=()=>page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__.state)
    // Sample the composited browser image. WebKit can produce valid GL
    // pixels and advancing counters while presenting an empty canvas.
    const snap=async(tag,scene=true)=>{
      const png=await page.screenshot({path:file('-'+tag+'.png'),scale:'css',timeout:22000})
      if(!scene)return
      const {width:w,height:h,data}=PNG.sync.read(png)
      let n=0,sum=0,sumSq=0
      for(let y=Math.floor(h*.38);y<h*.62;y+=2)for(let x=Math.floor(w*.18);x<w*.82;x+=2){
        const k=(y*w+x)*4
        const l=(data[k]*.2126+data[k+1]*.7152+data[k+2]*.0722)
        n++;sum+=l;sumSq+=l*l
      }
      const deviation=Math.sqrt(Math.max(0,sumSq/n-(sum/n)**2))
      ;(report.pictures??=[]).push({tag,w,h,mean:+(sum/n).toFixed(2),deviation:+deviation.toFixed(2)})
      if(deviation<10)bad('The visible scene looks blank at '+tag)
    }
    const button=key=>page.locator('.view:not([inert]) [data-go="'+key+'"]:visible').first()
    const hit=async key=>mobile?button(key).tap():button(key).click()
    const until=async screen=>{
      await page.waitForFunction(screen=>[screen,'error'].includes(window.__THREE_GAME_DIAGNOSTICS__?.state.page),screen,{timeout:50000})
      if((await observe()).page==='error')throw new Error(await page.locator('#overlay').innerText())
    }
    const start=Date.now()
    const response=await page.goto(location.href,{waitUntil:'domcontentloaded',timeout:30000})
    assert.equal(response.status(),200)
    await until('home')
    report.homeMs=Date.now()-start
    report.capabilities=await page.evaluate(()=>({gpu:!!navigator.gpu,isTouch:matchMedia('(pointer:coarse)').matches,
      userAgent:navigator.userAgent,threads:navigator.hardwareConcurrency,devicePixelRatio}))
    await hit('courses')
    await hit('course-'+stage)
    const t=Date.now()
    await hit('preview')
    await until('replay')
    report.firstSceneMs=Date.now()-t
    const frames=await page.evaluate(async duration=>{
      const samples=[]
      let first,prev
      return await new Promise(resolve=>{
        function next(ms){
          const {state:s,renderer:r}=window.__THREE_GAME_DIAGNOSTICS__
          if(first===undefined)first=ms
          if(prev!==undefined)samples.push([ms-first,ms-prev,s.frame,s.at,r?.dpr,r?.calls,r?.triangles,r?.bloom,r?.focus,s.playing,r?.textures])
          prev=ms
          if(ms-first>=duration*1000||s.page==='error')resolve(samples)
          else requestAnimationFrame(next)
        }
        requestAnimationFrame(next)
      })
    },duration)
    report.series=frames
    const percent=(a,p)=>a[Math.min(a.length-1,Math.floor(a.length*p))]
    function block(t0,t1){
      const samples=frames.filter(([x])=>x>=t0&&x<t1)
      if(!samples.length)return
      const time=samples.map(v=>v[1]).sort((a,b)=>a-b)
      const avg=time.reduce((s,n)=>s+n,0)/time.length
      const last=samples.at(-1)
      return {elapsed:[t0,t1],n:time.length,fps:+(1000/avg).toFixed(2),p50:+percent(time,.5).toFixed(1),p95:+percent(time,.95).toFixed(1),
        p99:+percent(time,.99).toFixed(1),stall:time.filter(t=>t>50).length,dpr:last[4],calls:last[5],triangles:last[6],bloom:last[7],focus:last[8]}
    }
    report.windows=Array.from({length:Math.ceil(duration/2)},(_,i)=>block(i*2000,(i+1)*2000))
    report.settled=block(duration*500,duration*1000+1)
    if(!report.settled||frames.at(-1)[2]<=frames[0][2])throw new Error('Replay did not advance')
    report.scenarios.push('preview')
    await snap('preview')
    const preview=await observe()
    report.renderer=preview.render
    console.log(name,preview.render.backend,'load',report.firstSceneMs+'ms','2s FPS',report.windows.map(w=>w?.fps).join(' → '),
      'settled',JSON.stringify(report.settled))
    if(flags.play!=='0'){
      await hit('stop')
      await until('courses')
      await hit('play')
      await until('game')
      if(!mobile||!(await observe()).active)await page.keyboard.down('w')
      await page.waitForFunction(()=>{const s=window.__THREE_GAME_DIAGNOSTICS__.state;return s.active.hot&&s.active.key==='jump'})
      const first=await observe()
      if(mobile)await page.touchscreen.tap(...await page.locator('#jump-key').evaluate(el=>{
        const r=el.getBoundingClientRect()
        return [r.left+r.width/2,r.top+r.height/2]
      }))
      else await page.keyboard.press('Space')
      await page.waitForFunction(()=>['air','hold','fall','splash'].includes(window.__THREE_GAME_DIAGNOSTICS__.state.phase))
      const jumped=await observe()
      report.jump={before:first.frame,after:jumped.frame,phase:jumped.phase}
      assert.equal(jumped.falls,0,'Missed first jump')
      assert.equal(jumped.phase,'air')
      report.scenarios.push('jump')
      await snap('jump')
      if(!mobile)await page.keyboard.up('w')
      await hit('pause')
      await until('pause')
      await page.setViewportSize({width:height,height:width})
      await page.waitForTimeout(300)
      await snap('rotated',false)
      await hit('back')
      await until('game')
      await page.waitForTimeout(140)
      await snap('resume')
      report.scenarios.push('rotate','resume')
    }
    if(report.errors.length)throw new Error(report.errors[0])
    console.log(name,'passed',report.scenarios.join(', '),'warnings',report.warnings.length)
  }catch(e){bad(e.message);console.error(name,String(e).slice(0,300));process.exitCode=1}
  finally{
    await writeFile(file('.json'),JSON.stringify(report,null,2))
    await browser.close()
  }
}
for(const engine of (flags.engines||'webkit,firefox,chromium').split(',')){
  for(const quality of (flags.quality||'auto').split(','))await measure(engine,quality)
}
