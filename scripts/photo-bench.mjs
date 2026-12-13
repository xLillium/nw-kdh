import { chromium } from '@playwright/test'
import path from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts/photos',args.out||'lens')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||(process.platform==='win32'?'chrome':'chromium'),
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
const issues=[]
const summary=(rows,k)=>{
  const sorted=rows.flatMap(r=>r[k]).sort((a,b)=>a-b)
  return [0,.5,.95,1].map(n=>Number(sorted[Math.floor((sorted.length-1)*n)].toFixed(2)))
}
try{
  const [width,height]=(args.size||'1024x576').split('x').map(Number)
  const page=await browser.newPage({viewport:{width,height},hasTouch:args.mobile==='1',
    isMobile:args.mobile==='1',deviceScaleFactor:args.mobile==='1'?2:1,acceptDownloads:true})
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text().slice(0,320))})
  page.on('pageerror',m=>issues.push(String(m)))
  await page.routeWebSocket('**/*',()=>{})
  const url=new URL('/?test=1',args.url||'http://127.0.0.1:5188')
  if(args.backend)url.searchParams.set('backend',args.backend)
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000})
  await page.waitForFunction(()=>window.game,{},{timeout:20000})
  for(const id of (args.stage||'0,1,2,3').split(',')){
    const plan=await page.evaluate(async({stage,mega,quality})=>{
      const {Run}=await import('/src/run/Run.ts')
      const {Recorder}=await import('/src/run/records.ts')
      const {pace}=await import('/tests/pacer.ts')
      const g=window.game
      if(quality)g.pref.quality=quality
      const race=new Run(stage),record=new Recorder(race)
      while(!race.hasEnded&&race.frame<32000)record.tick(pace(race,0,false,false,mega))
      if(!race.reached)throw new Error('incomplete route')
      g.pausedForTest=true
      const tape=record.finish()
      await g.start({replay:tape})
      if(!g.arena||g.page==='error')throw new Error('stage not loaded')
      document.getElementById('hud').hidden=true
      return {duration:tape.frames/120,times:tape.splits.flatMap((v,i)=>{
        const start=i?tape.splits[i-1].time:0
        return [.37,.65,.88].map(f=>+(start+(v.time-start)*f).toFixed(3))
      }).concat([+(tape.time+1.25).toFixed(3)])}
    },{stage:+id,mega:args.mega==='1',quality:args.q})
    const frames=(args.times?args.times.split(',').map(Number):plan.times)
    const data=[]
    for(let i=0;i<frames.length;i++){
      const t=frames[i]
      const r=await page.evaluate(async({t,steps,turns,visible})=>{
        const g=window.game,arena=g.arena,now=()=>performance.now()
        let start=now()
        g.seek(t)
        const first=now()-start
        const latency=[]
        for(let i=0;i<steps;i++){
          start=now()
          g.seek(t+(i%2===0?1/120:0))
          latency.push(now()-start)
        }
        start=now()
        const lens=arena.photo()
        const setup=now()-start
        const frame=[],critical=[],compose=[]
        for(const name of ['side','wide','portrait']){
          const before=now()
          lens.choose(name)
          compose.push(now()-before)
          for(let index=0;index<turns;index++){
            const start=now()
            lens.frame(lens.az+Math.PI*2*index/turns,lens.el)
            const duration=now()-start
            frame.push(duration)
            if(!index)critical.push({name,ms:duration,clear:lens.cached.dist,radius:lens.radius})
          }
        }
        if(visible){
          lens.choose('portrait')
          await new Promise(resolve=>requestAnimationFrame(()=>{
            lens.render(false)
            requestAnimationFrame(resolve)
          }))
        }
        lens.restore()
        return {event:g.race.eventName,time:t,first,latency,setup,compose,frame,critical,obstacles:lens.obstacles.length}
      },{t,turns:+(args.turns||14),steps:+(args.steps||4),visible:args.shots==='1'})
      data.push(r)
      if(args.shots==='1')await page.screenshot({path:path.join(out,'s'+id+'-'+String(i).padStart(2,'0')+'.png'),scale:'css'})
    }
    await writeFile(path.join(out,'stage-'+id+'.json'),JSON.stringify(data,null,2))
    const result={id,first:summary(data,'first'),repeat:summary(data,'latency'),setup:summary(data,'setup'),compose:summary(data,'compose'),turn:summary(data,'frame')}
    console.log(JSON.stringify(result))
  }
}finally{await browser.close()}
if(issues.length)throw Error(issues.slice(0,3).join(' / '))
