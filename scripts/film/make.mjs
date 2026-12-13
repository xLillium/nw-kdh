/** Local replay export from the real game engine. Requires a running Vite
 * dev build and FFmpeg. Use samples=3 for a contact sheet before a full cut.
 * node scripts/film/make.mjs out=night size=1920x1080 fps=60 */
import { chromium } from '@playwright/test'
import { mkdir, writeFile, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import { spawnSync } from 'node:child_process'
import { renderWav } from '../audio/render.mjs'

const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts/film',args.out||'night')
const cache=path.join(out,'frames')
await mkdir(cache,{recursive:true})
const [width,height]=(args.size||'1920x1080').split('x').map(Number)
const fps=+(args.fps||60)
const quality=+(args.quality||.984)
const isPNG=args.png==='1'
const spec=isPNG?'png':'jpg'
const file=f=>path.join(cache,String(f).padStart(6,'0')+'.'+spec)
const json=(name,v)=>writeFile(path.join(out,name+'.json'),JSON.stringify(v,null,2))
const ff=(args)=>{
  const result=spawnSync('ffmpeg',['-hide_banner','-y','-loglevel','error',...args],{windowsHide:true,stdio:'inherit'})
  if(result.status)throw new Error('FFmpeg returned '+result.status)
}
const framesFor=(cuts,n,secs)=>{
  const ids=[]
  for(const [i,c] of cuts.entries()){
    const a=c.at/2.4,b=i===cuts.length-1?secs:cuts[i+1].at/2.4
    for(let j=0;j<n;j++)ids.push(Math.floor((a+(b-a)*((j+.5)/n))*fps))
  }
  return ids
}

let state
if(args.encode!=='1'){
  const errors=[]
  const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
  try{
    const page=await browser.newPage({viewport:{width,height},deviceScaleFactor:1})
    await page.routeWebSocket('**/*',()=>{})
    page.on('pageerror',m=>{console.error(m.message);errors.push(m.message)})
    page.on('console',m=>{if(m.type()==='error'){
      console.error(m.text().slice(0,350));errors.push(m.text().slice(0,450))
    }})
    await page.route('**/__reel/*',async route=>{
      const req=route.request()
      const f=Number(new URL(req.url()).pathname.split('/').pop())
      const buffer=req.postDataBuffer()
      if(!Number.isInteger(f)||!buffer||buffer.length<2048)throw new Error('Invalid capture '+f)
      await writeFile(file(f),buffer)
      await route.fulfill({status:204})
    })
    const url=new URL('/tests/film.html',args.url||'http://127.0.0.1:5188')
    if(args.plain==='1')url.searchParams.set('plain','1')
    if(args.backend)url.searchParams.set('backend',args.backend)
    await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000})
    await page.waitForFunction(()=>window.studio,undefined,{timeout:45000})
    state=await page.evaluate(()=>window.studio.state())
    const n=Math.round(state.duration*fps)
    const indices=args.frames?args.frames.split(',').map(Number):
      args.samples?framesFor(state.edit,+args.samples,state.duration):
      Array.from({length:n},(_,i)=>i)
    if(args.range){
      const [a,b]=args.range.split(':').map(Number)
      for(let i=indices.length-1;i>=0;i--)if(indices[i]<a||indices[i]>=b)indices.splice(i,1)
    }
    const log=[],t=Date.now()
    const {events,...info}=state
    await json('sequence',{...info,n,fps,width,height})
    await json('events',events)
    await json('indices',indices)
    console.log(indices.length+' frames',width+'x'+height+' @ '+fps,state.stats.backend,events.length+' audio events')
    for(const [i,f] of indices.entries()){
      const detail=await page.evaluate(([f,fps,quality,png])=>window.studio.frame(f,fps,quality,png),[f,fps,quality,isPNG])
      log.push(detail)
      if(errors.length)throw new Error(errors[0])
      if(i===0||(i+1)%100===0||i===indices.length-1){
        const time=(Date.now()-t)/1000
        console.log('frame',f,detail[4],(i+1)+'/'+indices.length,time.toFixed(1)+'s',((i+1)/time).toFixed(2)+' fps rendered')
        await json('shots',log)
      }
    }
    await page.evaluate(()=>window.studio.dispose())
    await json('errors',errors)
    if(errors.length)throw new Error(errors[0])
  }finally{await browser.close()}
}else{
  const open=name=>readFile(path.join(out,name+'.json'),'utf8').then(JSON.parse)
  state={...await open('sequence'),events:await open('events')}
  if(state.width!==width||state.height!==height||state.fps!==fps)throw new Error('Mismatch with prior render')
}
if(args.audio==='1'||(!args.frames&&!args.samples&&!args.range)){
  const wav=path.join(out,'concert.wav')
  const info=await renderWav(state.duration,state.events,wav)
  console.log('Score',info)
  await json('mix',info)
}
if(!args.frames&&!args.samples&&!args.range){
  const filename=path.join(out,'Ninja-Rush'+(width<height?'-Portrait':'')+'.mp4')
  const n=Math.round(state.duration*fps)
  for(let f=0;f<n;f++)if((await stat(file(f))).size<2048)throw new Error('Missing '+file(f))
  ff(['-threads','3','-framerate',String(fps),'-i',path.join(cache,'%06d.'+spec),'-i',path.join(out,'concert.wav'),
    '-t',String(state.duration),'-map','0:v:0','-map','1:a:0','-c:v','libx264','-preset',args.preset||'medium',
    '-threads',args.threads||'5','-crf',args.crf||'16','-profile:v','high','-g',String(fps*2),
    '-vf','scale=out_color_matrix=bt709:out_range=tv,format=yuv420p','-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-c:a','aac','-b:a','224k','-ar','48000','-af','volume=1.45dB,afade=t=out:st='+(state.duration-.27)+':d=0.26',
    '-metadata','title=Ninja Rush | Seoul Night Series','-movflags','+faststart',filename])
  console.log(filename,((await stat(filename)).size/1e6).toFixed(1)+' MB')
}
