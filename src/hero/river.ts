import type { Vector3 } from 'three/webgpu'
import { GRIP_HEIGHT, TANK, boardHalfWidth, stairHalfWidth } from '../run/rail'
import { boot,depth,fingers,foot,swingArm,wristTarget } from './anatomy'
import { bell,clamp,DEG,mix,poseQ,q,rx,ry,rz,step,v,type Rig } from './rig'
import { reachBody } from './support'
import type { RunnerPose } from './types'

const TAU=Math.PI*2

/** A backpedal on a curved moving surface. During stance the contact
 * travels exactly the arc covered by the drum, with the boot tangent to
 * the shell. Both halves of recovery meet that speed at the toe-off. */
export function barrel(b:Rig,p:RunnerPose){
  const balance=p.railLean||0,offset=p.barrel||0
  const radius=TANK.radius
  const roll=Math.asin(clamp(offset/radius,-.89,.89))
  const t=p.phase
  const load=bell(0,.098,.109,.314,p.time)
  const footfall=.5+.5*Math.sin(TAU*(t*2-.156))
  const stepSide=Math.sin(TAU*(t+.064))
  const r=-balance*15
  const pitch=13+load*13+roll*7
  b.torso(v(.036*stepSide+.056*balance,.837-.046*footfall-.127*load,-.041-.06*load-.068*offset),
    poseQ(pitch*.65,-stepSide*7,r*.48),poseQ(pitch,stepSide*8,r),poseQ(5+3*stepSide,-stepSide*3,r*.28),6)
  for(const s of b.sides){
    const a=s.sign,u=(t+(a===1?.222:.722))%1
    const support=.397,free=clamp((u-support)/(1-support))
    const z=(u-.5*support-step(0,1,free))*1.53
    const strideAngle=z/radius+roll
    const lift=Math.sin(free*Math.PI)**2
    const anklePitch=26*lift*(1-free)-9*lift*free
    const R=radius+depth(s,anklePitch)+.222*lift
    const ankle=v(a*(.132+.047*lift),R*Math.cos(strideAngle)-radius*Math.cos(roll),
      R*Math.sin(strideAngle)-offset-.032)
    foot(s,ankle,rx(strideAngle/DEG+anklePitch).multiply(ry(-a*5)),
      v(a*(.24+.19*load),.35,1),.01)
    const rocker=a*(stepSide*7+balance*19)
    swingArm(s,stepSide*8,15+rocker,13+7*load,64+rocker-9*load,.186,11,-7,4)
  }
}

/** Alternating dead hangs. The loaded arm stays rooted under the rung,
 * the pelvis follows half a beat later and the free knee counters the
 * swing. On the board, rotate the grasp into its two longitudinal rails. */
export function underhand(b:Rig,p:RunnerPose,left:Vector3|null,right:Vector3|null,open=0,peel=0,spread=0){
  const direction=p.flightOfSteps||0
  const board=direction===0
  const alpha=board?-(p.railLean||0)/DEG:0
  const arrival=bell(0,.105,.112,.438,p.time)
  const a=TAU*p.phase,move=Math.sin(a)
  const kick=Math.sin(a-.69)*step(0,.254,p.time)
  const pull=Math.sin(a)**2
  const ahead=board?.03:direction<0?-.029:.073
  const pivot=clamp(7.5*move+alpha*.335,-15,15)
  const hip=v(.032*kick-.039*alpha/25,.874+.017*pull-.021*arrival,-.042+.025*Math.cos(2*a+.38))
  const pelvis=poseQ(-11+2*direction,8*kick,-pivot*.61)
  const chest=poseQ(-9+6*move*move, -11*move,pivot)
  const gaze=poseQ(-19-10*direction+8*pull,-3*move,pivot*.32)
  const hands=b.sides.map((s,i)=>{
    const target=(i?right:left)??v(s.sign*(board?boardHalfWidth+spread:stairHalfWidth),GRIP_HEIGHT,.061)
    const yaw=board?-s.sign*90:0
    const handAxis=rz(alpha).multiply(rx(-(p.railPitch||0)/DEG)).multiply(ry(yaw))
    const arm=wristTarget(s,'bar',v(),board?76:69,0)
    arm.hand.premultiply(handAxis)
    arm.wrist.applyQuaternion(handAxis).add(target)
    // Open while crossing the gap, keep the supporting fingers closed.
    const moving=(s.sign*move*(p.side||1)<0)?pull:0
    const opening=Math.max(open,board?.412*moving:.983*step(.002,.158,moving))
    arm.wrist.add(v(-s.sign*.018*opening,.062*opening,0).applyQuaternion(arm.hand))
    arm.wrist.add(v(-s.sign*.047*peel,-.331*peel,-.066*peel))
    return {s,...arm,opening}
  })
  reachBody(b,hands,hip,pelvis,chest,gaze,24+4*move,6)
  for(const h of hands){
    const s=h.s,k=kick*s.sign
    s.arm.solve(h.wrist,v(s.sign*.82,-.4,-.78),h.hand,.002)
    fingers(s,1-.93*h.opening,h.fit)
    const knee=step(-.8,.94,k)
    const y=.229+.183*knee+.073*arrival+.051*pull
    const z=ahead-.162+.226*k-.194*arrival
    foot(s,v(s.sign*(.114+.052*knee),y,z),
      rx(43-31*knee+11*arrival).multiply(ry(-s.sign*(5+4*knee))),v(s.sign*.165,.37,1))
  }
}

/** Clean and press. Both heels load before the shutter moves, the hips
 * drive before the arms, and the fingers uncurl just before the slide. */
export function wallLift(b:Rig,p:RunnerPose,left:Vector3|null,right:Vector3|null){
  const u=p.phase,settle=p.brace??1
  const squat=settle*(1-step(.063,.65,u))
  const stand=step(.207,.671,u)
  const finish=step(.693,.93,u)
  const shoulder=step(.36,.91,u)
  const peel=p.peel||0
  const open=1-step(.675,1,settle)+step(.005,.306,peel)
  const pitch=14+26*squat-15*stand+4*Math.sin(Math.PI*u)
  const hipY=.823-.341*squat+.031*stand+.021*finish-.131*step(.389,1,peel)
  const hipZ=-.083-.062*squat+.121*stand
  const hip=v(.013*Math.sin(u*Math.PI),hipY,hipZ)
  const arms=b.sides.map(s=>{
    const sign=s.sign
    const g=(sign===1?left:right)??v(sign*.232,.5,.326)
    const move=v(sign*.264,.775,.189).lerp(g,step(0,.697,settle))
    const target=wristTarget(s,'bar',move,mix(-27,64,shoulder),0)
    target.wrist.add(v(-s.sign*.018*open,.064*open,0).applyQuaternion(target.hand))
    target.wrist.add(v(sign*.042,-.438,-.119).multiplyScalar(step(.277,1,peel)))
    return {...target,s,opening:open}
  })
  reachBody(b,arms,hip,poseQ(pitch*.65,-5,1.2),poseQ(pitch,0,0),
    poseQ(8+7*squat-25*shoulder,0,0),2+25*shoulder,9)
  for(const target of arms){
    const s=target.s,sign=s.sign
    s.arm.solve(target.wrist,v(sign*1.35,-.653,-.558),target.hand,.002)
    fingers(s,1-clamp(open)*.93,target.fit)
    boot(s,sign*.172,sign*.117-.028,4+5*finish-.96*sign,
      0,q(),v(sign*(.34+.23*squat),.21,1))
  }
}
