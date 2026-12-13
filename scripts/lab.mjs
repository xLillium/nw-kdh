import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts',args.out||'early')
await mkdir(out,{recursive:true})
const [width,height]=(args.size||'1366x768').split('x').map(Number)
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
try{
  const page=await browser.newPage({viewport:{width,height},hasTouch:args.mobile==='1',isMobile:args.mobile==='1'})
  await page.routeWebSocket('**/*',()=>{})
  const issues=[]
  page.on('console',m=>{if(!['debug','info'].includes(m.type())){console.log(m.type(),m.text().slice(0,1090));issues.push(m.text())}})
  page.on('pageerror',m=>{console.log('ERROR',m);issues.push(m.toString())})
  const url=new URL('/tests/lab.html',args.url||'http://127.0.0.1:5188')
  for(const [k,v] of Object.entries(args))url.searchParams.set(k,v)
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000})
  const t=Date.now()
  await page.waitForFunction(()=>window.lab,{},{timeout:55000})
  console.log('Load '+(Date.now()-t)+' ms')
  const result=[]
  for(const t of (args.times||'0,1.8,3.8,7.2,11.3,20,28.6').split(',').map(Number)){
    const state=await page.evaluate(async t=>{
      await new Promise(requestAnimationFrame)
      return window.lab.seek(t)
    },t)
    if(state.triangles<1000)throw new Error('Empty frame at '+t)
    result.push(state);console.log(JSON.stringify(state))
    const file=path.join(out,'s'+(args.stage||0)+'-'+String(t).padStart(4,'0')+'.png')
    await page.screenshot({path:file,timeout:22000})
  }
  if(args.clips){
    const sample=await page.evaluate(n=>window.lab.clips(n),Number(args.clips))
    const sorted=sample.frames.slice(5).sort((a,b)=>a-b)
    const avg=sorted.reduce((a,b)=>a+b)/sorted.length
    console.log('Median', sorted[sorted.length>>1], 'p95',sorted[sorted.length*.95|0],'fps',1000/avg)
    result.push(sample)
  }
  await writeFile(path.join(out,'capture'+(args.stage||0)+'.json'),JSON.stringify({result,issues},null,2))
}finally{await browser.close()}
