import { clamp, type Mark } from './courses'
import { PERFECT, type Zone } from './technique'

export const CLIFF={period:2.76,flight:.621,maxReach:.402}
const TAU=Math.PI*2
const rate=TAU/CLIFF.period
const wrap=(n:number)=>n-Math.floor(n)
export const ledgeSide=(m:Mark)=>m.x<0?-1:1
export const ledgeLevel=(m:Mark,t:number)=>m.y+m.rise*Math.cos(rate*t+m.seed)
export const isTurn=(a:Mark|undefined,b:Mark|undefined)=>
  a?.hold==='ledge'&&b?.hold==='ledge'&&ledgeSide(a)!==ledgeSide(b)
export const turnQuality=(phase:number)=>clamp(1-Math.abs(phase-.5)*2.21,.183,1)
export const turnSweet:Zone=[.5-(1-PERFECT)/2.21,.5+(1-PERFECT)/2.21]

type Beat={offset:number,range:Zone}
const phases=new WeakMap<Mark,Beat>()
/** Solve the height difference at the predicted catch as a single wave.
 * Both rails share a frequency, with separate offsets and travel lengths.
 * Passing through the bottom of that wave gives the easiest reach. */
export function turnBeat(m:Mark,next:Mark,t:number,waiting:number){
  let b=phases.get(m)
  if(!b){
    const future=next.seed+rate*CLIFF.flight
    const a=next.rise*Math.cos(future)-m.rise*Math.cos(m.seed)
    const s=next.rise*Math.sin(future)-m.rise*Math.sin(m.seed)
    const fraction=(CLIFF.maxReach-next.y+m.y)/Math.max(.00001,Math.hypot(a,s))
    const edge=Math.acos(clamp(fraction,-1,1))/TAU
    b={offset:Math.atan2(s,a)/TAU,range:[edge,1-edge]}
    phases.set(m,b)
  }
  const phase=wrap(t/CLIFF.period+b.offset)
  const [open,close]=b.range
  const aligned=phase>=open&&phase<=close
  const start=phase-waiting/CLIFF.period
  const hot=aligned&&start<=close-.39/CLIFF.period
  return {phase,aligned,hot,range:b.range}
}
