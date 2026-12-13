import { test,expect,type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import type { Game } from '../src/Game'
import { CIRCUITS } from '../src/run/courses'
import { chapterTicks } from '../src/run/replay'
import { previews } from '../src/run/previews'
import { recordKey } from '../src/run/records'

type Client=Window&{game:Game}
const state=(page:Page)=>page.evaluate(()=>(window as unknown as Client).game.inspect())
const button=(page:Page,name:string)=>page.locator(`.view:not([inert]) [data-go="${name}"]:visible`).first()
const setup=async(page:Page)=>{
  const errors:string[]=[]
  page.on('pageerror',m=>errors.push(m.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.routeWebSocket('**/*',()=>{})
  await mkdir('artifacts/director',{recursive:true})
  await page.goto('/?test=1',{waitUntil:'domcontentloaded'})
  await button(page,'courses').click()
  return errors
}

test('the preview walks every chapter, takes stills and starts a fresh race without setting a PB',async({page,isMobile},info)=>{
  test.setTimeout(110_000)
  const errors=await setup(page)
  const hit=async(name:string)=>isMobile?button(page,name).tap():button(page,name).click()
  const capture=async (name:string)=>{
    const label='artifacts/director/'+info.project.name+'-'+name
    if(name.startsWith('menu'))await page.evaluate(()=>document.fonts.ready.then(()=>undefined))
    await page.screenshot({path:label+'.png',scale:'css',animations:'disabled'})
  }
  for(const {id} of CIRCUITS){
    await hit('course-'+id)
    const course=CIRCUITS[id],marks=chapterTicks(previews[id])
    await expect(button(page,'preview')).toBeVisible()
    if(id===0||id>=3)await capture('menu-'+id)
    await hit('preview')
    await expect(page.locator('#transport')).toBeVisible({timeout:26000})
    await hit('playback')
    await expect.poll(async()=>(await state(page)).playing).toBe(false)
    expect((await state(page)).preview).toBe(true)
    await expect(page.locator('#film-angle')).toHaveText('TV cut')
    await expect(page.locator('#film-type')).toHaveText('Preview')
    await capture('lead-'+id)
    await expect(button(page,'chapter-prev')).toBeDisabled()
    for(let i=1;i<marks.length;i++){
      await hit('chapter-next')
      await expect.poll(async()=>(await state(page)).replayFrame).toBe(marks[i])
      const r=await state(page)
      expect(r.camera).toBe('director')
      expect(r.at).toBe(i)
      expect(r.playing).toBe(false)
      if(i===2)await capture('mid-'+id)
    }
    await expect(button(page,'chapter-next')).toBeDisabled()
    await page.keyboard.press('ArrowUp')
    await expect.poll(async()=>(await state(page)).at).toBe(course.events.length-2)
    if(id===0){
      await hit('photo')
      await expect(page.locator('#photo-studio')).toBeVisible()
      await page.keyboard.press('Escape')
      await expect(page.locator('#film-angle')).toHaveText('TV cut')
      for(const camera of ['Chase','Broadcast','Side view','TV cut']){
        await hit('camera')
        await expect(page.locator('#film-angle')).toHaveText(camera)
      }
    }
    const seek=page.locator('#seek')
    await seek.evaluate(el=>{
      const s=el as HTMLInputElement
      s.value=String(Number(s.max)-.24)
      s.dispatchEvent(new Event('input',{bubbles:true}))
    })
    await expect.poll(async()=>(await state(page)).replayFrame!).toBeGreaterThan(previews[id].frames-37)
    await hit('playback')
    await expect.poll(async()=>(await state(page)).phase).toBe('done')
    await capture('end-'+id)
    const stored=await page.evaluate(key=>localStorage.getItem(key),recordKey(id,'standard'))
    expect(stored).toBeNull()
    if(id!==CIRCUITS.at(-1)!.id){
      await hit('stop')
      await expect(page.locator('.course-picker')).toBeVisible()
      await expect(button(page,'course-'+id)).toHaveAttribute('aria-pressed','true')
    }
  }
  await hit('play')
  await expect.poll(async()=>(await state(page)).page).toBe('count')
  const live=await state(page)
  expect(live.camera).toBe('chase')
  expect(live.watching).toBe(false)
  expect(live.stage).toBe(CIRCUITS.at(-1)!.id)
  expect(live.frame).toBe(0)
  expect(live.ghost).toBeUndefined()
  expect(errors).toEqual([])
})

test('TV preview adapts its controls to portrait, landscape and narrow viewports',async({page,isMobile})=>{
  test.skip(!isMobile,'single responsive layout sweep')
  const errors=await setup(page)
  await button(page,'course-3').tap()
  await button(page,'preview').tap()
  await expect(page.locator('#transport')).toBeVisible({timeout:20000})
  await button(page,'playback').tap()
  await button(page,'chapter-next').tap()
  await expect.poll(async()=>(await state(page)).at).toBe(1)
  const issues:string[]=[]
  for(const [width,height] of [[320,568],[360,740],[390,844],[430,932],[512,360],[568,320],[667,375],
      [844,390],[851,390],[852,393],[892,540],[915,412],[768,1024],[1030,705],[1280,720],[1920,1080]]){
    await page.setViewportSize({width,height})
    await page.waitForFunction(w=>(window as unknown as Client).game.inspect().render?.screen[0]===w,width)
    await page.evaluate(async()=>{for(let i=0;i<2;i++)await new Promise(requestAnimationFrame)})
    await page.screenshot({path:`artifacts/director/size-${width}x${height}.png`,scale:'css'})
    const problems=await page.evaluate(()=>{
      const ui=Array.from(document.querySelectorAll<HTMLElement>('#event,#timing,#height,#air-strip,#transport'))
        .filter(el=>el.offsetWidth)
      const problems:string[]=[]
      for(const [i,el] of ui.entries()){
        const a=el.getBoundingClientRect()
        if(a.left<0||a.right>innerWidth||a.top<0||a.bottom>innerHeight)problems.push(el.id+' offscreen')
        for(const second of ui.slice(i+1)){
          const b=second.getBoundingClientRect()
          if(Math.min(a.right,b.right)-Math.max(a.left,b.left)>1&&Math.min(a.bottom,b.bottom)-Math.max(a.top,b.top)>1)
            problems.push(el.id+' vs '+second.id)
        }
      }
      for(const btn of document.querySelectorAll<HTMLElement>('#replay-ui button:not(:disabled)')){
        const box=btn.getBoundingClientRect()
        if(!btn.contains(document.elementFromPoint(box.x+box.width*.5,box.y+box.height*.5)))problems.push(btn.dataset.go+' covered')
      }
      return problems
    })
    issues.push(...problems.map(p=>width+' '+p))
  }
  expect(issues).toEqual([])
  expect(errors).toEqual([])
})
