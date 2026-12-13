import type { Quality } from '../render/Optics'
import type { CameraMode } from '../render/Broadcast'
import { clamp } from '../run/courses'
import { freshBindings,readBindings,type Bindings } from '../input/Bindings'

export type Prefs = {
  muted:boolean, master:number, music:number, effects:number, quality:Quality,
  reduced:boolean, auto:boolean, hints:boolean, phantom:boolean, camera:CameraMode,
  vibration:boolean, controls:'auto'|'touch'|'keys',bindings:Bindings,
  leftHanded:boolean,holdPull:boolean,deadzone:number,sensitivity:number,shake:number,softFlash:boolean
}
const key='ninja-rush/preferences/v1'
const initial:Prefs={
  muted:false, master:.9, music:.82, effects:.9, quality:'auto',
  reduced:matchMedia('(prefers-reduced-motion: reduce)').matches, auto:matchMedia('(pointer:coarse)').matches,
  hints:true, phantom:true, camera:'chase', vibration:true, controls:'auto',
  leftHanded:false,holdPull:false,deadzone:.16,sensitivity:1,shake:1,softFlash:false,bindings:freshBindings(),
}

export function readPrefs() {
  const v={...initial,bindings:freshBindings()}
  try {
    const saved=JSON.parse(localStorage.getItem(key)||'null')
    if(!saved)return v
    for(const k of Object.keys(v) as (keyof Prefs)[]) {
      if(typeof saved[k]!==typeof v[k])continue
      if(k==='quality'&&['auto','high','balanced','fast'].includes(saved[k]))v[k]=saved[k]
      if(k==='camera'&&['chase','broadcast','profile'].includes(saved[k]))v[k]=saved[k]
      if(k==='controls'&&['auto','touch','keys'].includes(saved[k]))v[k]=saved[k]
      if(k==='master'||k==='music'||k==='effects'||k==='shake')v[k]=clamp(saved[k])
      if(k==='deadzone')v[k]=clamp(saved[k],.05,.45)
      if(k==='sensitivity')v[k]=clamp(saved[k],.5,1.5)
      if(k==='bindings')v[k]=readBindings(saved[k])
      if(typeof v[k]==='boolean')Object.assign(v,{[k]:saved[k]})
    }
  }catch{/* Play with defaults if storage is restricted. */}
  return v
}
export function savePrefs(p:Prefs) {
  try{localStorage.setItem(key,JSON.stringify(p))}catch{/* In-memory for this visit. */}
}
