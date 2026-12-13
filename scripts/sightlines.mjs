import { chromium } from '@playwright/test'
import path from 'node:path'
import { mkdir, writeFile } from 'node:fs/promises'
const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts/camera')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
const samples=[]
for(const hh of (args.hz||'60').split(',')){
  for(const mode of (args.modes||'chase,broadcast,profile').split(',')){
    for(const aspect of (args.aspect||'1.778,0.462,2.168').split(',')){
      for(const b of (args.bias||'0').split(',')){
        for(const entry of (args.window||'0').split(',')){
          samples.push({mode,aspect:+aspect,hz:+hh,bias:+b,reduced:args.reduce==='1',skip:args.skip==='1',pump:args.pump==='1',
            section:args.section,window:Number(entry),mega:args.mega==='1',peel:args.peel==='1'})
        }
      }
    }
  }
}
try {
  const page=await browser.newPage({viewport:{width:1280,height:720}})
  page.on('console',m=>{if(m.type()==='error')console.log(m.text().slice(0,420))})
  page.on('pageerror',m=>console.log('Error',m))
  await page.routeWebSocket('**/*',()=>{})
  const url=new URL('/tests/lab.html',args.url||'http://127.0.0.1:5188')
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000})
  await page.waitForFunction(()=>window.lab,{},{timeout:55000})
  for(const id of (args.stage||'0,1,2').split(',')){
    const start=Date.now()
    const result=await page.evaluate(async ({test,id})=>{
      const {inspectAngles}=await import('/tests/sightlines.ts')
      return inspectAngles(window.lab.arena,Number(id),test)
    },{test:samples,id})
    for(const row of result) {
      const bad=row.areas.filter(a=>a.tag==='blocked'||a.tag==='outside')
      const msg=bad.map(a=>a.tag[0]+a.start+'-'+a.end+' '+a.area+' '+a.worst).join('; ')
      console.log(id,row.mode,row.aspect,row.hz,row.bias,row.window||'','bad',row.bad,'HUD',row.privateFrames,'motion',row.maxTravel,'at',row.slip,msg.slice(0,290))
    }
    await writeFile(path.join(out,(args.out||'audit')+'-'+id+'.json'),JSON.stringify(result,null,2))
    console.log(((Date.now()-start)/1000).toFixed(1)+'s')
  }
}finally{await browser.close()}
