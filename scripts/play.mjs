import { chromium } from '@playwright/test'
import { mkdir, writeFile } from 'node:fs/promises'
import path from 'node:path'
import { pathToFileURL } from 'node:url'

const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split(/=(.*)/s)))
const out=path.resolve('artifacts',args.out||'plays')
await mkdir(out,{recursive:true})
const touch=args.touch==='1'
const [width,height]=(args.size||(touch?'390x844':'1366x768')).split('x').map(Number)
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome'})
const issues=[],entries=[],captures=[],wallActions=[]
const warn=msg=>{console.warn(msg);issues.push(msg)}
const base=(touch?'touch':'keyboard')+'-'+width+'x'+height
const series=args.series==='1'
const drill=args.drill==='1'
let label=base+'-s'+(args.stage||'0')
try{
  const page=await browser.newPage({viewport:{width,height},hasTouch:touch,isMobile:touch,deviceScaleFactor:Number(args.dpr||1)})
  await page.routeWebSocket('**/*',()=>{})
  const cdp=await page.context().newCDPSession(page)
  if(args.left||args.hold)await page.addInitScript(prefs=>{
    const key='ninja-rush/preferences/v1'
    localStorage.setItem(key,JSON.stringify({...JSON.parse(localStorage.getItem(key)||'{}'),...prefs}))
  },{leftHanded:args.left==='1',holdPull:args.hold==='1'})
  page.on('console',m=>{if(['warning','error'].includes(m.type())&&!m.text().includes('powerPreference'))warn(m.type()+' '+m.text().slice(0,2000))})
  page.on('pageerror',m=>warn('ERROR '+m.stack))
  page.on('requestfailed',r=>{if(!r.failure()?.errorText?.includes('ABORTED'))warn('Request failed '+r.url())})
  const url=args.file?pathToFileURL(path.resolve(args.file==='1'?'artifacts/release/Ninja-Rush.html':args.file)):
    new URL(args.url||'http://127.0.0.1:5188')
  if(args.file){
    await page.context().setOffline(true)
    page.on('request',req=>{
      if(/^https?:/.test(req.url()))warn('External dependency '+req.url().slice(0,125))
    })
  }
  url.searchParams.set('inspect','1')
  if(args.backend)url.searchParams.set('backend',args.backend)
  const obs=()=>page.evaluate(()=>window.__THREE_GAME_DIAGNOSTICS__.state)
  const image=async name=>page.screenshot({path:path.join(out,label+'-'+name+'.png'),timeout:22000})
  const snap=async name=>{
    const state=await obs()
    console.log(name,state.page,state.event,state.phase,state.pose,state.falls,state.clock.toFixed(2),state.render?.fps)
    entries.push({name,state});await image(name)
  }
  const go=async name=>{
    const link=page.locator('.view:not([inert]) [data-go="'+name+'"]:visible').first()
    if(touch)await link.tap()
    else await link.click()
  }
  const wait=async pageName=>page.waitForFunction(p=>window.__THREE_GAME_DIAGNOSTICS__.state.page===p,pageName,{timeout:25000})
  await page.goto(url.href,{waitUntil:'domcontentloaded',timeout:45000})
  await page.waitForFunction(()=>window.__THREE_GAME_DIAGNOSTICS__)
  if(series){
    await go('series')
    if(args.mode)await go('mode-'+args.mode)
    await page.waitForTimeout(540);await snap('series')
  }else if(args.stage||args.event||args.mode||drill) {
    await go('courses')
    if(args.stage)await go('course-'+args.stage)
    if(args.mode||args.event)await go('mode-'+(args.mode||'practice'))
    if(args.event)await go('section-'+args.event)
  }
  const laps=[]
  async function race(idx){
  if(series)label=base+'-s'+idx
  const t=Date.now()
  if(drill){
    await go('drill');await wait('game')
    await page.waitForTimeout(720);await snap('demo')
    await go('tempo')
    if(await page.locator('#route:visible').count())await go('route')
    await page.waitForTimeout(Number(args.example||1850));await snap('guide')
    await go('pause');await page.waitForTimeout(400);await snap('coaching')
    await go('attempt')
  }else await go(series?'tour':'play')
  await wait('count')
  console.log('Load '+(Date.now()-t)+' ms')
  await page.waitForTimeout(380)
  await snap('count')
  await wait('game')
  let stick=0,slide=false,pulling=false
  const get=async sel=>{
    const r=await page.locator(sel).boundingBox()
    return r&&{x:r.x+r.width*.5,y:r.y+r.height*.5,width:r.width}
  }
  const [leap,duck,pad,bolt]=await Promise.all(['#jump-key','#duck-key','#joystick','#sprint-key'].map(get))
  async function point(type,id,x,y){
    return cdp.send('Input.dispatchTouchEvent',{type,touchPoints:type==='touchEnd'?[]:[{x:Math.round(x),y:Math.round(y),id}]})
  }
  const press=()=>touch?page.touchscreen.tap(Math.round(leap.x),Math.round(leap.y)):page.keyboard.press('Space')
  const pull=async active=>{
    if(active===pulling)return
    pulling=active
    if(touch)await point(active?'touchStart':'touchEnd',4,leap.x,leap.y)
    else await page.keyboard[active?'down':'up']('Space')
  }
  const balance=async n=>{
    if(n===stick)return
    if(touch){
      if(!n)await point('touchEnd',2)
      else await point(stick?'touchMove':'touchStart',2,pad.x+.37*n*pad.width,pad.y)
    }else{
      if(stick)await page.keyboard.up(stick>0?'d':'a')
      if(n)await page.keyboard.down(n>0?'d':'a')
    }
    stick=n
  }
  const crouch=async on=>{
    if(slide===on)return
    if(touch)await point(on?'touchStart':'touchEnd',3,duck.x,duck.y)
    else await page.keyboard[on?'down':'up']('s')
    slide=on
  }
  if(!touch){
    await page.waitForTimeout(620);await snap('ready')
    await page.keyboard.down('w')
  }
  const stages=new Set(), shots=new Set()
  // Screenshots take longer than an entire launch on some GPUs. Capture
  // them beside the input loop, without queuing stale poses behind each other.
  let pending
  const capture=async(tag,state)=>{
    const t=performance.now()
    try {await image(tag)}
    catch(e){warn('ERROR '+e.message)}
    finally{
      captures.push({tag,stage:state.stage,frame:state.frame,ms:Math.round(performance.now()-t)})
      pending=undefined
    }
  }
  let lastJump=-1,spills=0,maxfps=0,frames=0,start=Date.now(),failed=false
  for(;;){
    const current=await obs()
    const {at,x,clock,active:h,phase,falls,event,pose,obstacle}=current
    if(obstacle==='wall'&&phase==='ground'&&h.key==='jump')
      wallActions.push({stage:current.stage,frame:current.frame,clock,progress:h.progress,hot:h.hot,falls})
    const err=current.page==='error'||Date.now()-start>Number(args.duration||150)*1000
    if(err||current.page==='result'||current.page==='drill'||(args.stop&&clock>=Number(args.stop))){
      if(err)warn('Paused on '+JSON.stringify(current))
      await page.waitForTimeout(320);await snap('end')
      break
    }
    if(current.page!=='game')throw new Error('Unexpected screen '+current.page)
    if(falls!==spills){
      console.log('Miss',current.reason,current.time.toFixed(2))
      spills=falls
    }
    if(!stages.has(at)){
      console.log('Entering',at,event,clock.toFixed(2))
      entries.push({name:'entered-'+at,state:current});stages.add(at)
    }
    if(current.render)maxfps=Math.max(maxfps,current.render.fps)
    const shouldFail=args.miss==='1'&&!failed&&!falls
    const steer=current.chooseLane&&args.mega==='1'?-1:obstacle==='log'&&h.key==='steer'?x>.14?-1:x<-.14?1:0:
      obstacle==='boards'&&h.key==='steer'?h.progress<.355?1:h.progress>.645?-1:0:
      obstacle==='tank'&&phase==='hold'?x>.13?-1:x<-.13?1:0:0
    await balance(steer)
    await crouch(h.key==='slide'&&h.progress>.49||args.pump==='1'&&phase==='hold'&&
      (['rings','bars','lanterns','wingnuts'].includes(obstacle)&&h.progress<.19||obstacle==='glider'&&h.progress<.49))
    const repeat=args.hold==='1'&&phase==='hold'&&['Drive up','Climb','Pull up'].includes(h.label)
    await pull(repeat)
    if(pulling){
      lastJump=clock
    }else if(args.skip==='1'&&current.skip&&h.progress>.278&&clock-lastJump>.32){
      lastJump=clock
      if(touch)await page.touchscreen.tap(Math.round(bolt.x),Math.round(bolt.y))
      else await page.keyboard.press('Shift')
      console.log('Burst',obstacle,current.target+1,clock.toFixed(2))
    }else if(!shouldFail&&!(current.wallPrompt&&args.peel==='1')&&(h.label!=='Power pull'||args.pump==='1')&&clock-lastJump>.19&&(
        h.key==='jump'&&h.hot&&(!h.range||h.progress>=h.range[0]+(h.range[1]-h.range[0])*.34)
        ||obstacle==='rope'&&h.key==='hold'&&clock-lastJump>.48)){
      if(obstacle==='wall'&&phase==='ground')wallActions.at(-1).jump=true
      lastJump=clock;await press()
    }
    if(args.miss&&phase==='splash')failed=true
    const detail=args.details==='1'&&phase==='hold'?Math.floor(clock/1.94):''
    const tag=phase==='hold'?obstacle+'-hold'+detail:phase==='fall'?'fail':pose==='run'&&h.key==='jump'?'approach-'+at:pose
    const hot=pose==='run'&&h.key==='jump'
    if(args.shots!=='0'&&!pending&&!shots.has(tag)&&(!hot||h.progress>.36)&&
        !['idle','run','fall','land'].includes(tag)){
      shots.add(tag);entries.push({name:tag,state:current})
      pending=capture(tag,current)
      if(args.shots==='blocking')await pending
    }
    frames++
    await page.waitForTimeout(12)
  }
  await pending
  await balance(0)
  await crouch(false)
  await pull(false)
  if(!touch)await page.keyboard.up('w')
  console.log('elapsed',Math.round((Date.now()-t)/100)/10,'observations',frames,'maximum fps',maxfps, 'issues',issues.length)
  const end=await obs()
  if(drill&&end.page==='drill'){
    if(!end.lesson?.result||end.lesson.clears!==1)throw new Error('No clear registered')
    console.log(end.lesson.result.presses.map(m=>m.label+' '+m.delta.toFixed(3)).join('  '))
    await go('tempo');await page.waitForTimeout(300);await snap('slower')
    if(await page.locator('[data-go=onward]:visible').count()){
      await go('onward');await wait('game');await page.waitForTimeout(1150);await snap('next')
      await go('leave')
    }else await go('leave')
    await wait('courses');await page.waitForTimeout(480);await snap('back')
  }
  if(series){
    if(end.stage!==idx||end.phase!=='done'||!end.series||end.series.finished!==idx+1)throw new Error('Failed round '+idx)
    laps.push(end.time)
    const sum=laps.reduce((a,b)=>a+b,0)
    if(Math.abs(sum-end.series.time)>.0001)throw new Error('Incorrect cumulative split '+sum)
    console.log('Round',idx+1,'clear',end.time.toFixed(2),'Series',end.series.time.toFixed(2),'PB',end.series.pb)
  }
  if(args.replay&&(!series||idx===2)&&await page.locator('[data-go=watch-last]:visible').count()){
    await go('splits-last');await snap('splits')
    await go('watch-splits');await wait('replay');await page.waitForTimeout(1140)
    await go('playback');await snap('replay')
    await go('rate');await go('hide')
    await snap('cinema')
    await page.mouse.click(width*.5,height*.46)
    await go('stop');await snap('return')
    if((await obs()).page==='splits')await go('back')
    await go('home');await go('records')
    if(series&&args.mode==='elimination')await go('mode-elimination')
    await page.waitForTimeout(390);await snap('records')
    await page.reload();await page.waitForFunction(()=>window.__THREE_GAME_DIAGNOSTICS__)
    await go('records')
    if(args.mode==='elimination')await go('mode-elimination')
    await page.waitForTimeout(390)
    await snap('saved')
    if(series){
      await go('series-record');await page.waitForTimeout(580);await snap('champion')
      await go('splits-leg1');await snap('saved-stage2')
      await go('watch-splits');await wait('replay');await page.waitForTimeout(790);await snap('saved-replay')
      await go('stop');await go('back');await page.waitForTimeout(400);await snap('standings')
    }else if(args.replay==='verify'){
      await go('watch-'+(end.mega?'mega':idx));await wait('replay')
      await page.waitForFunction(stage=>{
        const s=window.__THREE_GAME_DIAGNOSTICS__.state
        return s.stage===stage&&s.watching&&!s.preview&&s.replayFrame>65
      },idx,{timeout:15000})
      await snap('saved-replay')
      await go('stop');await wait('records')
    }
  }
  }
  if(series){
    for(let i=0;i<3;i++){
      await race(i)
      if(i===0&&args.reload==='1'){
        await go('home');await page.reload();await page.waitForFunction(()=>window.__THREE_GAME_DIAGNOSTICS__)
        await go('series');await page.waitForTimeout(560);await snap('intermission')
      }
    }
  }else await race(Number(args.stage||0))
  if(issues.some(i=>i.startsWith('ERROR')||i.startsWith('External dependency')))process.exitCode=1
}finally{
  await writeFile(path.join(out,(series?base+'-series':label)+'.json'),JSON.stringify({entries,issues,captures,wallActions},null,2))
  await browser.close()
}
