import { test,expect,type Page } from '@playwright/test'
import { PNG } from 'pngjs'
import { mkdir,readFile } from 'node:fs/promises'
import type { Game } from '../src/Game'
import { Run } from '../src/run/Run'
import { Recorder,recordKey } from '../src/run/records'
import { pace } from './pacer'

const qualifier=new Run(),rec=new Recorder(qualifier)
while(!qualifier.hasEnded&&qualifier.frame<18000)rec.tick(pace(qualifier))
const tape=rec.finish()
const high=new Run(),megaRec=new Recorder(high)
while(!high.hasEnded&&high.frame<18000)megaRec.tick(pace(high,0,false,false,true))
const megaTape=megaRec.finish()
function afterWait(){
  const delayed=new Run(),record=new Recorder(delayed)
  for(let i=0;i<53;i++)record.tick({run:0,jump:false,steer:0,boost:false,slide:false})
  while(!delayed.hasEnded&&delayed.frame<18000)record.tick(pace(delayed))
  return record.finish()
}
type Client=Window&{game:Game}
const game=(page:Page)=>page.evaluate(()=>(window as unknown as Client).game.inspect())
const button=(page:Page,name:string)=>page.locator(`.view:not([inert]) [data-go="${name}"]:visible`).first()

async function load(page:Page,failPrimary=false,highLane=false,standard=tape){
  const errors:string[]=[]
  page.on('pageerror',m=>errors.push(m.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.routeWebSocket('**/*',()=>{})
  await page.addInitScript(({key,good,bad,bonus})=>{
    if(bonus)localStorage.setItem(key+'/mega',bonus)
    if(!localStorage.getItem(key)){
      localStorage.setItem(key,bad?'{"v":2,"controls":[':good)
      if(bad)localStorage.setItem(key+'.bak',good)
    }
  },{key:recordKey(0,'standard'),good:JSON.stringify(standard),bad:failPrimary,bonus:highLane?JSON.stringify(megaTape):''})
  await page.goto('/?test=1',{waitUntil:'domcontentloaded'})
  await button(page,'records').click()
  return errors
}

async function stopAndSeek(page:Page,source='watch-0'){
  await button(page,source).click()
  const transport=page.locator('#transport')
  await expect(transport).toBeVisible({timeout:18000})
  await button(page,'playback').click()
  await expect(page.locator('#toggle-play')).toHaveAttribute('aria-label','Play replay')
  return async(time:number)=>{
    const start=Date.now()
    const frame=await page.locator('#seek').evaluate((el,time)=>{
      const slider=el as HTMLInputElement
      slider.value=String(time)
      slider.dispatchEvent(new Event('input',{bubbles:true}))
      return Math.round(slider.valueAsNumber*120)
    },time)
    await page.waitForFunction(t=>(window as unknown as Client).game.inspect().replayFrame===t,frame)
    return Date.now()-start
  }
}

test('photo mode preserves the paused replay and saves a clean full-size PNG',async({page,isMobile},info)=>{
  const delayed=afterWait()
  expect(delayed.origin).toBe(53)
  const errors=await load(page,false,false,delayed)
  const seek=await stopAndSeek(page)
  await seek(.71)
  const prefix=`artifacts/photos/${info.project.name}`
  await mkdir('artifacts/photos',{recursive:true})
  const capture=(label:string)=>page.screenshot({path:prefix+'-'+label+'.png',scale:'css'})
  await capture('transport')
  const start=(await game(page)).replayFrame!
  const click=async(sel:string)=>{if(isMobile)await page.locator(sel).tap();else await page.locator(sel).click()}
  await click('#transport [data-go="photo"]')
  await expect(page.locator('#photo-studio')).toBeVisible()
  await expect(page.locator('#transport')).not.toBeVisible()
  await capture('entry')
  await click('[data-still="portrait"]')
  await click('#photo-grid')
  await expect(page.locator('#thirds')).toBeVisible()
  await capture('portrait')
  expect((await game(page)).replayFrame).toBe(start)
  const pose=()=>page.evaluate(()=>{
    const root=(window as unknown as Client).game.arena!.hero.root
    const landmarks:number[]=[]
    root.traverse(o=>{
      if('isBone' in o)landmarks.push(...o.matrixWorld.elements)
      if('isSkinnedMesh' in o&&'morphTargetInfluences' in o)landmarks.push(...o.morphTargetInfluences as number[])
    })
    return landmarks
  })
  const original=await pose()
  expect(original.length).toBeGreaterThan(800)
  await click('#photo-next')
  await expect.poll(async()=> (await game(page)).replayFrame).toBe(start+1)
  await page.keyboard.press('Comma')
  await expect.poll(async()=> (await game(page)).replayFrame).toBe(start)
  const restored=await pose()
  expect(Math.max(...restored.map((x,i)=>Math.abs(x-original[i])))).toBeLessThan(1e-5)
  const download=page.waitForEvent('download',{timeout:12500})
  await click('#photo-save')
  const file=await download
  expect(file.suggestedFilename()).toMatch(/Ninja-Rush-Gangnam-\d+\.png/)
  await file.saveAs(prefix+'-still.png')
  const image=PNG.sync.read(await readFile(prefix+'-still.png'))
  expect(Math.max(image.width,image.height)).toBeGreaterThanOrEqual(1830)
  let total=0,light=0,dark=0
  for(let i=0;i<image.data.length;i+=92){
    const avg=(image.data[i]+image.data[i+1]+image.data[i+2])/3
    total++
    if(avg<55)dark++
    if(avg>115)light++
  }
  expect(dark/total).toBeGreaterThan(.048)
  expect(light/total).toBeGreaterThan(.054)
  await click('#photo-hide')
  await expect(page.locator('#photo-studio')).toBeHidden()
  await click('#venue')
  await expect(page.locator('#photo-studio')).toBeVisible()
  expect((await game(page)).playing).toBe(false)
  await click('#photo-close')
  await expect(page.locator('#transport')).toBeVisible()
  await page.keyboard.press('Period')
  await expect.poll(async()=> (await game(page)).replayFrame).toBe(start+1)
  await seek(29.76)
  await page.keyboard.press('v')
  await expect(page.locator('#photo-studio')).toBeVisible()
  await click('[data-still="portrait"]')
  await capture('wall')
  await click('[data-still="wide"]')
  await capture('wide')
  await page.keyboard.press('Escape')
  await button(page,'playback').click()
  await expect.poll(async()=> (await game(page)).replayFrame!).toBeGreaterThan(3574)
  expect(errors).toEqual([])
})

test('photo and replay tools stay accessible from small phones to wide desktops',async({page,isMobile})=>{
  test.skip(!isMobile,'single responsive layout sweep')
  const errors=await load(page)
  const seek=await stopAndSeek(page)
  await seek(.74)
  await mkdir('artifacts/photos/layout',{recursive:true})
  const sizes=[[320,568],[568,320],[360,640],[390,844],[430,932],[512,360],[667,375],[844,390],[768,1024],
    [1024,680],[1536,864],[1920,1080]]
  const issues:string[]=[]
  const check=async(id:string,width:number,height:number)=>{
    await page.waitForFunction(w=>(window as unknown as Client).game.inspect().render?.screen[0]===w,width)
    await page.evaluate(async()=>{for(let i=0;i<2;i++)await new Promise(requestAnimationFrame)})
    await page.screenshot({path:`artifacts/photos/layout/${id}-${width}x${height}.png`,scale:'css'})
    const bugs=await page.evaluate(container=>{
      const el=document.getElementById(container)!
      const info:string[]=[]
      const items=Array.from(el.querySelectorAll<HTMLElement>('button:not(:disabled),input,.photo-title,#frame-step>div,.photo-option>span'))
        .filter(e=>e.getBoundingClientRect().width>0)
      for(const [i,e] of items.entries()){
        const n=e.id||e.dataset.go||e.dataset.still||e.innerText
        const a=e.getBoundingClientRect()
        if(a.left<-.5||a.right>innerWidth+.5||a.top<-.5||a.bottom>innerHeight+.5)info.push(n+' offscreen')
        if(e.matches('button,input')&&!e.contains(document.elementFromPoint(a.x+a.width/2,a.y+a.height/2)))
          info.push(n+' covered')
        for(const second of items.slice(i+1)){
          const b=second.getBoundingClientRect()
          const w=Math.min(a.right,b.right)-Math.max(a.left,b.left)
          const h=Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)
          if(w>1&&h>1)info.push(n+' overlaps '+(second.id||second.innerText))
        }
      }
      return info
    },id)
    issues.push(...bugs.map(m=>`${id} ${width} ${m}`))
  }
  for(const [width,height] of sizes.slice(0,8)){
    await page.setViewportSize({width,height})
    await check('transport',width,height)
  }
  await button(page,'photo').tap()
  await page.locator('[data-still="portrait"]').tap()
  for(const [width,height] of sizes){
    await page.setViewportSize({width,height})
    await check('photo-studio',width,height)
  }
  expect(issues).toEqual([])
  expect(errors).toEqual([])
})

test('the bonus reel retains the high route after a faster regular clear',async({page})=>{
  expect(megaTape.mega).toBe(true)
  expect(megaTape.time).toBeGreaterThan(tape.time)
  const errors=await load(page,false,true)
  await expect(page.locator('.record.high-wall')).toContainText('Mega Wall')
  await button(page,'splits-mega').click()
  await expect(page.locator('.splits-row:not(.head)').last()).toContainText('Mega Wall')
  await button(page,'back').click()
  const seek=await stopAndSeek(page,'watch-mega')
  await seek(megaTape.time-1.6)
  expect((await game(page)).mega).toBe(true)
  await seek(megaTape.splits.at(-2)!.time-.13)
  expect((await game(page)).mega).toBe(false)
  await seek(megaTape.time)
  expect((await game(page)).event).toBe('Mega Wall')
  await button(page,'stop').click()
  await button(page,'splits-0').click()
  await expect(page.locator('.splits-row:not(.head)').last()).toContainText('Warped Wall')
  expect(errors).toEqual([])
})

test('replays recover a prior ghost, seek in both directions and return to the correct menu',async({page,isMobile})=>{
  const errors=await load(page,true)
  await expect(page.locator('.records p')).toContainText('restored')
  const seek=await stopAndSeek(page)
  const times:number[]=[]
  for(const i of [5,0,3,6,2,5]){
    const from=i===0?0:tape.splits[i-1].time
    const t=Number((from+(tape.splits[i].time-from)*.55).toFixed(2))
    times.push(await seek(t))
    const state=await game(page)
    expect(state.at).toBe(i)
    expect(state.falls).toBe(0)
    expect(state.playing).toBe(false)
    expect(state.replayFrame).toBe(Math.round(t*120))
  }
  console.log('scrub latencies with Playwright, ms',times)
  await button(page,'rate').click()
  await expect(page.locator('#rate')).toHaveText('0.5×')
  await button(page,'rate').click()
  await expect(page.locator('#rate')).toHaveText('0.25×')
  await button(page,'camera').click()
  await button(page,'hide').click()
  await expect(page.locator('#transport')).toBeHidden()
  const centre={x:Math.round(page.viewportSize()!.width*.5),y:Math.round(page.viewportSize()!.height*.5)}
  if(isMobile)await page.touchscreen.tap(centre.x,centre.y)
  else await page.mouse.click(centre.x,centre.y)
  await expect(page.locator('#transport')).toBeVisible()
  expect((await game(page)).playing).toBe(false)
  await seek(tape.time+.04)
  await button(page,'playback').click()
  const start=(await game(page)).replayFrame!
  await page.waitForFunction(t=>(window as unknown as Client).game.inspect().replayFrame!>=t,start+7)
  const diff=(await game(page)).replayFrame!-start
  expect(diff).toBeGreaterThan(5)
  expect(diff).toBeLessThan(17)
  await button(page,'playback').click()
  await seek(tape.time+1.22)
  await button(page,'stop').click()
  await expect(page.locator('.records')).toBeVisible()
  await button(page,'splits-0').click()
  await expect(page.locator('.splits-row:not(.head)')).toHaveCount(tape.splits.length)
  await button(page,'watch-splits').click()
  await expect(page.locator('#transport')).toBeVisible()
  await button(page,'stop').click()
  await expect(page.locator('.splits')).toBeVisible()
  expect(errors).toEqual([])
})

test('rotate while paused, reframe without ticking and finish an interrupted replay',async({page,isMobile})=>{
  const errors=await load(page)
  const seek=await stopAndSeek(page)
  await seek(tape.splits[0].time+1.6)
  await page.keyboard.press('Escape')
  await expect(page.locator('.panel.pause')).toBeVisible()
  const paused=await game(page)
  const newSize=isMobile?{width:844,height:390}:{width:700,height:934}
  await page.setViewportSize(newSize)
  await page.waitForFunction(w=>(window as unknown as Client).game.inspect().render?.screen[0]===w,newSize.width)
  await page.evaluate(async()=>{for(let i=0;i<3;i++)await new Promise(requestAnimationFrame)})
  // Sample the stage without compositing an opaque menu over the readback.
  const snap=await page.screenshot({style:'#overlay{visibility:hidden!important}',scale:'css'})
  const picture=PNG.sync.read(snap)
  let bright=0
  for(let i=0;i<picture.data.length;i+=64)if(picture.data[i+2]>110)bright++
  expect(bright).toBeGreaterThan(picture.width*picture.height/16*.035)
  expect((await game(page)).frame).toBe(paused.frame)
  await button(page,'back').click()
  expect((await game(page)).playing).toBe(false)
  await seek(tape.frames/120-.19)
  await button(page,'playback').click()
  await expect(page.locator('#toggle-play')).toHaveAttribute('aria-label','Play replay')
  await expect.poll(async()=>(await game(page)).phase).toBe('done')
  expect((await game(page)).replayFrame).toBe(tape.frames)
  await button(page,'playback').click()
  await expect.poll(async()=>(await game(page)).replayFrame).toBeLessThan(150)
  expect((await game(page)).playing).toBe(true)
  expect(errors).toEqual([])
})
