/** Open genuine partial input tapes immediately before the final buzzer.
 * No game-specific test hooks, mutation of the result or forced awards. */
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
import { Run } from '../src/run/Run'
import { Recorder } from '../src/run/records'
import { seriesKey } from '../src/run/series'
import { pace } from '../tests/pacer'

const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts',args.out||'champions')
await mkdir(out,{recursive:true})
const seed=[0,1,2].map(id=>{
  const r=new Run(id,'elimination')
  const rec=new Recorder(r)
  while(!r.hasEnded&&r.frame<16000)rec.tick(pace(r,.04,true,true,args.mega==='1'))
  if(!r.reached)throw new Error(r.reason)
  return rec.finish()
})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
const issues:string[]=[]
try{
  for(const size of (args.sizes||'1280x720,390x844').split(',')){
    const [width,height]=size.split('x').map(Number)
    const touch=height>width||height<530
    const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:Number(args.dpr||1)})
    await page.routeWebSocket('**/*',()=>{})
    page.on('console',m=>{if(m.type()==='error')issues.push(m.text())})
    page.on('pageerror',m=>issues.push('ERROR '+m.stack))
    for(const id of (args.stages||'0').split(',').map(Number)){
      const live={...seed[id],frames:seed[id].frames-159}
      const cut=live.controls.findIndex((v,i)=>i%2===0&&v>=live.frames)
      if(cut>=0)live.controls=live.controls.slice(0,cut)
      const key=seriesKey('elimination')+'/active'
      const run=JSON.stringify({v:1,rounds:seed.slice(0,id),live})
      const url=new URL(args.url||'http://127.0.0.1:5188')
      if(args.backend)url.searchParams.set('backend',args.backend)
      await page.goto(url.href,{waitUntil:'domcontentloaded'})
      await page.evaluate(({key,run})=>localStorage.setItem(key,run),{key,run})
      await page.reload({waitUntil:'domcontentloaded'})
      const go=(cmd:string)=>page.locator(`.view:not([inert]) [data-go="${cmd}"]:visible`).first().click()
      await page.waitForSelector('#now svg',{state:'attached'})
      await go('series')
      await go('tour')
      await page.waitForSelector('.result',{timeout:24000})
      let start=Date.now()
      const shot=async(name:string)=>{
        const stats=await page.evaluate(()=>{
          const layer=document.querySelector<HTMLElement>('.layer')!
          const buttons=Array.from(layer.querySelectorAll('button'))
          return {diff:layer.scrollHeight-layer.clientHeight,overflow:buttons.filter(x=>x.scrollWidth>x.clientWidth+6).map(x=>x.dataset.go),
            bottom:Math.round(layer.clientHeight-Math.max(...buttons.map(x=>x.getBoundingClientRect().bottom)))}
        })
        console.log(size,id,name,stats)
        await page.screenshot({path:path.join(out,'s'+id+'-'+size+'-'+name+'.png')})
      }
      for(const t of (args.times||'2230').split(',').map(Number)){
        await page.waitForTimeout(Math.max(0,start+t-Date.now()))
        await shot(String(t))
      }
      if(args.lobby==='1'){
        await go('home');await go('series');await page.waitForTimeout(540);await shot('lobby')
        if(id===2){await go('standings');await page.waitForTimeout(540);await shot('board')}
      }
    }
    await page.close()
  }
}finally{await browser.close()}
if(issues.length){console.error(issues);process.exitCode=1}
