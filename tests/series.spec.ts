import { test,expect,type Page } from '@playwright/test'
import type { Game } from '../src/Game'
import { Run } from '../src/run/Run'
import { Recorder } from '../src/run/records'
import { seriesKey } from '../src/run/series'
import { pace } from './pacer'

type BrowserGame=Window&{game:Game}
const snap=(page:Page)=>page.evaluate(()=>(window as unknown as BrowserGame).game.inspect())
const go=(page:Page,cmd:string)=>page.locator(`.view:not([inert]) [data-go="${cmd}"]:visible`).first().click()
const until=(page:Page,name:string)=>page.waitForFunction(n=>(window as unknown as BrowserGame).game.inspect().page===n,name,{timeout:24000})

async function atMenu(page:Page){
  const issues:string[]=[]
  page.on('pageerror',err=>issues.push(err.message))
  page.on('console',m=>{if(m.type()==='error')issues.push(m.text())})
  await page.routeWebSocket('**/*',()=>{})
  await page.goto('/?test=1',{waitUntil:'domcontentloaded'})
  await page.waitForFunction(()=>(window as unknown as BrowserGame).game)
  return issues
}

test('saving during a round restores the same tick, clock and position after a reload',async({page})=>{
  const issues=await atMenu(page)
  await go(page,'series');await go(page,'tour')
  await until(page,'count')
  await page.keyboard.down('w')
  await page.waitForFunction(()=>{const s=(window as unknown as BrowserGame).game.inspect()
    return s.page==='game'&&s.time>.35})
  await page.keyboard.press('Escape')
  await page.keyboard.up('w')
  await until(page,'pause')
  const before=await snap(page)
  expect(before.series?.round).toBe(1)
  await expect(page.locator('.series-status')).toContainText('Series')
  await go(page,'home')
  await page.reload()
  await page.waitForFunction(()=>(window as unknown as BrowserGame).game)
  await expect(page.locator('#series-entry')).toHaveClass(/continue/)
  await go(page,'series')
  await expect(page.locator('.leg.upcoming')).toContainText('Paused')
  await go(page,'resetSeries')
  await go(page,'back')
  await expect(page.locator('.leg.upcoming')).toContainText('Paused')
  await go(page,'tour')
  await until(page,'count')
  const after=await snap(page)
  for(const key of ['frame','x','y','s','time','flow','pose','phase','at','event','speed'] as const)expect(after[key]).toEqual(before[key])
  await page.keyboard.press('Escape');await go(page,'home')
  await go(page,'series');await go(page,'resetSeries')
  await go(page,'abandon');await until(page,'count')
  const next=await snap(page)
  expect(next.frame).toEqual(0)
  expect(next.phase).toBe('ready')
  expect(issues).toEqual([])
})

test('interruption on the final buzzer awards a real three-lap record and both menus play the same saved lap',async({page})=>{
  const seed=[0,1,2].map(id=>{
    const r=new Run(id,'elimination')
    const rec=new Recorder(r)
    while(!r.hasEnded&&r.frame<16000)rec.tick(pace(r,0,true,true,true))
    return rec.finish()
  })
  const live={...seed[2],frames:seed[2].frames-101}
  const cut=live.controls.findIndex((v,i)=>i%2===0&&v>=live.frames)
  if(cut>=0)live.controls=live.controls.slice(0,cut)
  const key=seriesKey('elimination')+'/active'
  await page.addInitScript(({key,run})=>{
    if(!sessionStorage.getItem('prepared')){
      sessionStorage.setItem('prepared','1')
      localStorage.setItem(key,run)
    }
  },{key,run:JSON.stringify({v:1,rounds:seed.slice(0,2),live})})
  const issues=await atMenu(page)
  await go(page,'series')
  await expect(page.locator('.tab[aria-pressed=true]')).toHaveText('One life')
  await go(page,'tour');await until(page,'result')
  const end=await snap(page)
  expect(end.series?.finished).toBe(3)
  expect(end.series?.time).toBeCloseTo(seed.reduce((a,t)=>a+t.time,0),6)
  expect(end.series?.pb).toBe(true)
  await expect(page.locator('.champion')).toBeVisible()
  expect(await page.evaluate(k=>localStorage.getItem(k),key)).toBeNull()
  await go(page,'splits-last');await go(page,'watch-splits');await until(page,'replay')
  await go(page,'stop');await go(page,'back')
  await expect(page.locator('.champion')).toBeVisible()
  await go(page,'home')
  await page.reload();await page.waitForFunction(()=>(window as unknown as BrowserGame).game)
  await go(page,'records');await go(page,'mode-elimination');await go(page,'series-record')
  await expect(page.locator('button.leg')).toHaveCount(3)
  await go(page,'splits-leg0')
  await expect(page.locator('.splits-row:not(.head)').last()).toContainText('Mega Wall')
  await go(page,'watch-splits');await until(page,'replay')
  expect((await snap(page)).stage).toBe(0)
  await go(page,'stop');await go(page,'back')
  await expect(page.locator('button.leg')).toHaveCount(3)
  await go(page,'standings');await go(page,'tour');await until(page,'count')
  const start=await snap(page)
  expect(start.series?.round).toBe(1)
  expect(start.series?.time).toBe(0)
  expect(issues).toEqual([])
})
