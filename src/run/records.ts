import { Run, STEP, type Control, type RunMode, type Split } from './Run'
import { clamp, CIRCUITS } from './courses'
import { BUZZER } from '../hero/climb'

/** One tape contains only input transitions, timing and the published
 * score. A ghost goes through exactly the same simulation as a live run. */
export type RunInput = {
  v:2, route:string, id:number, mode:RunMode, origin:number, frames:number, controls:number[],
}
export type Tape = RunInput & {
  time:number, falls:number, splits:Split[], combo:number, perfects:number, flow:number,mega?:boolean
}

// Bump when an input has different consequences. The hash also separates
// layouts, so a new stage can never erase the old one's personal best.
const judge=[7,5,6,2,1]
const routes=CIRCUITS.map(c=>{
  const data=JSON.stringify([judge[c.id],STEP,c.limit,c.events.map(e=>[e.kind,e.edge,e.end,e.y,e.top,e.targets])])
  let h=0x811c9dc5
  for(let i=0;i<data.length;i++)h=Math.imul(h^data.charCodeAt(i),0x01000193)
  return (h>>>0).toString(36)
})
export const recordKey=(id:number,mode:RunMode)=>`ninja-rush/v2/${mode}/${id}/${routes[id]}`
const oldKey=(id:number,mode:RunMode)=>`ninja-rush/v1/${mode}/${id}`
const maxFrames=(id:number)=>Math.ceil((CIRCUITS[id].limit+BUZZER.duration)/STEP)+2
function encode(c:Control,retry:boolean) {
  return Math.round(clamp(c.steer,-1,1)*126+126) |
    (Math.round(clamp(c.run)*126)<<8) | (+c.jump<<15) | (+c.slide<<16) | (+c.boost<<17) | (+retry<<18)
}
function decode(bits:number):Control {
  return {steer:((bits&255)-126)/126,run:((bits>>8)&127)/126,
    jump:Boolean(bits&32768),slide:Boolean(bits&65536),boost:Boolean(bits&131072)}
}
export class Recorder {
  controls:number[]=[]
  private last=-1
  private origin=-1
  constructor(readonly race:Run){}
  /** Restore only from physical inputs. Suspended runs never deserialize
   * athlete transforms, grip, scores or individual obstacle state. */
  static resume(data:RunInput,id:number,mode:RunMode):Recorder|undefined {
    if(!validInput(data,id,mode))return
    const r=new Run(id,mode),rec=new Recorder(r)
    r.frame=data.origin;r.clock=r.pose.time=r.frame*STEP
    let cursor=0,bits=126
    for(let i=0;i<data.frames;i++){
      if(data.controls[cursor]===i){bits=data.controls[cursor+1];cursor+=2}
      rec.tick(decode(bits),!!(bits&262144))
      r.queue.length=0
      if(r.hasEnded||r.status==='ready')return
    }
    return rec
  }
  tick(c:Control,retry=false) {
    const r=this.race
    const code=encode(c,retry),input=decode(code)
    // An analogue movement near the dead zone may round across the start
    // threshold. The tape and the race clock have to judge the same value.
    if(this.origin<0 && (input.run>0||input.jump||Math.abs(input.steer)>=.1))this.origin=r.frame
    if(!r.practice&&code!==this.last&&this.origin>=0){
      this.controls.push(r.frame-this.origin,code)
      this.last=code
    }
    if(retry)r.retry()
    r.step(input)
  }
  snapshot():RunInput {
    const r=this.race
    return {v:2,route:routes[r.course.id],id:r.course.id,mode:r.mode,origin:this.origin,frames:r.frame-this.origin,
      controls:this.controls.slice()}
  }
  finish():Tape {
    const r=this.race
    return {...this.snapshot(),time:r.resultTime,falls:r.falls,splits:r.splits.map(s=>({...s})),combo:r.bestCombo,
      perfects:r.perfects,flow:r.flow,mega:r.clearMega}
  }
}
export class Playback {
  readonly race:Run
  frame=0
  private cursor=0
  private code=126
  constructor(readonly tape:Tape){
    this.race=new Run(tape.id,tape.mode)
    this.race.frame=tape.origin
    this.race.pose.time=tape.origin*STEP
    this.race.clock=tape.origin*STEP
  }
  tick(){
    if(this.frame>=this.tape.frames||this.race.hasEnded)return false
    const data=this.tape.controls
    if(this.cursor<data.length&&data[this.cursor]===this.frame){
      this.code=data[this.cursor+1];this.cursor+=2
    }
    if(this.code&262144)this.race.retry()
    this.race.step(decode(this.code))
    this.frame++
    return true
  }
  seek(seconds:number) {
    const to=Math.min(this.tape.frames,Math.round(seconds/STEP))
    while(this.frame<to&&this.tick())this.race.queue.length=0
  }
}

const whole=(v:number,lo:number,hi:number)=>Number.isSafeInteger(v)&&v>=lo&&v<=hi
const fraction=(v:number)=>Number.isFinite(v)&&v>=0&&v<=1
const near=(a:number,b:number)=>Math.abs(a-b)<.000001

/** Check indices and sizes before any simulation. No validation step runs
 * for more than a single course limit, even with a damaged local save. */
function validInput(t:RunInput,id:number,mode:RunMode){
  const c=CIRCUITS[id]
  if(!c||!t||t.v!==2||t.route!==routes[id]||t.id!==id||t.mode!==mode||mode==='practice'||
    !whole(t.frames,1,maxFrames(id))||!whole(t.origin,0,0xffffffff)||
    !Array.isArray(t.controls)||t.controls.length<2||t.controls.length>2*t.frames||
    t.controls.length%2!==0||t.controls[0]!==0)return false
  let last=-1
  for(let i=0;i<t.controls.length;i+=2){
    const frame=t.controls[i],code=t.controls[i+1]
    if(!whole(frame,last+1,t.frames-1)||!whole(code,0,0x7ffff)||(code&255)>252||((code>>8)&127)>126)return false
    last=frame
  }
  return true
}
function shape(t:Tape,id:number,mode:RunMode){
  const c=CIRCUITS[id]
  if(!validInput(t,id,mode)||
    !Number.isFinite(t.time)||t.time<=0||t.time>c.limit+.001||!fraction(t.flow)||
    (t.mega!==undefined&&typeof t.mega!=='boolean')||(t.mega&&(id!==0||t.falls!==0))||
    !whole(t.falls,0,mode==='elimination'?0:Math.floor(c.limit/1.75))||
    !whole(t.combo,0,t.frames)||!whole(t.perfects,0,t.frames)||
    !Array.isArray(t.splits)||t.splits.length!==c.events.length)return false
  let time=0,falls=0
  for(const s of t.splits){
    if(!s||!Number.isFinite(s.time)||s.time<=time||!fraction(s.flow)||!whole(s.falls,0,t.falls))return false
    time=s.time;falls+=s.falls
  }
  return falls===t.falls&&near(time,t.time)&&near(t.splits.at(-1)!.flow,t.flow)
}

/** Migrate old input tapes only when they still hit the same buzzer on
 * the same tick. This also catches a valid-looking JSON with a missing
 * release, a truncated replay, or a stale best after a physics change. */
export function readTape(raw:string,id:number,mode:RunMode):Tape|undefined {
  if(raw.length>520000)return
  try{
    const data=JSON.parse(raw)
    const t:Tape=data?.v===1?{...data,v:2,route:routes[id]}:data
    if(!shape(t,id,mode))return
    const replay=new Playback(t)
    replay.seek(t.frames*STEP)
    const r=replay.race
    if(replay.frame!==t.frames||r.status!=='done'||r.clearMega!==!!t.mega||!near(r.resultTime,t.time)||!near(r.flow,t.flow)||
      r.bestCombo!==t.combo||r.perfects!==t.perfects||r.falls!==t.falls||r.splits.length!==t.splits.length||
      !r.splits.every((s,i)=>near(s.time,t.splits[i].time)&&near(s.flow,t.splits[i].flow)&&s.falls===t.splits[i].falls))return
    return t
  }catch{return}
}

type StoragePort=Pick<Storage,'getItem'|'setItem'>
type Slot={tape?:Tape,note?:string,protected?:boolean}
const temporary='Your best is available for this visit only.'
const future='This device has a record from a newer game version.'
const broken='A damaged replay could not be loaded.'
const recovered='A previous best was restored from backup.'
const legacy='A past run used different rules. Its record is still on this device.'
const slotKey=(id:number,mode:RunMode,mega:boolean)=>recordKey(id,mode)+(mega?'/mega':'')

export class Records {
  private cache=new Map<string,Slot>()
  constructor(private store:()=>StoragePort){}
  private read(id:number,mode:RunMode,mega:boolean):Slot{
    const k=slotKey(id,mode,mega)
    let storage:StoragePort
    try{
      storage=this.store()
      const raw=storage.getItem(k)
      if(raw){
        const t=readTape(raw,id,mode)
        if(t&&(!mega||t.mega))return {tape:t}
        try{if(JSON.parse(raw)?.v>2)return {protected:true,note:future}}catch{/* try backup */}
      }
      const backup=storage.getItem(k+'.bak')
      const previous=backup&&readTape(backup,id,mode)
      if(previous&&(!mega||previous.mega))return {tape:previous,note:recovered}
      const old=mega?null:storage.getItem(oldKey(id,mode))
      if(old){
        const tape=readTape(old,id,mode)
        if(tape)return {tape}
        return {note:legacy}
      }
      return raw||backup?{note:broken}:{}
    }catch{return {note:'Device storage is unavailable. Times last for this visit only.'}}
  }
  private slot(id:number,mode:RunMode,mega=false){
    const k=slotKey(id,mode,mega)
    if(!this.cache.has(k))this.cache.set(k,this.read(id,mode,mega))
    return this.cache.get(k)!
  }
  best(id:number,mode:RunMode='standard',mega=false){
    if(mode==='practice'||!CIRCUITS[id]||(mega&&id!==0))return
    return this.slot(id,mode,mega).tape
  }
  note(id:number,mode:RunMode,mega=false){return this.slot(id,mode,mega).note}
  keep(t:Tape){
    if(!shape(t,t.id,t.mode))return false
    // A faster regular clear can never overwrite the high-wall reel.
    const overall=this.save(t,false)
    return t.mega?this.save(t,true)||overall:overall
  }
  private save(t:Tape,mega:boolean){
    const k=slotKey(t.id,t.mode,mega),prev=this.slot(t.id,t.mode,mega)
    if(prev.tape&&prev.tape.time<=t.time)return false
    const slot:Slot={tape:t,protected:prev.protected}
    this.cache.set(k,slot)
    if(prev.protected){slot.note=future+' '+temporary;return true}
    try{
      const storage=this.store()
      // setItem replaces a single item atomically. Save the verified prior
      // run first. Never rotate a corrupted primary into the good backup.
      if(prev.tape)storage.setItem(k+'.bak',JSON.stringify(prev.tape))
      storage.setItem(k,JSON.stringify(t))
    }catch{slot.note=temporary}
    return true
  }
}

const records=new Records(()=>localStorage)
export const best=(id:number,mode:RunMode='standard',mega=false)=>records.best(id,mode,mega)
export const recordNote=(id:number,mode:RunMode,mega=false)=>records.note(id,mode,mega)
export const keep=(t:Tape)=>records.keep(t)
