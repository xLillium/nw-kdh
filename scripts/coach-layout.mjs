/** Browser study of practice statements at breakpoint and safe-area edges.
 * The recorded input example is played twice, once in each role, to
 * exercise the same technique analysis and UI used by a human player. */
import { chromium } from '@playwright/test'
import { mkdir,writeFile } from 'node:fs/promises'
import path from 'node:path'

const args=Object.fromEntries(process.argv.slice(2).map(s=>s.split('=')))
const out=path.resolve('artifacts',args.out||'drill-layout')
const sizes=(args.sizes||'1536x864,1024x768,850x600,844x390,667x375,568x320,390x844,320x568,768x1024').split(',')
const events=(args.events||'0:4:1:2.1,1:0:0:1.41,2:4:0:2.62,2:6:0:3.26').split(',')
await mkdir(out,{recursive:true})
const issues=[],rows=[]
const browser=await chromium.launch({channel:process.env.CHROME_CHANNEL||'chrome',
  args:['--enable-unsafe-webgpu','--disable-background-timer-throttling','--ignore-gpu-blocklist',
    '--disable-backgrounding-occluded-windows','--disable-renderer-backgrounding']})
try{
  const page=await browser.newPage({viewport:{width:1366,height:768},deviceScaleFactor:1})
  await page.routeWebSocket('**/*',()=>{})
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text())})
  page.on('pageerror',err=>issues.push(err.message))
  await page.goto((args.url||'http://127.0.0.1:5188')+'/?test=1',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>window.game?.arena)
  await page.evaluate(async()=>{
    const game=window.game
    game.pausedForTest=true
    const {Run,STEP}=await import('/src/run/Run.ts')
    const {Practice}=await import('/src/run/Practice.ts')
    const arena=game.arena
    window.setLesson=async([stage,at,route,time])=>{
      const r=new Run(stage,'practice',at)
      const study=new Practice(stage,at)
      const student=new Practice(stage,at)
      const take=new Run(stage,'practice',at)
      study.route=student.route=route
      student.reset(false)
      await arena.setCourse(r.course)
      arena.reset()
      while(r.frame<Math.round(time/STEP)){
        for(let i=0;i<2;i++)study.step(r)
        for(const sig of r.queue)arena.signal(sig)
        r.queue.length=0
        arena.animate(r,2*STEP,'chase',false)
      }
      const guide=new Practice(stage,at)
      guide.route=route
      while(take.frame<3200&&!student.step(take,guide.input(take.frame)))take.queue.length=0
      if(!student.attempt)throw new Error('Uncleared '+r.eventName)
      window.paint=async screen=>{
        const finish=screen==='card'
        const run=finish?take:r
        game.lesson=finish?student:study
        game.race=run
        game.pref.controls=innerHeight>innerWidth||innerHeight<520?'touch':'auto'
        game.pref.auto=game.pref.controls==='touch'
        game.screen(finish?'drill':screen==='paused'?'pause':'game')
        game.hud.setup(run,false)
        game.hud.update(run,0,0,game.lesson)
        arena.gfx.resize();arena.rig.reset()
        await new Promise(requestAnimationFrame)
        arena.draw(run,0,'chase',false)
        await document.fonts.ready
        for(const anim of document.getAnimations())if(anim.effect?.getTiming()?.iterations===1)anim.finish()
        await new Promise(requestAnimationFrame)
      }
    }
  })
  for(const entry of events){
    const target=entry.split(':').map(Number)
    const key='s'+target[0]+'n'+target[1]
    await page.evaluate(t=>window.setLesson(t),target)
    for(const size of sizes){
      const [width,height]=size.split('x').map(Number)
      await page.setViewportSize({width,height})
      for(const screen of (args.panels||'demo,card,paused').split(',')){
        await page.evaluate(s=>window.paint(s),screen)
        const info=await page.evaluate(()=>{
          const layer=document.querySelector('.layer')
          const rect=q=>document.querySelector(q)?.getBoundingClientRect()
          const buttons=Array.from(document.querySelectorAll('button')).filter(b=>b.getBoundingClientRect().width)
          const b=rect('#coach-strip'),c=rect('#assist')
          const collision=b.width&&c.width&&b.left<c.right&&b.right>c.left&&b.top<c.bottom&&b.bottom>c.top
          const bad=buttons.filter(b=>{
            const r=b.getBoundingClientRect()
            // The skewed decorative plates extend slightly beyond the hit box.
            const cutLabel=b.textContent.trim()&&(b.clientWidth+7<b.scrollWidth||b.clientHeight+6<b.scrollHeight)
            return r.x<-1||r.right>innerWidth+1||cutLabel
          }).map(b=>b.dataset.go)
          if(collision)bad.push('controls overlap')
          if(c.width&&(c.x<0||c.right>innerWidth+1))bad.push('cue')
          const visible=buttons.filter(b=>!b.classList.contains('close'))
          const bottom=Math.round(innerHeight-Math.max(...visible.map(b=>b.getBoundingClientRect().bottom)))
          return {bad,bottom,overflow:layer?layer.scrollHeight-layer.clientHeight:0}
        })
        rows.push({size,key,screen,...info})
        if(info.bad.length||info.bottom<0||info.overflow>5)console.log(key,size,screen,JSON.stringify(info))
        if(args.shots!=='0')await page.screenshot({path:path.join(out,key+'-'+size+'-'+screen+'.png'),animations:'disabled'})
      }
    }
  }
  console.log(rows.length+' states, '+rows.filter(r=>r.bad.length).length+' overlaps, '+rows.filter(r=>r.bottom<0).length+' scrolls, '+issues.length+' errors')
}finally{
  await writeFile(path.join(out,'layout.json'),JSON.stringify({issues,rows},null,2))
  await browser.close()
}
if(issues.length){console.error(issues);process.exitCode=1}
