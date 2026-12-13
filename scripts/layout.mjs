import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import path from 'node:path'
const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts',args.out||'layout')
await mkdir(out,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
try {
 for(const touch of [false,true]){
   const sizes=(touch?(args.touch??'390x844,844x390,375x667,768x1024'):(args.desktop??'1440x900,1280x720,1024x768,1920x1080')).split(',').filter(Boolean)
   if(!sizes.length)continue
   const page=await browser.newPage({hasTouch:touch,isMobile:touch,deviceScaleFactor:1})
   page.on('console',m=>{if(['error','warning'].includes(m.type()))console.log(m.type(),m.text().slice(0,480))})
   page.on('pageerror',m=>console.log('ERROR',m))
   const url=new URL(args.url||'http://127.0.0.1:5188')
   if(args.backend)url.searchParams.set('backend',args.backend)
   await page.routeWebSocket('**/*',()=>{})
   await page.goto(url.href,{waitUntil:'load',timeout:45000})
   await page.waitForFunction(()=>document.querySelector('#now svg'))
   for(const size of sizes){
     const [width,height]=size.split('x').map(Number)
     await page.setViewportSize({width,height})
     const snap=async label=>{
       await page.evaluate(async()=>{await Promise.all([document.fonts.ready,...Array.from(document.images).map(i=>i.decode().catch(()=>{}))])})
       await page.waitForTimeout(120)
       await page.screenshot({path:path.join(out,label+'-'+size+'.png'),animations:'disabled'})
       const problems=await page.evaluate(()=>{
         const errors=[]
         for(const btn of document.querySelectorAll('button,a,select,input')){
           const b=btn.getBoundingClientRect()
           if(!b.width||!b.height)continue
           if(btn.textContent.trim()&&btn.scrollWidth>btn.clientWidth+6) errors.push('text width '+btn.outerHTML.slice(0,50))
           if(b.x<0||b.right>innerWidth)errors.push('outer width '+btn.outerHTML.slice(0,50))
           if(b.top<0||b.bottom>innerHeight) {
             let node=btn.parentElement
             while(node&& !/scroll|auto/.test(getComputedStyle(node).overflowY))node=node.parentElement
             if(!node)errors.push('outer height '+btn.outerHTML.slice(0,50))
           }
         }
         return errors
       })
       console.log(size,label,problems)
     }
     await snap('home')
     for(const name of (args.panels||'').split(',').filter(Boolean)){
       const path=name.split('/')
       for(const entry of path)await page.locator('.view:not([inert]) [data-go="'+entry+'"]:visible').first().click()
       await snap(path.at(-1))
       while(!await page.locator('#home:not([inert]):visible').count()){
         await page.keyboard.press('Escape')
         if(!path.pop())throw new Error('Navigation stuck on '+name)
       }
     }
   }
   await page.close()
 }
}finally{await browser.close()}
