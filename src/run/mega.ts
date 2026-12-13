import { CLIMB, climbPath } from '../hero/climb'
import { clamp, smooth } from './courses'
import { PERFECT } from './technique'

/** Gangnam's optional left lane. The buzzer, top pocket and last step
 * keep the same spacing as on the original ramp. Only the flight grows. */
export const MEGA={
  x:-4.6,height:5.64,extra:5.64-CLIMB.height,cutoff:32,
  laneEnd:6.84, threshold:-.846,
  open:.259, ideal:.552, close:.746,
  lift:(2.272-1.10)/4.10*CLIMB.duration,
  catch:(2.562-1.10)/4.10*CLIMB.duration,
  extraTime:.297,
}
export const driveWindow:[number,number]=[MEGA.open/MEGA.lift,MEGA.close/MEGA.lift]
const radius=(1-PERFECT)*.473
export const driveSweet:[number,number]=[(MEGA.ideal-radius)/MEGA.lift,(MEGA.ideal+radius)/MEGA.lift]
export const driveQuality=(seconds:number)=>clamp(1-Math.abs(seconds-MEGA.ideal)/.473,.21,1)
export function wallPath(seconds:number,mega=false){
  let base=seconds,offset=0
  if(mega&&seconds>MEGA.lift){
    if(seconds>=MEGA.catch+MEGA.extraTime){
      base=seconds-MEGA.extraTime
      offset=MEGA.extra
    }else{
      // Inverse of the strictly increasing clock t = flight + extra*S(u).
      // At both contacts the extra time and rise have zero derivative.
      // Carry more vertical speed into the first half of the new arc.
      const dt=seconds-MEGA.lift,span=MEGA.catch-MEGA.lift
      let u=dt/(span+MEGA.extraTime)
      for(let i=0;i<5;i++){
        const error=u*span+MEGA.extraTime*smooth(u)-dt
        u=clamp(u-error/(span+6*MEGA.extraTime*u*(1-u)))
      }
      base=MEGA.lift+span*u
      offset=MEGA.extra*(smooth(u)+1.16*(u*(1-u))**2)
    }
  }
  const phase=clamp(base/CLIMB.duration)
  const {s,y}=climbPath(phase)
  return {phase,s,y:y+offset}
}

export type LaneChange={x:number,distance:number,slope:number}
/** Hermite merge. Preserve lateral velocity at the split and reach a
 * straight run just ahead of the first baked contact on the ramp. */
export function mergeLane(path:LaneChange,distance:number,lane=MEGA.x){
  const length=path.distance-.46
  const u=clamp((path.distance-distance)/length)
  return path.x+(lane-path.x)*smooth(u)+path.slope*length*u*(1-u)**2
}
export type WallMiss={start:number,height:number,time:number}
export function retreat(start:number,height:number):WallMiss{
  // At a failed final step, spring away from the face and land back
  // on the crash mat. Positive height is relative to the flat runway.
  const time=(3.47+Math.sqrt(3.47**2+2*17.84*height))/17.84
  return {start,height,time}
}
export function retreatPath(miss:WallMiss,t:number){
  const t0=Math.min(t,miss.time),u=t0/miss.time
  const y=Math.max(0,miss.height+t0*(3.47-8.92*t0))
  const s=miss.start-(miss.start+.78)*u*(.724+.276*u)
  return {s,y,vy:3.47-t0*17.84,contact:t-miss.time}
}
