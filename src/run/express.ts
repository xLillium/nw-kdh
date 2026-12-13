import { BUZZER } from '../hero/climb'
import { clamp, podiumOrigin, type Course } from './courses'
import type { Run } from './Run'

export const HEAD_START=31.4
export const finishLine=(c:Course)=>podiumOrigin(c.events.at(-1)!).s+BUZZER.s
/** A fixed timetable, independent of the runner's speed. The express has
 * a rolling start and coasts into the platform. Par is the instant its nose
 * passes the plane of the button, regardless of jumps, retries or camera. */
export function trainAt(c:Course,t:number){
  const u=clamp(t/c.par)
  const span=finishLine(c)-HEAD_START
  const head=HEAD_START+span*u*(1.337-.337*u)
  const speed=span/c.par*(1.337-.674*u)
  const coast=clamp((t-c.par)/2.26)
  return {head:head+speed*2.26*coast*(1-.5*coast),speed:speed*(1-coast)}
}
export function serviceTime(r:Run){
  const post=r.reached?Math.max(0,(r.status==='done'?BUZZER.duration:r.stageTime)-BUZZER.hit):0
  if(!r.practice)return r.total+post
  // A standalone practice attempt can start on any deck. Stage the train
  // beside that deck without manufacturing a timed result.
  // Invert the timetable at the initial checkpoint only. Subsequent
  // sections keep that same clock, including after a rehearsal retry.
  const s=r.course.events[r.startAt].start+18
  const progress=clamp((s-HEAD_START)/(finishLine(r.course)-HEAD_START))
  const rehearsal=2*progress/(1.337+Math.sqrt(1.337**2-4*.337*progress))
  return r.course.par*rehearsal+r.total+post
}
export function leadInMetres(r:Run){
  const line=finishLine(r.course)
  const marker=r.reached?line:r.s
  return marker-trainAt(r.course,r.total).head
}
