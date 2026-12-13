/** Compose the README header and album jacket from the game's title view.
 * Uses the bundled artwork and type. Requires the local Vite server. */
import { chromium } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import { fileURLToPath } from 'node:url'

const media=fileURLToPath(new URL('../docs/media/',import.meta.url))
await mkdir(media,{recursive:true})
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
async function shoot(name,width,height,css){
  const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
  await page.goto(process.argv[2]||'http://127.0.0.1:5188/',{waitUntil:'domcontentloaded'})
  await page.locator('#start').waitFor({state:'visible'})
  await page.addStyleTag({content:`
    #home .utilities,#home .links,#now,#dust {display:none!important}
    #cover,.titleblock,#start {animation:none!important}
    #home .titleblock{bottom:auto;transform:translate(-50%,-50%)}
    ${css}
  `})
  await page.evaluate(async()=>{
    await Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('#cover img,.mark'),img=>img.decode())])
  })
  await page.screenshot({path:media+name+'.jpg',quality:94,animations:'disabled'})
  await page.close()
}
try{
  await shoot('seoul',1800,544,`
    #cover img {object-position:68% 24%}
    #home .titleblock {--mark:32vw;left:25.5%;top:50%}
    #home #start {margin:1vw 0 0;padding:0;width:21vw;height:3.85vw;font-size:1.55vw;gap:.92vw}
    #home #start span {font-size:0;white-space:nowrap;margin:0}
    #home #start span:after {content:"Play in browser";font:900 italic 1.39vw/1 var(--type)}
    #home #start i {position:static;display:flex;font-size:1.65vw}
  `)
  await shoot('soundtrack',1080,1080,`
    #cover img {object-position:50% 5%}
    #home #start,.brandline {display:none}
    #home:before{background:linear-gradient(0deg,#100733eb 0%,#210c57a6 15%,transparent 51%)}
    #home .titleblock {--mark:56vw;left:50%;top:76.5%}
    #home .titleblock:after{content:"ORIGINAL GAME SOUNDTRACK";font:900 italic 2.45vw/1.1 var(--type);letter-spacing:.135em;
      display:block;white-space:nowrap;color:#fff4af;margin-top:1.8vw;text-shadow:0 2px 6px #000b}
  `)
}finally{await browser.close()}
