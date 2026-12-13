import { test,expect,type Page } from '@playwright/test'
import { mkdir } from 'node:fs/promises'
import type { Game } from '../src/Game'

type Client=Window&{game:Game,testPad:{connected:boolean,keys:number[],x:number,y:number}}
const client=(page:Page)=>page.evaluate(()=>(window as unknown as Client).game.inspect())
const screen=(page:Page,name:string)=>page.waitForFunction(a=>(window as unknown as Client).game.page===a,name,{timeout:21000})
const button=(page:Page,name:string)=>page.locator(`.view:not([inert]) [data-go="${name}"]:visible`).first()
const init=async(page:Page)=>{
  const errors:string[]=[]
  page.on('pageerror',m=>errors.push(m.message))
  page.on('console',m=>{if(m.type()==='error')errors.push(m.text())})
  await page.routeWebSocket('**/*',()=>{})
  await page.goto('/?test=1',{waitUntil:'domcontentloaded'})
  await expect(button(page,'play')).toBeVisible()
  return errors
}

test('rebind, swap conflicts, cancel, reload and use the new key in a race',async({page,isMobile})=>{
  test.skip(isMobile,'keyboard test')
  const errors=await init(page)
  for(const name of ['settings','bindings','bind-jump'])await button(page,name).click()
  await page.keyboard.press('s')
  await expect(button(page,'bind-jump').locator('kbd')).toHaveText('S')
  await expect(button(page,'bind-slide').locator('kbd')).toHaveText('Space')
  await button(page,'bind-boost').click();await page.keyboard.press('Escape')
  await expect(button(page,'bind-boost').locator('kbd')).toHaveText('Shift')
  await button(page,'bind-jump').click();await page.keyboard.press('j')
  await page.reload()
  for(const name of ['settings','bindings'])await button(page,name).click()
  await expect(button(page,'bind-jump').locator('kbd')).toHaveText('J')
  await page.keyboard.press('Escape');await page.keyboard.press('Escape')
  await button(page,'play').click()
  await page.keyboard.down('w')
  await screen(page,'game')
  await page.waitForFunction(()=>(window as unknown as Client).game.race.speed>4)
  await page.keyboard.press('Escape')
  const paused=await client(page)
  expect(paused.page).toBe('pause')
  await page.waitForTimeout(140)
  expect((await client(page)).frame).toBe(paused.frame)
  await button(page,'back').click()
  await page.waitForFunction(()=>(window as unknown as Client).game.race.timing.hot)
  await expect(page.locator('#key')).toHaveText('J')
  await page.keyboard.press('j')
  await page.waitForFunction(()=>(window as unknown as Client).game.race.target===0)
  await page.keyboard.up('w')
  expect((await client(page)).falls).toBe(0)
  expect(errors).toEqual([])
})

test('touch layout swaps hands and holds two pointers across a jump, cancel and rotate',async({page,isMobile})=>{
  test.skip(!isMobile,'touch test')
  const errors=await init(page)
  await button(page,'settings').tap()
  await button(page,'bindings').tap()
  await expect(button(page,'help-touch')).toHaveAttribute('aria-pressed','true')
  await button(page,'set-leftHanded').tap()
  await button(page,'set-auto').tap()
  await button(page,'back').tap();await button(page,'back').tap()
  await button(page,'play').tap()
  await screen(page,'game')
  const leap=(await page.locator('#jump-key').boundingBox())!
  const stick=(await page.locator('#joystick').boundingBox())!
  expect(leap.x).toBeLessThan(stick.x)
  expect(Math.min(leap.width,leap.height,stick.height)).toBeGreaterThan(43)
  const cdp=await page.context().newCDPSession(page)
  const start={x:stick.x+stick.width*.5,y:stick.y+stick.height*.5,id:1}
  const jump={x:leap.x+leap.width*.5,y:leap.y+leap.height*.5,id:2}
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start]})
  await page.waitForFunction(()=>(window as unknown as Client).game.race.timing.hot)
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[start,jump]})
  await page.waitForFunction(()=>(window as unknown as Client).game.race.status==='air')
  await cdp.send('Input.dispatchTouchEvent',{type:'touchCancel',touchPoints:[]})
  await expect(page.locator('#touch .pressed')).toHaveCount(0)
  await page.waitForFunction(()=>(window as unknown as Client).game.race.target===0)
  await page.setViewportSize({width:844,height:390})
  await expect(page.locator('#venue')).toHaveCSS('width','844px')
  expect((await client(page)).falls).toBe(0)
  await page.waitForFunction(()=>(window as unknown as Client).game.race.speed<.18)
  expect(await page.evaluate(()=>window.scrollY)).toBe(0)
  expect(errors).toEqual([])
})

// Emulate only the browser's standard Gamepad API. All menu and obstacle
// input goes through the player's normal poll, calibration and edge filter.
async function controller(page:Page){
  await page.addInitScript(()=>{
    const pad=(window as unknown as Client).testPad={connected:true,keys:[] as number[],x:0,y:0}
    Object.defineProperty(navigator,'getGamepads',{configurable:true,value:()=>pad.connected?[{
      mapping:'standard',connected:true,index:0,id:'Wireless DualSense Controller',axes:[pad.x,pad.y,0,0],
      buttons:Array.from({length:17},(_,i)=>({pressed:pad.keys.includes(i),value:+pad.keys.includes(i)})),
    }]:[]})
  })
  const set=(...keys:number[])=>page.evaluate(async buttons=>{
    const p=(window as unknown as Client).testPad
    p.keys=buttons
    await new Promise(requestAnimationFrame);await new Promise(requestAnimationFrame)
  },keys)
  const pulse=async(id:number)=>{await set(id);await set()}
  return {set,pulse}
}

test('standard gamepad can adjust volume, remap a button, run and pause on disconnect',async({page,isMobile})=>{
  test.skip(isMobile,'gamepad test')
  const {set,pulse}=await controller(page)
  const errors=await init(page)
  await button(page,'settings').click()
  const master=page.locator('[data-pref=master]')
  await master.focus()
  await pulse(14)
  await expect(master).toHaveValue('85')
  await button(page,'bindings').click()
  await button(page,'help-pad').click()
  await button(page,'bind-jump').click()
  await pulse(4)
  await expect(button(page,'bind-jump').locator('kbd')).toHaveText('L1')
  await pulse(1);await pulse(1)
  await expect(button(page,'play')).toBeVisible()
  await pulse(0)
  await screen(page,'count')
  await set(7)
  await screen(page,'game')
  await page.waitForFunction(()=>(window as unknown as Client).game.race.timing.hot)
  await set(7,4);await set(7)
  await page.waitForFunction(()=>(window as unknown as Client).game.race.status==='air')
  await page.evaluate(()=>{(window as unknown as Client).testPad.connected=false})
  await screen(page,'pause')
  expect((await client(page)).falls).toBe(0)
  expect(errors).toEqual([])
})

test('live photo mode freezes the airborne pose, switches devices, and restores the run',async({page,isMobile},info)=>{
  const {pulse}=await controller(page)
  const errors=await init(page)
  const hit=async(k:string)=>isMobile?button(page,k).tap():button(page,k).click()
  await hit('play')
  if(!isMobile)await page.keyboard.down('w')
  await screen(page,'game')
  await page.waitForFunction(()=>(window as unknown as Client).game.race.timing.hot)
  if(isMobile)await page.locator('#jump-key').tap()
  else await page.keyboard.press('Space')
  await page.waitForFunction(()=>(window as unknown as Client).game.race.status==='air')
  if(isMobile)await hit('pause')
  else await page.keyboard.press('Escape')
  await screen(page,'pause')
  const state=await client(page)
  expect(state.phase).toBe('air')
  const skeleton=()=>page.evaluate(()=>{
    const hero=(window as unknown as Client).game.arena!.hero
    const landmarks:number[]=[]
    hero.root.traverse(o=>{if('isBone' in o)landmarks.push(...o.matrixWorld.elements)})
    return landmarks
  })
  const initial=await skeleton()
  const capture=async()=>page.evaluate(()=>{
    const gfx=(window as unknown as Client).game.arena!.gfx
    const c=gfx.camera
    return {fov:c.fov,aspect:c.aspect,x:c.position.x,
      exposure:gfx.renderer.toneMappingExposure,pan:c.view?.enabled}
  })
  const before=await capture()
  await hit('photo')
  await expect(page.locator('#photo-studio')).toBeVisible()
  await expect(page.locator('#frame-step')).toHaveCount(0)
  await mkdir('artifacts/photos',{recursive:true})
  const prefix=`artifacts/photos/${info.project.name}-live`
  await page.screenshot({path:prefix+'.png',scale:'css'})
  if(isMobile){
    const cdp=await page.context().newCDPSession(page)
    const p={id:1,x:96,y:273},q={id:2,x:259,y:290}
    await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[p,q]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{...p,x:59},{...q,x:321}]})
    await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]})
  }else{
    await page.mouse.move(260,300)
    await page.mouse.down()
    await page.mouse.move(389,280,{steps:9})
    await page.mouse.up()
    await page.mouse.wheel(0,-242)
  }
  await expect.poll(async()=>(await capture()).fov).toBeLessThan(before.fov*.93)
  if(isMobile)expect((await capture()).pan).toBe(true)
  else expect((await capture()).x).not.toBeCloseTo(before.x)
  await page.locator('#photo-exposure').evaluate(e=>{
    const el=e as HTMLInputElement
    el.value='-0.8';el.dispatchEvent(new Event('input',{bubbles:true}))
  })
  await expect.poll(async()=>(await capture()).exposure).toBeLessThan(before.exposure*.6)
  await pulse(3)
  await expect.poll(async()=>(await client(page)).photo).toBe('portrait')
  await pulse(2)
  await expect(page.locator('#photo-studio')).toBeHidden()
  await pulse(2)
  await expect(page.locator('#photo-studio')).toBeVisible()
  if(isMobile){
    await page.setViewportSize({width:844,height:390})
    await expect.poll(async()=>(await capture()).aspect).toBeCloseTo(844/390)
  }
  await page.screenshot({path:prefix+'-edited.png',scale:'css'})
  const near=async()=>{
    const after=await skeleton()
    return Math.max(...after.map((x,i)=>Math.abs(x-initial[i])))
  }
  expect(await near()).toBeLessThan(1e-5)
  await pulse(1)
  await expect(page.locator('#photo-studio')).toHaveCount(0)
  await screen(page,'pause')
  const restored=await capture()
  expect(restored.exposure).toBeCloseTo(before.exposure)
  expect(restored.pan).toBeFalsy()
  expect(restored.aspect).toBeCloseTo(isMobile?844/390:before.aspect)
  expect((await client(page)).frame).toBe(state.frame)
  expect(await near()).toBeLessThan(1e-5)
  await hit('back')
  await screen(page,'game')
  await page.waitForFunction(()=>(window as unknown as Client).game.race.target===0)
  expect((await client(page)).falls).toBe(0)
  expect(errors).toEqual([])
})
