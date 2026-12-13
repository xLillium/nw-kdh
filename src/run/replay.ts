import type { CameraMode } from '../render/Broadcast'
import type { Tape } from './records'
import { RETRY_PENALTY,STEP } from './Run'

export type ReplayCamera=CameraMode|'director'
const cuts:ReplayCamera[]=['director','chase','broadcast','profile']
export const cameraName=(m:ReplayCamera)=>m==='director'?'TV cut':m==='profile'?'Side view':m==='chase'?'Chase':'Broadcast'
export function nextCamera(angle:ReplayCamera,reduced:boolean){
  const next=cuts[(cuts.indexOf(angle)+1)%cuts.length]
  return next==='director'&&reduced?'chase':next
}

/** The scoreboard includes fall penalties. Chapter marks and the player
 * use elapsed input ticks, excluding the wait at the start line. */
export function chapterTicks(tape:Tape) {
  let penalty=0
  const frames=[0]
  for(const s of tape.splits.slice(0,-1)){
    penalty+=s.falls*RETRY_PENALTY
    frames.push(Math.round((s.time-penalty)/STEP))
  }
  return frames
}
