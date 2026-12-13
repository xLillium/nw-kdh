import { clamp } from '../run/courses'

export const actions={
  run:'Run & climb',left:'Steer left',right:'Steer right',jump:'Jump, release & pull',
  slide:'Slide',boost:'Speed burst',camera:'Switch camera',retry:'Retry obstacle',
} as const
export type Action=keyof typeof actions
export type Device='keys'|'touch'|'pad'
export type Remappable=Exclude<Device,'touch'>
export type Bindings={keys:Record<Action,string>,pad:Record<Action,number>}
export type Capture={device:Remappable,action:Action}
export const actionList=Object.keys(actions) as Action[]
export const standard:Bindings={
  keys:{run:'KeyW',left:'KeyA',right:'KeyD',jump:'Space',slide:'KeyS',boost:'ShiftLeft',camera:'KeyC',retry:'KeyR'},
  pad:{run:7,left:14,right:15,jump:0,slide:1,boost:2,camera:3,retry:8},
}
const shortcuts:Record<string,Action>={
  KeyZ:'run',KeyQ:'left',ArrowUp:'run',ArrowLeft:'left',ArrowRight:'right',ArrowDown:'slide',
  ControlLeft:'slide',ControlRight:'slide',ShiftRight:'boost',Enter:'jump',
}
const padExtra:Record<number,Action>={5:'boost',6:'slide',12:'run'}
const system=new Set(['KeyM','KeyF','KeyP'])
const keyPattern=/^(Key[A-Z]|Digit[0-9]|Numpad[0-9]|Space|Enter|Shift(Left|Right)|Control(Left|Right)|Arrow(Left|Right|Up|Down)|Comma|Period|Slash|Semicolon|Quote|Minus|Equal|Bracket(Left|Right))$/
const names:Record<string,string>={
  ArrowLeft:'←',ArrowRight:'→',ArrowUp:'↑',ArrowDown:'↓',ShiftLeft:'Shift',ShiftRight:'R Shift',ControlLeft:'Ctrl',
  ControlRight:'R Ctrl',Comma:',',Period:'.',Slash:'/',Semicolon:';',Quote:"'",Minus:'−',Equal:'=',BracketLeft:'[',BracketRight:']',
}
const padNames=['A','B','X','Y','LB','RB','LT','RT','View','Menu','L3','R3','↑','↓','←','→']
const psNames=['×','○','□','△','L1','R1','L2','R2','Create','Options','L3','R3','↑','↓','←','→']
const switchNames=['B','A','Y','X','L','R','ZL','ZR','−','+','L3','R3','↑','↓','←','→']
export type Family='standard'|'playstation'|'nintendo'
export const padFamily=(id:string):Family=>/054c|dualsense|dualshock|playstation/i.test(id)?'playstation':
  /057e|nintendo|joy-con/i.test(id)?'nintendo':'standard'
export const padName=(id:number,family:Family='standard')=>
  (family==='playstation'?psNames:family==='nintendo'?switchNames:padNames)[id]||'—'

const labels=new Map<string,string>()
export function learnKey(code:string,label:string) {
  // Retain only the printed letter of a known physical key. No text entry.
  if(/^Key[A-Z]$/.test(code)&&/^[A-Za-z]$/.test(label))labels.set(code,label.toUpperCase())
}
export const keyName=(code:string)=>labels.get(code)||names[code]||code.replace(/^Key|^Digit/,'').replace(/^Numpad/,'Num ')
export const prompt=(m:Bindings,device:Remappable,a:Action,family?:Family)=>
  device==='pad'?padName(m.pad[a],family):keyName(m.keys[a])

export function freshBindings():Bindings {
  return {keys:{...standard.keys},pad:{...standard.pad}}
}
export function allowed(d:Remappable,code:unknown) {
  return d==='keys'?typeof code==='string'&&keyPattern.test(code)&&!system.has(code):
    typeof code==='number'&&Number.isInteger(code)&&code>=0&&code<16&&code!==9
}
export function readBindings(saved:Partial<Bindings>|null) {
  const clean=freshBindings()
  if(!saved)return clean
  for(const d of ['keys','pad'] as const){
    const map=saved[d]
    if(!map)continue
    const values=actionList.map(k=>map[k])
    if(values.every(v=>allowed(d,v))&&new Set(values).size===actionList.length){
      for(const k of actionList)Object.assign(clean[d],{[k]:map[k]})
    }
  }
  return clean
}
export function assign(m:Bindings,bind:Capture,code:string|number) {
  const {device,action}=bind
  if(!allowed(device,code))return {ok:false}
  const keys=m[device],swap=actionList.find(k=>k!==action&&keys[k]===code)
  if(swap)keys[swap]=keys[action]
  Object.assign(keys,{[action]:code})
  return {ok:true,swap}
}
export function mappings(map:Bindings) {
  const keys=new Map<string,Action>(),pad=new Map<number,Action>()
  for(const [k,a] of Object.entries(shortcuts)) {
    if(map.keys[a]===standard.keys[a]||k.startsWith('Arrow'))keys.set(k,a)
  }
  for(const [k,a] of Object.entries(padExtra)){
    if(map.pad[a]===standard.pad[a])pad.set(+k,a)
  }
  for(const action of actionList){
    keys.set(map.keys[action],action)
    pad.set(map.pad[action],action)
  }
  return {keys,pad}
}
/** Remap the circular range outside the quiet centre. The same response
 * applies on both diagonals. A relaxed curve gives finer log corrections. */
export function stick(x:number,y:number,dead=.16,gain=1) {
  const length=Math.hypot(x,y)
  if(!Number.isFinite(length)||length<=dead||dead<0||dead>=1||!Number.isFinite(gain))return {x:0,y:0}
  const response=clamp(Math.pow(clamp((length-dead)/(1-dead)),1.28)*gain)
  return {x:x*response/length,y:y*response/length}
}
