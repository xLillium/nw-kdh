/** Capture a clean title screen for the public game link. Run with Vite open. */
import { chromium } from '@playwright/test'
import { fileURLToPath } from 'node:url'

const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
try{
  const page=await browser.newPage({viewport:{width:1200,height:630},deviceScaleFactor:1})
  await page.goto(process.argv[2]||'http://127.0.0.1:5188/',{waitUntil:'domcontentloaded'})
  await page.locator('#start').waitFor({state:'visible'})
  await page.addStyleTag({content:`
    #home .utilities,#home .links,#home button,#dust {display:none!important}
    #cover,.titleblock {animation:none!important}
    .titleblock {--mark:43vw;left:26.3%;top:49%}
    .titleblock:after {content:"5 COURSES     /     33 OBSTACLES";white-space:pre;margin-top:18px;
      color:#ffea84;font:900 italic 18px/1.1 var(--type);letter-spacing:.14em;text-shadow:0 2px 6px #000b}
  `})
  await page.evaluate(async()=>{
    await Promise.all([document.fonts.ready,...Array.from(document.querySelectorAll('#cover img,.mark'),img=>img.decode())])
  })
  await page.screenshot({path:fileURLToPath(new URL('../public/ninja-rush.jpg',import.meta.url)),quality:94,animations:'disabled'})
}finally{await browser.close()}
