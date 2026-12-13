import { clamp, damp, mix, smooth, type Mark } from './courses'
import type { Zone } from './technique'

/** One continuous curve for the rail, the wheel centres and the grip.
 * The final 14% is a hydraulic stop. The athlete can put that change in
 * momentum into the next jump before the carriage comes to rest. */
export const RAIL_END = 1.14
export const GLIDER_ENTRY = -.716
export const GLIDER_GRIP = .195
export const GLIDER_BAR = 1.77
export const GLIDER_TRACK = .951
export const GLIDER_AXLE = 1.087
export const GLIDER_WHEEL = .157
export const glideZone = (m:Mark):Zone => [m.span<7?.46:.521,1]
const lip = (u:number)=>clamp((u-.698)/.302)
export function railY(m:Mark,u:number){
  return m.y+GLIDER_BAR+m.rise*smooth(u/.839)+.439*smooth(lip(u))
}
function derivative(m:Mark,u:number){
  const a=clamp(u/.839),b=lip(u)
  return (m.rise*6*a*(1-a)/.839+.439*6*b*(1-b)/.302)/m.span
}
function rolled(p:number){
  const t=clamp((p-.86)/.28)
  return p<.86?p:.86+.14*t*(2-t)
}
export function gliderAt(m:Mark,progress:number){
  const u=rolled(progress*RAIL_END)
  const gripS=m.s+u*m.span,gripY=railY(m,u)
  const angle=mix(GLIDER_ENTRY,.769,smooth((progress-.074)/.843))
  return {x:m.x,s:gripS+1.76*Math.sin(angle)-.07,y:gripY-1.76*Math.cos(angle),
    gripS,gripY,angle,u,slope:derivative(m,u)}
}
type Released={clock:number,time:number,rate?:number}
export function freeGlider(m:Mark,clock:number,off?:Released){
  // The unloaded trolley's brake closes as the athlete throws forward.
  // Integrate an exponentially damped coast. Letting it follow the athlete
  // at full speed would run the bar through her head on an early release.
  const dt=off?Math.max(0,clock-off.clock):0
  const coast=off?(off.rate??1)*.025*(-Math.expm1(-dt/.025)):0
  return gliderAt(m,off?Math.min(1,off.time+coast):0)
}

export class Carriage {
  progress=0
  rate=0
  tuck=0
  private work=0
  private entry=0
  start(quality:number){
    this.entry=4.26+quality*1.67
    this.work=this.progress=this.rate=this.tuck=0
  }
  advance(m:Mark,dt:number,down:boolean){
    const u=rolled(this.progress*RAIL_END)
    const drop=m.y+GLIDER_BAR-railY(m,u)
    const slope=derivative(m,u)
    const tuck=down?1-smooth((this.progress-.41)/.226):0
    this.tuck=damp(this.tuck,tuck,14,dt)
    // The effort of drawing both knees up in the trough adds kinetic
    // energy. Measure the input over time so rapid taps cannot stack it.
    this.work+=dt*this.tuck*Math.max(0,-slope)*77
    const energy=this.entry**2+2*13.8*drop+this.work-.75*u*m.span
    this.rate=Math.sqrt(Math.max(1,energy)/(1+slope*slope))/(m.span*RAIL_END)
    this.progress+=dt*this.rate
    return gliderAt(m,this.progress)
  }
}
