import { SHAFT_HEIGHT,SHAFT_STRIDE,clamp,damp,smooth } from './courses'
import { PERFECT,type Zone } from './technique'

/** One pulse per pair of opposite hand and foot plants. A well-timed
 * push puts speed into the *next* extension. It never advances the root
 * discontinuously, even if a jump arrives exactly on a support change. */
export const PRESS_ZONE:Zone=[.326,.982]
export const PRESS_TARGET=.719
const tol=(1-PERFECT)/1.31
export const PRESS_SWEET:Zone=[PRESS_TARGET-tol,PRESS_TARGET+tol]
const cycles=Math.round(SHAFT_HEIGHT/SHAFT_STRIDE)

export class ClimbBeat {
  speed=0
  height=0
  private charge=0
  private spent=-1
  private until=0
  pushes=0
  accurate=0
  get step(){return this.height/SHAFT_STRIDE}
  get phase(){return this.step-Math.floor(this.step)}
  get peak(){return this.height>=SHAFT_HEIGHT}
  get last(){return this.step>=cycles-1}
  get active(){return !this.last&&this.spent<Math.floor(this.step)}
  get open(){return this.active&&this.phase>=PRESS_ZONE[0]&&this.phase<=PRESS_ZONE[1]}
  get quality(){return clamp(1-Math.abs(this.phase-PRESS_TARGET)*1.31)}
  reset(){
    this.height=this.speed=this.charge=this.until=this.pushes=this.accurate=0
    this.spent=-1
  }
  drive(){
    const q=this.quality
    this.pushes++
    if(q>PERFECT)this.accurate++
    this.charge=.21+.377*q
    this.spent=Math.floor(this.step)
    this.until=this.step+1.11
    return q
  }
  tick(dt:number,forward:number){
    const power=this.charge*smooth((this.until-this.step)/.32)
    const tempo=.976+.024*Math.cos(this.phase*Math.PI*4)
    const braking=1-.6*smooth((this.step-cycles+.36)/.36)
    const desired=clamp(forward)*(.781+power)*tempo*braking
    this.speed=damp(this.speed,desired,19,dt)
    this.height=Math.min(SHAFT_HEIGHT,this.height+dt*this.speed)
    if(this.peak)this.speed=0
  }
}
