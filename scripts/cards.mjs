/** Wide stills for the course menu. Each camera is evaluated against the
 * real arena at a recorded 120 Hz pose. See --apply to update the prints. */
import { chromium } from '@playwright/test'
import path from 'node:path'
import { mkdir } from 'node:fs/promises'
import { execFileSync } from 'node:child_process'
const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts',args.out||'banners')
await mkdir(out,{recursive:true})
// Seconds, eye (right, up, forward), target (right, up, forward), FOV,
// subject offset from centre, roll and exposure compensation.
const scenes=[
  [
    [.33,.693,1.56,1.031,0,1.38,0,31,.298,-.077],
    [1.73,2.94,1.06,2.01,0,1.16,.19,32,.206,-.046],
    [2.77,-4.21,2.27,-1.92,0,.92,0,32,.201,-.045],
    [10.47,2.76,.417,2.29,0,1.27,.064,32,.228,.062],
    [26.43,4.23,1.56,-3.22,0,1.17,0,38,.22,.043],
    [27.75,4.25,1.57,-1.54,0,1.86,0,42,.22,.014],
    [31.77,2.39,1.78,-1.74,0,1.43,0,29,.218,-.044],
  ],[
    [1.62,-2.61,.87,2.16,0,1.26,.072,32,.19,.012],
    [2.69,3.8,3.53,-3.83,0,.372,.188,32,.214,.059],
    [3.41,-5.013,1.93,-2.843,0,.67,.221,32,.224,-.048],
    [15.76,-4.58,-.16,2.07,0,1.56,.16,39,.2,-.067],
    [16.74,3.98,-.742,2.77,0,1.61,.274,38,.262,.057],
    [24.59,-4.22,-.03,1.4,0,1.18,.34,31,.209,.029],
    [30.74,-2.03,1.16,.88,0,1.368,.262,31.29,.237,.0],
  ],[
    [1.77,2.8,.313,2.17,0,1.15,.146,32,.281,.047],
    [3.89,-4.1,.369,1.99,0,1.14,.11,35,.194,.053],
    [8.244,.053,1.41,3.58,0,.94,0,37,.207,.061],
    [12.13,3.67,-.23,1.79,0,1.13,.37,35,.218,-.076],
    [13.23,-4.56,-.63,2.76,0,1.414,0,35,.203,-.072],
    [18.06,-2.41,.7,1.26,0,1.041,.076,37,.225,.064],
    [42.21,-2.016,.87,1.34,0,1.326,0,34,.227,.03],
  ],[
    [1.23,7.44,6.39,-5.13,0,12.49,11.38,57,.226,-.093],
    [2.12,0,1.3,2.451,0,1.27,.195,32,.226,.069],
    [4.71,.059,.98,2.281,0,1.17,0,33,.166,-.05],
    [10.78,.086,.766,2.037,0,1.29,0,37,.28,-.029],
    [12.11,.61,.189,-3.281,0,1.04,0,42,.223,.057],
    [19.42,-3.016,.742,1.57,0,1.286,0,33,.224,-.024],
    [21.72,3.719,.71,2.4,0,1.17,.23,36,.196,.082],
  ],[
    [1.71,3.361,1.68,1.75,0,1.24,.155,32,.232,-.043],
    [2.41,4.147,2.961,-2.908,0,.734,0,35,.23,.033],
    [3.436,3.45,3.869,2.117,0,.314,.01,35,.256,.024],
    [7.634,4.78,.642,1.95,0,.69,.34,31,.202,.028],
    [8.463,4.114,.213,2.826,0,.701,.22,31,.242,.067],
    [12.083,3.788,-.114,2.069,0,1.226,.141,32,.207,-.051],
    [23.841,3.635,.791,3.178,0,1.023,.211,29,.237,.018],
    [24.513,2.13,.732,2.103,0,1.265,.211,33,.299,-.023],
    [25.513,3.13,.883,2.083,0,1.111,.189,34,.227,.032],
    [35.738,3.163,.558,2.782,0,1.019,.374,36,.222,-.035],
    [37.02,3.665,.485,3.313,0,.989,.15,26,.238,.053],
    [42.79,3.74,.65,2.486,0,1.069,.23,29,.239,.027],
    [43.12,3.45,.885,2.327,0,1.064,.21,27,.208,-.03],
    [43.814,2.641,1.425,1.911,0,1.179,.21,28,.241,.052],
  ],
]
const picks=(args.pick||'0,4,0,3,7').split(',').map(Number)
const apply=process.argv.includes('--apply')
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||(process.platform==='win32'?'chrome':'chromium'),
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
try{
  const page=await browser.newPage({viewport:{width:1656,height:552}})
  page.on('pageerror',m=>console.log('Error',m))
  await page.routeWebSocket('**/*',()=>{})
  const url=new URL('/tests/lab.html',args.url||'http://127.0.0.1:5188')
  for(const [stage,shots] of scenes.entries()){
    if(args.stage&&!args.stage.split(',').includes(String(stage)))continue
    url.search='stage='+stage+'&mega=1&pump=1&skip=1&q=high&camera=director'
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000})
    await page.waitForFunction(()=>window.lab,{},{timeout:55000})
    for(const [index,shot] of shots.entries()){
      if(apply&&index!==picks[stage])continue
      const info=await page.evaluate(async([t,dx,dy,ds,ax,ay,as,fov,shift,dutch,gain])=>{
        const lab=window.lab
        lab.seek(t)
        const {arena,run}=lab,{gfx}=arena,{camera}=gfx
        const {x,y,s}=run
        const shot=arena.animate(run,0,'director')
        camera.position.set(x+dx,y+dy,-s-ds)
        const p=gfx.focus.subject
        p.set(x+ax,y+ay,-s-as)
        camera.lookAt(p);camera.rotateZ(dutch)
        camera.setViewOffset(1656,552,-shift*1656,0,1656,552)
        camera.fov=fov
        camera.updateProjectionMatrix();camera.updateMatrixWorld()
        gfx.renderer.toneMappingExposure=gain||1.23
        gfx.aperture=.853
        for(let i=0;i<2;i++){
          await new Promise(requestAnimationFrame)
          arena.paint(run,{...shot,kick:0,speed:0,flash:0},true)
        }
        await new Promise(requestAnimationFrame)
        return run.eventName
      },shot)
      const png=path.join(out,'stage-'+stage+'-'+index+'.png')
      await page.screenshot({path:png})
      console.log(stage,index,info)
      if(apply)execFileSync('ffmpeg',['-hide_banner','-v','error','-y','-i',png,'-vf','scale=1080:360:flags=lanczos',
        '-compression_level','5','-quality','90','-frames:v','1',path.resolve('public/art/course-'+stage+'.webp')])
    }
  }
}finally{await browser.close()}
