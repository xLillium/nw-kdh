import { clamp, smooth } from './courses'
import { PERFECT } from './technique'

/** Four rotating bodies on paired cables. Distances are relative to the
 * leading edge of the runway. Each set of bearings is free to rotate. */
export const BALL={radius:.787,first:1.388,pitch:1.928,length:5.12,axle:1.004,count:4}
export const seat=(i:number)=>BALL.first+i*BALL.pitch
export const BRIDGE={
  charge:.39,
  open:seat(1)-.833,
  close:seat(3)+.344,
  push:.227,
  step:.294,
  takeoff:seat(2)-1.034,
  longStart:seat(0)-.976,
  longEnd:seat(1)-.294,
}
const total=BRIDGE.close+.25
export const bridgeWindow:[number,number]=[BRIDGE.open/total,BRIDGE.close/total]
export const longWindow:[number,number]=[BRIDGE.longStart/total,BRIDGE.longEnd/total]
export const bridgeProgress=(s:number)=>clamp(s/total)
export const bridgeQuality=(s:number)=>clamp(1-Math.abs(s-BRIDGE.takeoff)/3.852,.18,1)
export const longQuality=(s:number)=>clamp(.98-.131*Math.abs(s-seat(0)-.43),.68,1)
const flyRadius=(.98-PERFECT)/.131
export const longSweet:[number,number]=[Math.max(longWindow[0],bridgeProgress(seat(0)+.43-flyRadius)),
  Math.min(longWindow[1],bridgeProgress(seat(0)+.43+flyRadius))]
const sweet=(1-PERFECT)*3.852
export const bridgeSweet:[number,number]=[(BRIDGE.takeoff-sweet)/total,(BRIDGE.takeoff+sweet)/total]

export type SphereHit={at:number,force:number}
export function ballAt(i:number,time:number,hit?:SphereHit){
  const age=hit?Math.max(0,time-hit.at):0
  // The foot drives the top of the globe backwards. The much heavier
  // axle responds slowly, followed by a damped return towards equilibrium.
  const power=hit?.force??0
  const angle=-.069*Math.sin(age*3.13)*Math.exp(-1.28*age)*power
  const spin=power*(.093*(-Math.expm1(-age*3.24))+
    2.67*(-Math.expm1(-Math.max(0,age-.094)*1.48))**2)
  const d=seat(i)+BALL.length*Math.sin(angle)
  const y=BALL.length*(1-Math.cos(angle))-BALL.radius
  return {d,y,spin,angle}
}

export class SpinningBridge {
  readonly hits:SphereHit[]=[]
  launch=-1
  quality=0
  long=false
  reset(){
    this.hits.length=0
    this.launch=-1;this.quality=0;this.long=false
  }
  plant(d:number,speed:number,clock:number){
    const i=this.hits.length
    if(i===BALL.count||d<seat(i)-BRIDGE.step)return false
    this.hits.push({at:clock,force:clamp(.24+speed*.097,.74,1.35)})
    return true
  }
  commit(d:number,long:boolean){
    if(this.launch!==-1)return
    this.launch=long?1:d<=seat(2)+BRIDGE.push?2:3
    this.quality=long?longQuality(d):bridgeQuality(d)
    this.long=long
  }
  get leaving(){return this.launch>=0}
  support(d:number,x:number,time:number){
    // Shift the stance with the crest while each boot is loaded.
    const i=Math.round((d-BALL.first)/BALL.pitch)
    const b=ballAt(i,time,this.hits[i])
    const weight=i<0||i>=BALL.count?0:1-smooth((Math.abs(d-seat(i))-.415)/.51)
    const advance=(b.d-seat(i)-b.spin*BALL.radius)*weight
    const cap=Math.sqrt(Math.max(.09,BALL.radius**2-x*x))
    return {travel:d-advance,rise:(b.y+cap)*weight,bank:-x/cap*weight}
  }
}
