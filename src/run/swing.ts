import { clamp, damp, smooth, swingPeriod, type Mark } from './courses'

/** In whole revolutions from the back of a swing. Tuck on the descent
 * and open just before the bottom to carry speed into the release. */
export const TUCK_END=.194
const onset=.018
const open=.149
const bottom=.25

export class Pump {
  time=0
  tuck=0
  rate=1
  extension=0
  private opened=0
  private lastCycle=0
  reset(){
    this.time=this.tuck=this.extension=this.opened=this.lastCycle=0
    this.rate=1
  }
  advance(m:Mark,dt:number,down:boolean){
    const period=swingPeriod(m)
    const cycle=Math.floor(this.time/period)
    const u=this.time/period-cycle
    if(cycle!==this.lastCycle){
      this.opened=this.extension=0
      this.lastCycle=cycle
    }
    const before=this.tuck
    const high=1-smooth((u-.346)/.124)
    this.tuck=damp(before,down?high:0,down?14.1:17.3,dt)
    // A faster swing is possible with a shorter lever. Legs thrown out
    // through the trough transfer the stored angular speed to the upswing.
    // Count only the first uncoiling, even with repeated rapid inputs.
    const delta=clamp(before-this.tuck,0,1-this.opened)
    this.opened+=delta
    const carry=smooth((u-.053)/(open-.053))*(1-smooth((u-.237)/.105))
    this.extension+=carry*delta
    const shorten=.162*this.tuck*smooth((u-onset)/.105)*(1-smooth((u-.157)/.118))
    const trap=.287*this.tuck*smooth((u-.175)/.111)
    const kick=.355*this.extension*smooth((u-open)/(bottom-open))*(1-smooth((u-.39)/.198))
    this.rate=1/(1-shorten)**2+kick-trap
    this.time+=dt*this.rate
  }
  get clean(){return this.extension>.648&&this.tuck<.21}
}
