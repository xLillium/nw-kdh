import type { Grip, RunnerPose } from '../hero/types'
import { clamp, mix } from '../run/courses'
import { Run } from '../run/Run'

const continuous = [
  'clock','elapsed','s','x','y','vx','vy','speed','lean','flow','weight',
  'raised','pull','holdTime','swingTime','stageTime','barLift',
] as const
const movingGrip = (a:Grip|undefined,b:Grip|undefined,t:number):Grip|undefined =>
  a&&b?{x:mix(a.x,b.x,t),y:mix(a.y,b.y,t),z:mix(a.z,b.z,t)}:b

const repeat = new Set<RunnerPose['action']>([
  'run','balance','wall','ledge','rope','spider','chimney','grapple','hang','barrel','brachiate',
])

/**
 * A frame lives between two fixed ticks. Sample the actor, its support and
 * the camera from the same interval. Never feed an interpolated value back
 * to the judge, the replay tape or the input buffer.
 *
 * The two shadow objects reuse Run's derived getters (e.g. mark, rungProgress)
 * without constructing a new level on every display refresh. Grips are new
 * objects each simulation tick. Flight.time and the pose itself are mutable.
 */
export class MotionFrame {
  private before:Run=Object.create(Run.prototype)
  private display:Run=Object.create(Run.prototype)
  private lastPose={} as RunnerPose
  private visiblePose={} as RunnerPose
  private live?:Run
  private source?:RunnerPose
  private time=0
  capture(r:Run) {
    if(this.source!==r.pose){
      this.source=r.pose
      this.lastPose={...r.pose};this.visiblePose={...r.pose}
    }
    this.live=r
    Object.assign(this.before,r)
    this.before.pose=Object.assign(this.lastPose,r.pose)
    this.time=r.flight?.time||0
  }
  clear(){this.live=undefined}
  sample(r:Run,portion:number):Run {
    const a=this.before
    if(this.live!==r||a.frame+1!==r.frame||r.hasEnded||r.falls!==a.falls||
      (a.fallState&&!r.fallState)||Math.abs(a.s-r.s)>1.5)return r
    const t=clamp(portion)
    const out=Object.assign(this.display,r)
    const prev=a.pose,next=r.pose,p=out.pose=Object.assign(this.visiblePose,next)
    for(const key of continuous)out[key]=mix(a[key],r[key],t)
    const heading=r.yaw-a.yaw
    out.yaw=a.yaw+Math.atan2(Math.sin(heading),Math.cos(heading))*t
    if(a.status!==r.status){
      out.stageTime=r.stageTime;out.holdTime=r.holdTime
    }
    if(a.target!==r.target||a.at!==r.at){
      out.weight=r.weight;out.raised=r.raised;out.barLift=r.barLift
      out.pull=r.pull;out.holdTime=r.holdTime;out.swingTime=r.swingTime
    }
    if(a.rung!==r.rung)out.pull=r.pull
    if(a.flight&&r.flight&&a.flight===r.flight){
      out.flight={...r.flight,time:mix(this.time,r.flight.time,t)}
    }
    p.speed=out.speed;p.vy=out.vy;p.flow=out.flow
    p.steer=mix(prev.steer,next.steer,t)
    if(prev.tuck||next.tuck)p.tuck=mix(prev.tuck||0,next.tuck||0,t)
    if(prev.coil||next.coil)p.coil=mix(prev.coil||0,next.coil||0,t)
    if(prev.exit&&next.exit)p.exit={...next.exit,...movingGrip(prev.exit,next.exit,t)}
    if(prev.peelFrom&&next.peelFrom) {
      const start=prev.peelFrom,end=next.peelFrom
      p.peelFrom={...end,lean:mix(start.lean,end.lean,t),pitch:mix(start.pitch,end.pitch,t),grips:{
        left:movingGrip(start.grips.left,end.grips.left,t),
        right:movingGrip(start.grips.right,end.grips.right,t),
      }}
    }
    if(prev.action===next.action&&next.time>=prev.time) {
      p.time=mix(prev.time,next.time,t)
      const wrap=repeat.has(next.action)&&prev.phase-next.phase>.5
      const phase=mix(prev.phase,next.phase+(wrap?1:0),t)
      p.phase=wrap?phase%1:phase
    }
    if(prev.rollers!==undefined&&next.rollers!==undefined)p.rollers=mix(prev.rollers,next.rollers,t)
    if(prev.bridge!==undefined&&next.bridge!==undefined)p.bridge=mix(prev.bridge,next.bridge,t)
    if(prev.barrel!==undefined&&next.barrel!==undefined)p.barrel=mix(prev.barrel,next.barrel,t)
    if(prev.railLean!==undefined&&next.railLean!==undefined)p.railLean=mix(prev.railLean,next.railLean,t)
    if(prev.railPitch!==undefined&&next.railPitch!==undefined)p.railPitch=mix(prev.railPitch,next.railPitch,t)
    if(prev.brace!==undefined&&next.brace!==undefined)p.brace=mix(prev.brace,next.brace,t)
    if(prev.peel!==undefined&&next.peel!==undefined)p.peel=mix(prev.peel,next.peel,t)
    if(prev.wallRebound!==undefined&&next.wallRebound!==undefined)
      p.wallRebound=mix(prev.wallRebound,next.wallRebound,t)
    if(prev.belay!==undefined&&next.belay!==undefined)p.belay=mix(prev.belay,next.belay,t)
    if(prev.swing!==undefined&&next.swing!==undefined&&(!next.grips||prev.grips))
      p.swing=mix(prev.swing,next.swing,t)
    if(prev.grips&&next.grips){
      p.grips={
        left:movingGrip(prev.grips.left,next.grips.left,t),
        right:movingGrip(prev.grips.right,next.grips.right,t),
      }
    }
    return out
  }
}
