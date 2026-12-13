import { clamp, type Event, type Mark, type Point } from './courses'
import { PERFECT,type Zone } from './technique'

/** One opposing pair of padded spokes guards each crossing. A positive
 * period sends the lower baton right. The second bank reverses rotation. */
export const WHEEL = { axis:3.58, radius:.153, length:2.739, limit:3.52 }
export const wheelWindow:Zone=[.247,.753]
/** At full extension the runner crosses two rotor planes, a quarter
 * and three quarters of the way along the arc. The opening is shorter
 * than for one crossing because the two gates are out of phase. */
export const SKIP={ duration:.533, charge:.421, rest:.565, plant:.274, ideal:.34 }
export const skipWindow:Zone=[.162,.419]
export const skipSweet:Zone=[SKIP.ideal-(1-PERFECT)/4.7,SKIP.ideal+(1-PERFECT)/4.7]
export const skipQuality=(phase:number)=>clamp(1-Math.abs(phase-SKIP.ideal)*4.7,.49,1)
export const wheelTime = (next:Mark)=>next.hold==='deck'?.576:.414
export const wheelPlane = (a:Mark,b:Mark)=>(a.s+b.s)*.5
export const wheelAngle = (m:Mark,t:number)=>Math.PI*(t/Math.abs(m.rise)+m.seed)*Math.sign(m.rise)
/** Start the sound ahead of the vertical so the rush peaks as the foam
 * reaches the bottom of its travel, even when nobody is jumping. */
export function paddlePass(m:Mark,clock:number,dt:number){
  const u=(clock+.137)/Math.abs(m.rise)+m.seed
  return Math.floor(u)>Math.floor(u-dt/Math.abs(m.rise))
}
export function crossingPhase(m:Mark,next:Mark,t:number){
  const half=(t+.5*wheelTime(next))/Math.abs(m.rise)+m.seed
  return half-Math.floor(half)
}

/** A start in the last sliver of an existing cue must not invite a tap
 * after the gap has already closed. Skilled players can still anticipate
 * the crossing from the physical sweep, even with coaching turned off. */
export function openCycle(m:Mark,next:Mark,now:number,standing:number){
  const phase=crossingPhase(m,next,now)
  return phase>=wheelWindow[0]&&phase<=wheelWindow[1]&&
    phase-standing/Math.abs(m.rise)<.438
}

/** Closest distance from the runner's swept volume to the rotating
 * foam. Projection onto a diameter covers both arms of the same axle.
 * The cue is a forecast. Only an actual crossing can knock a runner off. */
export function hitSpoke(e:Event,m:Mark,next:Mark,at:Point,t:number){
  const ds=at.s-wheelPlane(m,next)
  const radius=WHEEL.radius+.321
  if(Math.abs(ds)>radius)return false
  const theta=wheelAngle(m,t),sin=Math.sin(theta),cos=Math.cos(theta)
  const head=at.y+1.445-e.y-WHEEL.axis
  const hip=at.y+.706-e.y-WHEEL.axis
  const u=clamp(at.x*sin-head*cos,-WHEEL.length,WHEEL.length)
  const h=clamp(-u*cos,hip,head)
  const l=clamp(at.x*sin-h*cos,-WHEEL.length,WHEEL.length)
  const lateral=at.x-l*sin,altitude=h+l*cos
  return ds*ds+lateral*lateral+altitude*altitude<radius*radius
}
