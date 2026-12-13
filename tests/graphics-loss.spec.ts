import { test,expect,type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import type { Game } from '../src/Game'

type Client=Window&{game:Game}
const button=(page:Page,id:string)=>page.locator(`.view:not([inert]) [data-go="${id}"]:visible`).first()
const observe=(page:Page)=>page.evaluate(()=>(window as unknown as Client).game.inspect())
const screen=(page:Page,id:string)=>page.waitForFunction(
  id=>(window as unknown as Client).game.page===id,id,{timeout:32000})

async function launch(page:Page,gl=true){
  const errors:string[]=[]
  await mkdir('artifacts/recovery',{recursive:true})
  page.on('pageerror',err=>errors.push(err.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.routeWebSocket('**/*',()=>{})
  await page.goto('/?test=1'+(gl?'&backend=webgl':''),{waitUntil:'domcontentloaded'})
  await screen(page,'home')
  return errors
}

async function loseGL(page:Page){
  return page.evaluate(async()=>{
    const game=(window as unknown as Client).game
    const canvas=document.getElementById('venue') as HTMLCanvasElement
    const ext=canvas.getContext('webgl2')?.getExtension('WEBGL_lose_context')
    if(!ext)throw new Error('WEBGL_lose_context is unavailable')
    // Context loss is queued. Sample the judged frame at notification.
    const notification=new Promise<ReturnType<Game['inspect']>>(resolve=>{
      canvas.addEventListener('webglcontextlost',()=>resolve(game.inspect()),{once:true})
    })
    ext.loseContext()
    return notification
  })
}

test('WebGL2 loss during a run freezes the judge and resumes the same attempt',async({page,isMobile},info)=>{
  test.setTimeout(80000)
  const errors=await launch(page)
  if(isMobile)await button(page,'play').tap()
  else await button(page,'play').click()
  await screen(page,'game')
  if(!isMobile)await page.keyboard.down('w')
  await page.waitForFunction(()=>(window as unknown as Client).game.race.elapsed>.17)
  const lost=await loseGL(page)
  expect(lost.page).toBe('loading')
  expect(lost.falls).toBe(0)
  await screen(page,'pause')
  await page.waitForTimeout(360)
  const restored=await observe(page)
  expect(restored.render?.backend).toBe('WebGL2')
  expect(restored.frame).toBe(lost.frame)
  expect(restored.falls).toBe(lost.falls)
  expect(restored.time).toBe(lost.time)
  expect(restored.s).toBe(lost.s)
  expect(restored.render!.calls).toBeGreaterThan(5)
  expect(await page.locator('#venue').evaluate((c:HTMLCanvasElement)=>c.getContext('webgl2')?.isContextLost())).toBe(false)
  await page.screenshot({path:'artifacts/recovery/'+info.project.name+'-paused.png',scale:'css'})
  if(isMobile)await button(page,'back').tap()
  else await page.keyboard.press('Escape')
  await screen(page,'game')
  await page.waitForFunction(frame=>(window as unknown as Client).game.race.frame>frame+5,lost.frame)
  const continuing=await observe(page)
  expect(continuing.s).toBeGreaterThan(restored.s)
  expect(continuing.falls).toBe(0)
  await page.screenshot({path:'artifacts/recovery/'+info.project.name+'-resume.png',scale:'css'})
  expect(errors).toEqual([])
})

test('a WebGPU loss notification during a scrubbable preview changes backend without moving the tape',async({page},info)=>{
  test.setTimeout(80000)
  const errors=await launch(page,false)
  await button(page,'courses').click()
  await button(page,'course-4').click()
  await button(page,'preview').click()
  await screen(page,'replay')
  await button(page,'playback').click()
  await button(page,'chapter-next').click()
  await page.waitForFunction(()=>(window as unknown as Client).game.race.at===1)
  const before=await observe(page)
  expect(before.playing).toBe(false)
  test.skip(before.render?.backend!=='WebGPU','This machine only has a WebGL2 backend')
  // Browsers cannot forcibly reset a physical GPU. Deliver the same
  // public renderer callback used by GPUDevice.lost in Three.
  await page.evaluate(()=>{
    const gfx=(window as unknown as Client).game.arena!.gfx
    gfx.renderer.onDeviceLost({api:'WebGPU',reason:'unknown',message:'test',originalEvent:null})
  })
  await screen(page,'pause')
  await button(page,'back').click()
  await screen(page,'replay')
  const after=await observe(page)
  expect(after.render?.backend).toBe('WebGL2')
  expect(after.playing).toBe(false)
  expect(after.replayFrame).toBe(before.replayFrame)
  expect(after.time).toBe(before.time)
  expect(after.stage).toBe(4)
  await button(page,'chapter-next').click()
  await page.waitForFunction(()=>(window as unknown as Client).game.race.at===2)
  await page.screenshot({path:'artifacts/recovery/'+info.project.name+'-replay.png',scale:'css'})
  await button(page,'playback').click()
  await page.waitForFunction(()=>(window as unknown as Client).game.inspect().playing)
  expect(errors).toEqual([])
})

test('a lost preloaded context can be replaced before the first race',async({page})=>{
  const errors=await launch(page)
  await page.waitForFunction(()=>!!(window as unknown as Client).game.arena)
  const before=await loseGL(page)
  expect(before.page).toBe('home')
  await button(page,'play').click()
  await screen(page,'count')
  const race=await observe(page)
  expect(race.render?.calls).toBeGreaterThan(1)
  expect(race.falls).toBe(0)
  expect(errors).toEqual([])
})
