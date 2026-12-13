import type { Run,RunMode } from '../run/Run'
import { icon,type Icon } from './icons'

export const modes:Record<RunMode,[string,string]>={
  standard:['Time trial','Race the clock. Each fall adds 1.75 s and returns you to the start of that obstacle.'],
  elimination:['One life','Touch the water or miss a bar and the run ends. Only a clean finish counts.'],
  practice:['Practice','Start on any obstacle. No clock limit, no penalties and no records.']
}
export const cleanText=(n:number,s:string)=>n+' '+s+(n===1?'':'s')
export const btn=(action:string,name:string,symbol?:Icon,cls='plain')=>
  `<button data-go="${action}" class="${cls}">${symbol?icon(symbol):''}${name}</button>`
export const cta=(action:string,name:string)=>`<button data-go="${action}" class="cta">${name}${icon('fast')}</button>`
export const close=(name:string)=>`<button data-go="back" class="icon close" title="${name}" aria-label="${name}">${icon('x')}</button>`
export const heading=(name:string,overline:string,symbol:Icon)=>`<div class="overline">${icon(symbol)}${overline}</div><h2>${name}</h2>`
export const tab=(action:string,name:string,active:boolean)=>`<button class="tab" data-go="${action}" aria-pressed="${active}">${name}</button>`
export const intro=(run:Run)=>`${run.course.name}<em></em>${modes[run.mode][0]}`
export const secs=(delta:number)=>(delta<-.004?'−':delta>.004?'+':'')+Math.abs(delta).toFixed(2)
export const modeButtons=(mode:RunMode,practice=true)=>`<div class="tabs">${(Object.keys(modes) as RunMode[])
  .filter(m=>practice||m!=='practice').map(m=>tab('mode-'+m,modes[m][0],mode===m)).join('')}</div>`
