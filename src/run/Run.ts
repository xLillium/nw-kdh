import { BUZZER, CLIMB, MANTLE, buzzerPath, mantlePath } from '../hero/climb'
import { LEDGE_STRIDE, ROPE_STRIDE, SPIDER_STRIDE, ledgeGrips, ropeGrips } from '../hero/holds'
import type { RunnerAction, RunnerPose } from '../hero/types'
import { CIRCUITS, LADDER_STEP, RUSH_GATES, RUSH_PADS, SPRING_LENGTH, SPRING_WIDTH, WALL_LINE, clamp, damp, grade, hillAt,waterline,
  freeSwing, isPad, isRun, isSpring, isSwing, logEdge, logRoll, logSupport, mix, padAt, podiumOrigin, sideAt, smooth, springY, swingAt } from './courses'
import type { Course, Event, Mark, Point } from './courses'
import { Carriage, GLIDER_ENTRY, GLIDER_GRIP, freeGlider, gliderAt, glideZone } from './glider'
import { crossingPhase, hitSpoke, openCycle, paddlePass, SKIP, skipQuality, skipWindow, WHEEL, wheelPlane, wheelTime, wheelWindow } from './wheels'
import { CLIFF, isTurn, ledgeLevel, ledgeSide, turnBeat, turnQuality, turnSweet } from './cliff'
import { ropeLaunch } from './rope'
import { Pump } from './swing'
import { ClimbBeat,PRESS_ZONE,PRESS_SWEET } from './climbBeat'
import { entryAt, handPath, PIPE, railHold, RailRide } from './rail'
import { GATE, Shutter, Turnstiles } from './station'
import { catchPath,RESET_AFTER,slip,type Belay } from './belay'
import { BRIDGE, SpinningBridge, bridgeProgress, bridgeQuality, bridgeSweet, bridgeWindow, seat } from './bridge'
import { MEGA, driveQuality, driveSweet, driveWindow, mergeLane, retreat, retreatPath, wallPath,
  type LaneChange, type WallMiss } from './mega'
import { crossingQuality, glideQuality, jumpQuality, jumpTime, lift, onApproach, onSlide, onTime, reachCost,
  SLIDE_CUE, slideQuality, slideRoom, swingQuality, wallQuality, wheelQuality, zones, type Zone } from './technique'
export { jumpQuality } from './technique'

export const STEP = 1/120
export const RETRY_PENALTY=1.75
export const COYOTE = .130
export const BUFFER = .140
export type RunMode = 'standard'|'elimination'|'practice'
export type Control = {
  run:number, steer:number, jump:boolean, slide:boolean, boost:boolean
}
export const neutral = ():Control => ({run:0,steer:0,jump:false,slide:false,boost:false})
export type Status = 'ready'|'ground'|'air'|'hold'|'climb'|'buzzer'|'fall'|'splash'|'out'|'done'
export type SignalName = 'step'|'jump'|'land'|'vault'|'slide'|'wall'|'kick'|'grapple'|'dash'|
  'grip'|'release'|'rung'|'splash'|'buzzer'|'crowd'|'pickup'|'rank'|'golden'|'checkpoint'|'fail'|'respawn'|'seal'|
  'rail'|'spring'|'sweepLeft'|'sweepRight'|'padHit'|'turn'|'palm'|'belay'|'glass'|'cord'|'push'|'sphere'
export type Signal = { type: SignalName, at: Point, amount: number, label?:string }
export type Hint = {
  key:'run'|'jump'|'slide'|'steer'|'hold'|'tap'|'none', label:string, explain:string,
  hot:boolean, progress:number, range?:Zone, perfect?:boolean, sweet?:Zone
}
export type Split = { time:number, falls:number, flow:number }
type Flight = {
  from:Point, to:Point, time:number, duration:number, height:number, quality:number,
  index:number, side:number, startSwing:number, free:boolean, entry:boolean, startVy:number, offset:number,
  carry?:{start:Point,end:Point,angle:number,gripWidth:number}
  releaseSpeed?:number
  miss?:string
}
export function approachWindow(e:Event) {
  return e.kind==='wall' ? WALL_LINE+CLIMB.start : isSpring(e) ? SPRING_LENGTH : 4.2
}
const basePose = ():RunnerPose => ({
  action:'idle',time:0,phase:0,speed:0,vy:0,side:0,steer:0,flow:0,slope:0,grounded:true,
})
const easeAngle = (a:number,b:number,r:number) => a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*r
export function swingWindow(m:Mark):[number,number] {
  return m.hold==='wing'?[.305,.56]:m.hold==='bar'?[.27,.593]:[.275,.596]
}

/** A 120 Hz kinematic athlete. Separating a point of support from a flight
 * makes hold timing and geometry independent of render rate and camera cuts.
 * No tween owns a gameplay transform. */
export class Run {
  readonly course:Course
  readonly mode:RunMode
  readonly startAt:number
  status:Status='ready'
  pose = basePose()
  frame=0
  clock=0
  elapsed=0
  at=0
  target=-1
  x=0
  y=0
  s=0
  vx=0
  vy=0
  speed=0
  yaw=0
  lean=0
  flow=0
  bestFlow=0
  combo=0
  bestCombo=0
  perfects=0
  falls=0
  energy=1
  stageTime=0
  bonus=0
  boostTime=0
  boostCooldown=0
  holdTime=0
  raised=0
  rung=0
  pull=0
  grip=1
  weight=0
  armed=false
  reason=''
  message=''
  messageTime=0
  lastGrade=0
  splits:Split[]=[]
  queue:Signal[]=[]
  readonly releases=new Map<Mark,{clock:number,time:number,rate?:number,side?:number}>()
  readonly carriage=new Carriage()
  readonly pump=new Pump()
  readonly climbBeat=new ClimbBeat()
  readonly bridge=new SpinningBridge()
  readonly rides=new Map<Mark,RailRide>()
  readonly shutters:Shutter[]=[]
  readonly fanLandings=new Map<Mark,number>()
  turnstiles=new Turnstiles()
  private underDoor=0
  private bridgeBank=0
  swingTime=0
  flight?:Flight
  // Dynamic support coordinates also drive the moving parts in the stadium.
  barLift=0
  reached=false
  resultTime=0
  fallFloor=0
  belay?:Belay
  precision=0
  nActions=0
  countdown=0
  private buffer=0
  private skipBuffer=0
  private planted=1
  private coyote=0
  private slipping=false
  private cooldown=0
  private stride=0
  private inAnimation=0
  private vaulting=0
  private lastPad=-1
  private lastGate=-1
  private slideStart=-100
  private slideTimer=0
  private assistTime=0
  private failedFrom:Status='ground'
  private launchSpeed=0
  private restTime=0
  private ropeKick=0
  private lastStroke=0
  private gripSpeed=1
  private lastSide=0
  private startedAt=0
  private wallStrike=0
  private merge?:LaneChange
  private wallMiss?:WallMiss
  mega=false
  driven=false
  private fallVel=0
  private lastRelease=0
  private stageFalls=0
  private sideBoost=0
  private previous:Point={x:0,s:0,y:0}
  constructor(stage=0,mode:RunMode='standard',startAt=0) {
    this.course=CIRCUITS[stage]
    this.mode=mode
    if(mode==='practice') this.at=Math.max(0,Math.min(startAt,this.course.events.length-1))
    this.startAt=this.at
    this.respawn(true)
  }
  get point():Point {return {x:this.x,y:this.y,s:this.s}}
  get e() {return this.course.events[this.at]}
  get mark():Mark|undefined {return this.e.targets[this.target]}
  get next() {return this.e.targets[this.target+1]}
  get ride(){return this.mark&&this.rides.get(this.mark)}
  get door(){return this.e.kind==='shutters'?this.shutters[this.target+1]:undefined}
  get onPad(){return !!this.mark && isPad(this.mark)}
  get distance() {return this.onPad ? this.mark!.s+this.mark!.span*.5-this.s : this.e.edge-this.s+(this.e.kind==='wall'?CLIMB.start:0)}
  get total() { return this.elapsed+this.bonus }
  get checkpoint() {return this.e.start + (this.at===0 ? .98 : 1.75)}
  get remaining() {return this.course.limit-this.total}
  get practice(){return this.mode==='practice'}
  get suspendedStart(){return !!this.course.vertical&&this.at>0}
  get altitude(){
    if(!this.course.vertical)return this.y
    // Measure settled progress on the active support. A launch arc or
    // a bouncing bar must not falsely show a new height record.
    if(this.status==='buzzer'||this.status==='done')return this.e.top
    const f=this.flight
    if(this.status==='air'&&f&&!f.entry)
      return this.e.kind==='rope'?mix(f.from.y,this.e.top,smooth(f.time/f.duration)):this.e.top
    const rise=this.e.kind==='ladder'?this.settledBar:this.raised
    return clamp(this.e.y+rise,this.e.y,this.e.top)
  }
  get hasEnded(){return this.status==='done'||this.status==='out'}
  get progress(){return clamp(this.s/this.course.length)}
  get fallState(){return this.status==='fall'||this.status==='splash'}
  get isFinish(){return this.status==='climb'||this.status==='buzzer'||this.status==='done'}
  get clearMega(){return this.reached&&this.mega}
  get megaOpen(){
    return this.course.id===0&&this.e.kind==='wall'&&(this.practice||
      this.falls===0&&(this.splits.at(-1)?.time??this.total)<=MEGA.cutoff)
  }
  get chooseLane(){
    return !this.mega&&this.megaOpen&&(this.status==='ground'||this.status==='ready')&&this.distance>=MEGA.laneEnd
  }
  get wallPrompt(){return this.status==='climb'&&this.mega&&!this.driven}
  get eventName(){return this.mega?'Mega Wall':this.e.name}
  get lane(){return this.mega?MEGA.x:0}
  get summitHeight(){return this.e.top+(this.mega?MEGA.extra:0)}
  get rungProgress(){return clamp(1-this.pull/.44)}
  private get settledBar(){return this.rung===0?0:LADDER_STEP*(this.rung-1+smooth((this.rungProgress-.17)/.62))}
  get ropeDrive(){return this.ropeKick/.34}
  get ropeReady(){return this.mark?.hold==='rope'&&this.raised>=this.mark.rise-.68}
  get fallOrigin(){return this.failedFrom}
  get timeInSection(){return this.total-this.startedAt}
  get canJump(){return this.status==='ground' && (!this.slipping || this.coyote>0) && this.cooldown<=0}
  get turning(){return isTurn(this.mark,this.next)}
  get swinging(){return this.status==='hold'&&!!this.mark&&isSwing(this.mark)}
  get canFly(){
    return this.status==='ground'&&this.e.kind==='bridge'&&!this.bridge.leaving&&
      this.distance<2.17&&-this.distance<=BRIDGE.longEnd&&this.energy>=BRIDGE.charge&&this.boostCooldown<=0
  }
  get canSkip(){
    return this.status==='hold'&&this.mark?.hold==='post'&&this.e.targets[this.target+2]?.hold==='post'&&
      this.energy>=SKIP.charge&&this.boostCooldown<=.065
  }
  get skipOpen(){
    if(this.canFly)return -this.distance>=BRIDGE.longStart
    if(!this.canSkip)return false
    const u=crossingPhase(this.mark!,this.next,this.clock)
    return u>=skipWindow[0]&&u<=skipWindow[1]
  }
  get timing():Hint {
    const e=this.e,m=this.mark,edge=this.distance
    const hint=(key:Hint['key'],label:string,explain='',hot=false,progress=-1,range?:Zone,perfect=false,sweet?:Zone) =>
      ({key,label,explain,hot,progress,range,perfect,sweet})
    if(this.status==='ready')return hint('run',this.suspendedStart?'Start':'Run',this.chooseLane?'Steer left for the Mega Wall':e.instruction)
    if(this.fallState||this.status==='out')return hint('none',this.reason,e.instruction)
    if(this.status==='buzzer'||this.status==='done')return hint('none','')
    if(this.wallPrompt){
      const t=this.stageTime
      return hint('jump','Kick up','Jump again to reach the high rail',t>=MEGA.open&&t<=MEGA.close,
        clamp(t/MEGA.lift),driveWindow,onTime(driveQuality(t)),driveSweet)
    }
    if(this.status==='climb')return hint('none','')
    if(this.chooseLane)return hint('run','Mega Wall','Left for 5.64 m or straight for 4.25 m')
    if(this.status==='air') {
      if(this.flight?.free)return hint('none','')
      const next=e.targets[this.flight!.index]
      return hint('none',isSwing(next)||next.hold==='glider'||next.hold==='pipe'?'Catch':'', '')
    }
    if(this.status==='hold'&&m) {
      if(this.ride)return this.ride.sample.cue
      if(m.hold==='mantle')return this.armed?hint('none',''):hint('jump','Pull up','Press to climb over the lip',this.holdTime>.09)
      if(m.hold==='post'){
        const phase=crossingPhase(m,this.next,this.clock)
        const hot=openCycle(m,this.next,this.clock,this.holdTime)
        return hint('jump',hot?this.next.hold==='post'?'Cross':'Dismount':'Wait',
          hot?'Jump between the arms':'Jump when the rim turns gold',hot,phase,wheelWindow,hot&&onTime(wheelQuality(phase)),zones.wheel)
      }
      if(m.hold==='glider'){
        const p=this.carriage.progress,range=glideZone(m),go=p>=range[0]
        const dismount=this.next.hold==='deck'
        return hint('jump',go?dismount?'Dismount':'Transfer':'Ride the rail',
          go?dismount?'Jump to the deck':'Catch the second bar':'Hold slide to tuck for speed',
          go,p,range,onTime(glideQuality(p)),zones.glider)
      }
      if(isSwing(m)) {
        const { progress:p }=swingAt(m,this.swingTime)
        const range=swingWindow(m)
        const carry=m.hold==='bar'&&this.next.hold==='bar'
        return hint('jump',carry?'Pop the bar':'Release',carry?'Lift the bar into the next cradle':'Jump on the forward swing',p>=range[0]&&p<=range[1],p,range,onTime(swingQuality(p)),zones.swing)
      }
      if(m.hold==='ladder') {
        const done=this.rung===m.rise
        const carry=done&&this.next.hold==='ladder',rope=done&&this.next.hold==='rope'
        return hint('jump',done?carry?'Transfer':rope?'To the rope':'Dismount':'Pull up',carry?'Jump the bar across the gap':rope?'Reach for the rope':done?'Leap to the deck':'Tap as each rung lights up',this.pull<.077,this.rungProgress,[.82,1],this.pull<=0&&this.restTime<.21)
      }
      if(m.hold==='chimney') {
        const beat=this.climbBeat
        if(beat.peak)return hint('jump','To the bar','Jump out to the ladder',true,1)
        if(beat.speed<.18||beat.last)return hint('hold','Climb','Keep moving up the walls',false,beat.height/m.rise)
        // The next hand plant follows in a fraction of a second. Keep
        // the meter in place while it finishes this extension.
        return hint('jump','Drive up','Tap on gold to climb faster',beat.open,beat.phase,PRESS_ZONE,beat.active&&onTime(beat.quality),PRESS_SWEET)
      }
      if(m.hold==='rope') {
        return this.ropeReady ? hint('jump','To the buzzer','Jump to the platform',true,1) :
          hint('hold','Climb','Tap jump for a stronger pull',false,this.raised/m.rise)
      }
      const d=(this.s-m.s)/m.span
      const ready=d>(m.hold==='side'?.41:.72)
      if(m.hold==='side') return hint('jump','Wall kick','Kick from the bright panel',ready,d,[.41,1],onTime(wallQuality(d)),zones.side)
      const leg=m.hold==='ledge'?'Traverse':'Spider walk'
      if(ready&&this.turning){
        const {phase,hot,range}=turnBeat(m,this.next,this.clock,this.restTime)
        return hint('jump',hot?'Turn jump':'Wait',hot?'Catch the rail behind you':'Wait for the rail to drop',
          hot,phase,range,hot&&onTime(turnQuality(phase)),turnSweet)
      }
      if(ready) return hint('jump',this.next.hold==='deck'?'Dismount':'Transfer','Jump across the gap',true,clamp(d),[.72,1],onTime(crossingQuality(d)),zones.transfer)
      return hint('hold',leg,'Move to the end of the grip',false,d,[.72,1],false,zones.transfer)
    }
    if(e.kind==='shutters'){
      if(this.door)return this.door.guide(this.clock)
      return hint('run',this.next.hold==='gate'?'Approach':'Sprint',this.next.hold==='gate'?'Run to the shutter':'Reach the buzzer')
    }
    if(e.kind==='turnstiles')return this.turnstiles.guide(this.s-e.edge,this.x,this.clock,this.speed,this.slideTimer>.14)
    if(e.kind==='rush') {
      const d=this.s-e.edge
      const gate=RUSH_GATES.find(g=>g+.95>d)
      if(gate!==undefined && gate-d<8) {
        const p=onSlide(gate-d)
        const low=this.slideTimer>.14
        const end=low?1:onSlide(slideRoom(this.speed))
        return hint('slide',low?'Stay low':'Slide','Hold under the light bar',gate-d<SLIDE_CUE,p,
          [onSlide(SLIDE_CUE),end],onTime(slideQuality(p)),[zones.slide[0],Math.min(zones.slide[1],end)])
      }
      return hint('run','Vault','Run over the pads')
    }
    if(e.kind==='log') {
      if(edge>2.6)return hint('run','Approach',e.instruction)
      const shift=Math.abs(this.x)>.302
      return hint('steer',!shift?'Balance':this.x>0?'Lean left':'Lean right',
        shift?'Ease back to the middle':'Stay on the white line',shift,clamp(.5+this.x/(2*logEdge)),[.31,.69])
    }
    if(e.kind==='hill')return hint('run','Sprint','Keep your footing on the rollers')
    if(e.kind==='bridge'){
      const d=-edge,ready=d>=BRIDGE.open&&d<=BRIDGE.close
      if(this.bridge.leaving)return hint('none','')
      if(edge>2.17)return hint('run','Sprint',e.instruction)
      return hint('jump','Jump off','Keep running and jump on gold',ready,bridgeProgress(d),
        bridgeWindow,onTime(bridgeQuality(d)),bridgeSweet)
    }
    if(this.armed) return hint('none','')
    const wide=this.onPad?this.mark!.span*.64:approachWindow(e)
    const active=edge<=wide
    const verb=e.kind==='wall'?'Launch':isSpring(e)?'Spring':e.kind==='alley'?'Wall run':
      this.next?.hold==='deck'?'Dismount':isPad(this.next)||this.next.hold==='post'||this.next.hold==='tank'?'Jump':'Jump to grab'
    if(!active&&edge>wide+3) return hint('run','Run',e.instruction)
    return hint('jump',verb,this.onPad?'Jump from each pad':this.mega?'Jump here and again on the wall':e.kind==='wall'?'Carry speed into the wall':'Jump from the lit stripe',
      active,onApproach(edge,wide),[onApproach(wide,wide),1],onTime(jumpQuality(edge,wide)),zones.takeoff(wide))
  }
  private signal(type:SignalName, amount=1,label?:string) {
    this.queue.push({type,amount,label,at:this.point})
  }
  private text(label:string,seconds=.65) {
    this.message=label;this.messageTime=seconds
  }
  private change(status:Status){
    this.status=status;this.stageTime=0
  }
  private action(action:RunnerAction,phase=0,reset=false){
    const pose=this.pose
    if(pose.action!==action||reset){pose.action=action;pose.time=0}
    pose.phase=clamp(phase)
  }
  private place(p:Point){this.x=p.x;this.y=p.y;this.s=p.s}
  private reward(q:number,amount=.05,notify=true,judged=true) {
    if(judged){
      this.precision+=q
      this.nActions++
      if(onTime(q))this.perfects++
    }
    this.combo++
    this.bestCombo=Math.max(this.combo,this.bestCombo)
    const before=grade(this.flow)
    const momentum=.19+q*.92+Math.min(.42,this.combo*.045)*smooth(q)
    this.flow=clamp(this.flow+amount*momentum)
    this.bestFlow=Math.max(this.flow,this.bestFlow)
    const current=grade(this.flow)
    if(current>before) this.signal(current===5?'golden':'rank',current/5)
    this.lastGrade=current
    if(notify&&onTime(q)) this.text('Perfect',.46)
    this.energy=clamp(this.energy+.033+.109*q)
  }
  private respawn(first=false) {
    this.releases.clear()
    this.swingTime=0;this.pump.reset()
    this.climbBeat.reset()
    this.bridge.reset();this.bridgeBank=0
    this.rides.clear();this.shutters.length=0;this.underDoor=0;this.fanLandings.clear();this.turnstiles=new Turnstiles()
    this.merge=this.wallMiss=undefined
    this.belay=undefined
    this.mega=this.driven=false
    this.target=-1
    this.place({x:0,y:this.e.y,s:this.checkpoint})
    this.speed=this.vy=this.vx=this.yaw=this.lean=this.fallVel=0
    this.flight=undefined
    this.pose=basePose()
    this.holdTime=this.raised=this.barLift=this.pull=this.rung=this.weight=0
    this.skipBuffer=this.buffer=this.coyote=this.cooldown=this.slideTimer=this.inAnimation=this.vaulting=this.wallStrike=0
    this.planted=1
    this.stride=this.assistTime=this.boostTime=this.boostCooldown=this.lastRelease=this.ropeKick=0
    this.lastPad=this.lastGate=-1;this.slideStart=-100
    this.armed=this.slipping=this.reached=false
    this.grip=this.energy=1
    this.change(first?'ready':'ground')
    if(this.suspendedStart){
      this.newHold(0,1,true)
      if(first)this.change('ready')
    }
    if(!first){this.signal('respawn');this.text(this.reason,1.35)}
  }
  /** Edge-triggered retry. Falls still cost time and a clean run is never forged. */
  retry() {
    if(this.hasEnded||this.isFinish||this.status==='ready'||this.fallState)return
    this.fail('Restarted obstacle',true)
  }
  private fail(reason:string,skipFall=false){
    if(this.fallState || this.hasEnded || this.reached) return
    if(this.status==='hold')this.detach()
    this.failedFrom=this.status
    this.reason=reason
    this.stageFalls++
    this.falls++
    this.flow=0;this.combo=0
    this.messageTime=0
    this.slipping=false;this.buffer=0
    this.fallFloor=waterline(this.course,this.e)
    if(!skipFall&&this.course.vertical&&this.y>.72){
      this.belay=slip(this.point,this.vy,this.e.kind==='rope')
      this.pose.belay=-this.belay.engage
    }
    this.fallVel=Math.max(-7,Math.min(1,this.vy))
    this.speed=Math.min(5,this.speed)
    this.pose.missed=true
    this.pose.takeoffSwing=undefined
    this.pose.arrival=undefined
    this.pose.exit=undefined
    this.pose.ropeExit=undefined
    this.pose.shaftExit=undefined
    // A real release still has to open the fingers and peel the feet
    // away from the support when the climber is out of grip.
    if(this.belay&&this.failedFrom==='hold'){
      const {grips,phase,time}=this.pose
      if(this.mark?.hold==='chimney')this.pose.wallSlip=phase
      if(this.mark?.hold==='rope')this.pose.ropeExit={phase,side:1}
      if(this.mark?.hold==='ladder'&&grips?.left&&grips.right){
        const {left,right}=grips
        this.pose.exit={x:(left.x+right.x)*.5,y:left.y,z:left.z,angle:0,
          width:(right.x-left.x)*.5,phase,tuck:0,loaded:time,bar:true}
      }
    }
    this.pose.coil=undefined
    this.pose.tuck=undefined
    this.pose.barrel=this.pose.flightOfSteps=this.pose.railLean=this.pose.brace=undefined
    this.pose.grips=undefined
    this.pose.grounded=false
    this.signal('fail')
    this.action('fall',0,true)
    this.change(skipFall?'splash':'fall')
  }
  private checkpointReached(q:number) {
    this.reward(q,.071,false,this.e.kind!=='rush'&&this.e.kind!=='hill'&&this.e.kind!=='jumpHang')
    this.splits.push({time:this.total,falls:this.stageFalls,flow:this.flow})
    this.stageFalls=0;this.startedAt=this.total
    this.signal('checkpoint',q,this.e.name)
    this.text('Clear',.54)
    if(this.at+1>=this.course.events.length) return
    this.at++;this.target=-1;this.lastPad=this.lastGate=-1;this.holdTime=0
    this.slipping=false;this.weight=this.coyote=this.wallStrike=0
    this.armed=false
  }
  private land(target:number,q:number) {
    this.stride=.855
    const m=this.e.targets[target]
    this.target=target
    if(m.hold==='fan')this.fanLandings.set(m,this.clock)
    const cost=reachCost(q)
    this.slipping=false;this.coyote=0;this.weight=0;this.cooldown=.07+cost*.055
    this.yaw*=.58;this.vx*=.35
    this.signal('land',Math.min(1.3,Math.max(.5,-this.vy/7)))
    this.vy=0
    this.pose.grips=undefined;this.pose.swing=0;this.pose.grounded=true
    this.action('land',0,true);this.inAnimation=.165;this.change('ground')
    if(m.hold==='deck') {
      this.speed=6.67+4.25*q
      if(this.e.kind==='rope') {
        this.startBuzzer()
      } else this.checkpointReached(q)
    } else {
      this.speed=1.65+1.51*q
      this.reward(q)
    }
  }
  private newHold(index:number,q:number,staged=false){
    const transfer=this.course.vertical&&index>0
    // A tower split is taken on the new grip. Continue in place with
    // the same hands and no standing or running frame between levels.
    if(transfer){this.checkpointReached(q);index=0}
    this.target=index;this.change('hold')
    this.pose.takeoffSwing=undefined;this.pose.tuck=undefined
    this.pose.shaftExit=undefined
    this.swingTime=0;this.pump.reset()
    // A centred catch can flow straight into the first hand change.
    // Longer reaches leave the athlete with a slower traverse rhythm.
    this.gripSpeed=.86+.174*smooth(q)
    this.holdTime=0;this.grip=1;this.raised=0;this.pull=0;this.rung=0;this.lastStroke=0;this.restTime=0
    this.barLift=this.lean=this.ropeKick=this.sideBoost=this.lastSide=0
    const m=this.mark!
    this.pose.grounded=false;this.pose.side=0;this.speed=0;this.vx=this.vy=0
    this.cooldown=.095
    this.yaw=m.hold==='ledge'?-ledgeSide(m)*Math.PI/2:0
    this.pose.time=0
    if(m.hold==='glider')this.carriage.start(q)
    if(railHold(m))this.rides.set(m,new RailRide(m,this.clock,q))
    if(m.hold==='post'){
      this.pose.grounded=true
      this.planted=index===0?-1:-this.planted
      this.pose.side=this.planted
      this.skipBuffer=0
      this.signal('land',.52+.19*q)
    }else if(!staged)this.signal(m.hold==='tank'?'land':m.hold==='side'?'wall':isSwing(m)||m.hold==='glider'||m.hold==='pipe'?'grapple':
      m.hold==='chimney'||m.hold==='spider'?'glass':m.hold==='ledge'?'palm':m.hold==='rope'?'cord':'grip',q)
    if(!staged&&!transfer)this.reward(q,m.hold==='side'?.081:.061,false)
    this.updateHold(0,neutral())
  }
  private detach(){
    this.ride?.release(this.clock)
    if(this.mark&&isSwing(this.mark))this.releases.set(this.mark,{clock:this.clock,time:this.swingTime,rate:this.pump.rate})
    if(this.mark?.hold==='glider'){
      const {progress,rate}=this.carriage
      this.releases.set(this.mark,{clock:this.clock,time:progress,rate})
    }
  }
  private release(q:number){
    this.signal(this.mark?.hold==='side'?'kick':this.mark?.hold==='post'||this.mark?.hold==='tank'?'jump':this.turning?'turn':'release',q)
    this.detach()
    this.lastRelease=this.clock
    this.launch(q)
  }
  private destination(m:Mark,time:number) {
    if(railHold(m))return entryAt(m)
    if(isSwing(m))return swingAt(m,0)
    if(m.hold==='ledge')return {...m,y:ledgeLevel(m,time)}
    if(m.hold==='glider')return gliderAt(m,0)
    if(isPad(m))return padAt(m,time)
    if(m.hold==='rope')return {...m,s:m.s-.205}
    if(m.hold==='ladder')return {...m,s:m.s-.07}
    return m
  }
  /** Intercept the next moving contact with a gravity arc. A bad take-off
   * stays short. The player retains lateral control until the catch. */
  private launch(q:number, free=false,skip=false){
    const from=this.point
    const index=this.target+(skip?2:1)
    const next=this.e.targets[index],m=this.mark
    const side=m?.hold==='side'?m.seed:0
    let dist=free?Math.max(.35,this.speed*.586):Math.max(1,this.destination(next,this.clock).s-from.s)
    const gap=isPad(next)||this.onPad
    const entry=this.status==='ground'
    const spring=isSpring(this.e)&&entry
    const turn=isTurn(m,next)
    const handsAcross=(m?.hold==='stair'||m?.hold==='board')&&m.hold===next.hold
    const time=free?.56:handsAcross?.488+.109*reachCost(q):turn?CLIFF.flight:skip?SKIP.duration:m?.hold==='post'?wheelTime(next):
      jumpTime(dist,q,gap,spring,this.boostTime>0,m)+(m?.hold==='glider'?.079:m?.hold==='rope'?.154:0)
    const dest=free?{x:this.x,s:from.s+dist,y:this.y}:this.destination(next,this.clock+time)
    const offset=clamp(this.x-(m?m.x:0),-2.1,2.1)*(entry?.38:.13)
    const to={x:dest.x,y:dest.y,s:dest.s}
    const height=handsAcross?.204:m?.hold==='glider'?Math.min(.912,lift(time-.079,to.y-from.y,false,false)):
      lift(time-(m?.hold==='rope'?.091:0),to.y-from.y,spring,gap)
    const startSwing=this.pose.swing||0
    this.flight={from,to,index,quality:q,time:0,duration:time,height,side,free,startSwing,offset,entry,startVy:0}
    if(m&&(m.hold==='board'||m.hold==='stair')){
      this.flight.releaseSpeed=.23
      this.pose.peelFrom={phase:this.pose.phase,side:m.seed,lean:this.lean,pitch:this.pose.railPitch||0,direction:m.hold==='stair'?m.seed:0,
        grips:this.pose.grips!,age:this.pose.time}
    }
    if(turn&&to.y-from.y>CLIFF.maxReach+.022){
      this.flight.miss='Jump when the rail drops'
      to.y=from.y+.182
      to.x-=ledgeSide(next)*.38
    }
    if(!entry&&m&&m.hold===next.hold&&(m.hold==='bar'||m.hold==='ladder')){
      // Unlike a lache, both hands remain closed over a *single* free bar.
      // Store its real release point, including any residual ladder bounce.
      const {left,right}=this.pose.grips??{}
      if(!left||!right)throw new Error('A travelling bar needs two grip points')
      const launch={x:(left.x+right.x)/2,y:left.y,s:-left.z}
      const end={x:next.x,y:next.y+(next.hold==='ladder'?1.76:1.77),s:next.s}
      const angle=next.hold==='ladder'?0:swingAt(next,0).angle
      const duration=clamp(.24+(end.s-launch.s)/13,.42,.55)+.154*reachCost(q)
      const f=this.flight
      f.carry={start:launch,end,angle,gripWidth:(right.x-left.x)/2}
      this.pose.takeoffSwing={phase:this.pose.phase,tuck:this.pose.tuck||0,time:this.pose.time}
      this.pose.tuck=undefined
      f.duration=duration;f.height=.135+1.24*duration*duration;f.offset=0
      this.yaw=0;this.speed=dist/duration;this.buffer=0;this.cooldown=.18
      this.pose.grounded=false;this.pose.reach=undefined
      this.change('air');this.action('salmon',0,true)
      return
    }
    this.flight.startVy=(to.y-from.y+4*height)/time
    if(m?.hold==='glider'){
      const {x,gripS,gripY}=gliderAt(m,this.carriage.progress)
      this.pose.exit={x,y:gripY,z:-gripS,angle:startSwing,width:GLIDER_GRIP,
        phase:this.pose.phase,tuck:this.pose.tuck||0,loaded:this.pose.time}
    }else if(m&&(isSwing(m)||m.hold==='ladder'||m.hold==='pipe')&&this.pose.grips?.left&&this.pose.grips.right){
      const {left,right}=this.pose.grips
      this.pose.exit={x:(left.x+right.x)*.5,y:left.y,z:left.z,
        angle:startSwing,width:(right.x-left.x)*.5,phase:this.pose.phase,tuck:this.pose.tuck||0,loaded:this.pose.time,bar:true}
      const drift=freeSwing(m,this.clock+STEP,this.releases.get(m))
      const along=m.hold==='pipe'?0:(drift.gripS+left.z)/STEP
      this.flight.releaseSpeed=along+clamp(this.speed-along,.41,1.49)
    }
    this.pose.grounded=false;this.pose.grips=undefined
    this.pose.barrel=this.pose.flightOfSteps=this.pose.railLean=this.pose.railPitch=undefined
    this.pose.side=m?.hold==='ledge'?ledgeSide(m):side;this.pose.tuck=undefined
    this.pose.coil=undefined
    this.pose.reach=free?undefined:next.hold==='side'?'wall':next.hold==='ledge'?'ledge':
      next.hold==='rope'?'rope':next.hold==='spider'?'spider':next.hold==='chimney'?'chimney':next.hold==='mantle'?'mantle':next.hold==='post'?'post':
      next.hold==='stair'||next.hold==='board'||next.hold==='tank'?next.hold:
      isSwing(next)||next.hold==='ladder'||next.hold==='glider'||next.hold==='pipe'?'bar':undefined
    this.pose.catchAngle=this.pose.reach==='bar'?
      isSwing(next)?swingAt(next,0).angle:next.hold==='glider'?GLIDER_ENTRY:next.hold==='pipe'?PIPE.entry:0:undefined
    this.pose.catchWidth=next.hold==='pipe'?PIPE.half:undefined
    this.pose.arrival=this.pose.reach==='bar'||this.pose.reach==='rope'||next.hold==='stair'||next.hold==='board'?{x:to.x,y:to.y,z:-to.s}:undefined
    this.pose.catchSide=this.pose.reach==='wall'?next.seed:this.pose.reach==='ledge'?ledgeSide(next):
      this.pose.reach==='post'?m?.hold==='post'?-this.planted:-1:
      this.pose.reach==='stair'||this.pose.reach==='board'?next.seed:undefined
    this.boostTime=skip?SKIP.duration:Math.min(.08,this.boostTime)
    this.pose.slope=0
    this.pose.shaftExit=m?.hold==='chimney'||undefined
    this.slipping=false;this.buffer=0;this.lastSide=0;this.inAnimation=this.slideTimer=this.coyote=0
    this.change('air')
    this.speed=dist/time;this.vy=this.flight.startVy
    this.action(side?'kick':skip?'dash':'jump',0,true)
    if(entry)this.signal('jump',.65+q*.35)
    if(spring)this.signal('spring',.73+q*.23)
    this.cooldown=.12
  }
  private updateAir(dt:number,c:Control) {
    const f=this.flight!
    f.time+=dt
    if(f.time>.273)this.pose.peelFrom=undefined
    else if(this.pose.peelFrom&&this.mark?.hold==='board'&&this.ride){
      const a=this.ride.board(this.clock)
      const {grips}=handPath(this.mark,a,this.ride.stroke)
      this.pose.peelFrom={...this.pose.peelFrom,grips,lean:a.roll,pitch:a.pitch}
    }
    if(this.pose.exit&&this.mark?.hold==='pipe'&&this.ride)
      this.pose.exit={...this.pose.exit,z:-this.mark.s-this.ride.pipe(this.clock)}
    const u=clamp(f.time/f.duration)
    if(this.pose.ropeExit&&f.time>.283)this.pose.ropeExit=undefined
    if(this.pose.exit){
      if(f.time>.2)this.pose.exit=undefined
      else {
        const m=this.mark!
        if(m.hold==='glider'){
          const g=freeGlider(m,this.clock,this.releases.get(m))
          this.pose.exit={...this.pose.exit,y:g.gripY,z:-g.gripS}
        }else if(isSwing(m)){
          const g=freeSwing(m,this.clock,this.releases.get(m))
          this.pose.exit={...this.pose.exit,x:g.gripX,y:g.gripY,z:-g.gripS}
        }
      }
    }
    if(f.carry){
      const {start,end,angle,gripWidth}=f.carry
      const bow=4*u*(1-u)
      // Let the shoulders drive the bar overhead. The body keeps travelling
      // while the feet sweep from the upswing into the receiving backswing.
      const theta=mix(f.startSwing,angle,smooth(u))
      const xs=mix(start.x,end.x,smooth(u)),ys=mix(start.y,end.y,u)+f.height*bow
      const s=mix(start.s,end.s,u)
      f.offset=clamp(f.offset+c.steer*dt*.93,-.35,.35)
      const shifted=xs+f.offset*(1-smooth((u-.56)/.44)*(1-smooth((Math.abs(f.offset)-.17)/.117)))
      const residual=1-smooth(u/.48)
      this.x=shifted
      this.s=s+1.76*Math.sin(theta)-.07+(f.from.s-start.s-1.76*Math.sin(f.startSwing)+.07)*residual
      // The unweighted bar clears its sockets before the hips rise. In
      // particular, leave headroom on a fast release near peak extension.
      const shoulderDrive=.19*bow*smooth((u-.008)/.315)
      this.y=ys-1.76*Math.cos(theta)+shoulderDrive+(f.from.y-start.y+1.76*Math.cos(f.startSwing))*residual
      this.vy=(this.y-this.previous.y)/dt
      this.pose.swing=theta
      this.pose.grips={left:{x:shifted-gripWidth,y:ys,z:-s},right:{x:shifted+gripWidth,y:ys,z:-s}}
      this.action('salmon',u)
      if(u>=1){
        this.flight=undefined
        if(Math.abs(f.offset)>.238)return this.fail('Keep the bar centered')
        this.signal('rung',1)
        this.newHold(f.index,f.quality)
      }
      return
    }
    this.pose.swing=f.startSwing*(1-smooth(u/.48))
    const dx=f.to.x-f.from.x
    // Let a deliberate steer *towards* a staggered grip shape the arc.
    // The automatic alignment already supplies part of that displacement.
    const aligned=!f.free&&Math.abs(dx)>.48&&c.steer*dx>0
    const dest=this.e.targets[f.index]
    const turn=isTurn(this.mark,dest)
    f.offset=clamp(f.offset+c.steer*dt*(turn?.71:this.mark?.hold==='post'?1.68:aligned?1.16:4.65),-2.8,2.8)
    // Inside the apparatus the line constrains lateral travel. Thumb
    // drift after takeoff cannot fling a body through the acrylic or rack.
    if(this.course.vertical&&!f.free){
      const clearance=dest.hold==='deck'?1.63:dest.hold==='rope'?.135:.043
      f.offset=clamp(f.offset,-clearance,clearance)
    }
    const guided=!f.free&&!isPad(dest)&&dest.hold!=='deck'
    const maxOffset=isPad(dest)?1.35:dest.hold==='deck'?2.51:dest.hold==='spider'||dest.hold==='chimney'?.8:1.04
    const lock=guided?smooth((u-.39)/.56)*(1-smooth((Math.abs(f.offset)-maxOffset)/.34)):0
    const drop=this.mark?.hold==='ledge'&&dest.hold==='deck'
    const horizontal=drop?1-(1-u)**2.12:mix(u,smooth(u),turn?.16:.52)
    this.x=mix(f.from.x,f.to.x,horizontal)+f.offset*(drop?smooth((u-.22)/.78):smooth(u))*(1-lock)
    const from=this.mark
    if(!f.free&&dest.hold==='step')this.y=.246*f.offset*smooth(u)*dest.seed
    else this.y=0
    if(from?.hold==='rope'){
      const {advance,side}=ropeLaunch(f.time,f.duration,f.to.s-f.from.s)
      this.x+=side*(this.releases.get(from)?.side||1)
      this.s=f.from.s+advance
    }else if(f.releaseSpeed!==undefined){
      // The torso inherits the motion of the pendulum. Build speed with
      // the leg throw, so there is time for the fingers to clear the bar.
      const duration=.128
      const start=clamp(f.time/duration)
      const d=(f.time-duration*start*(1-.5*start))/(f.duration-duration*.5)
      this.s=f.from.s+f.time*f.releaseSpeed+d*(f.to.s-f.from.s-f.duration*f.releaseSpeed)
    }else this.s=mix(f.from.s,f.to.s,u)
    // The first part of a dismount unloads the hands horizontally.
    // Delay the leg throw until the shoulders have cleared the bar.
    const liftTime=from?.hold==='glider'?.158:from?.hold==='rope'?.182:f.releaseSpeed!==undefined?.224:0
    const span=f.duration-liftTime*.5
    const a=liftTime?clamp(f.time/liftTime):1
    const h=liftTime?clamp((f.time-liftTime*a*(1-.5*a))/span):u
    this.y+=mix(f.from.y,f.to.y,h)+4*f.height*h*(1-h)
    this.vy=a*(f.to.y-f.from.y+4*f.height*(1-2*h))/span
    const skip=f.index===this.target+2
    if(this.mark?.hold==='post'){
      const gates=this.e.targets
      for(let i=this.target;i<f.index;i++){
        if(hitSpoke(this.e,gates[i],gates[i+1],this,this.clock)){
          this.flight=undefined
          this.speed*=.23
          this.signal('padHit')
          return this.fail('Wait for a gap in the spokes')
        }
      }
    }
    const direction=-Math.atan2(dx,f.to.s-f.from.s)*.75
    const heading=-ledgeSide(dest)*Math.PI/2
    const facing=dest.hold==='ledge'&&!f.free ? this.mark?.hold==='ledge'?heading:
      mix(direction,heading,smooth((u-.31)/.46)) : direction*(guided?1-smooth((u-.39)/.42):1)
    this.yaw=turn?mix(-heading,heading,smooth((u-.068)/.792)):
      drop?mix(-this.pose.side*Math.PI/2,direction,smooth((u-.104)/.668)):
      easeAngle(this.yaw,facing,clamp(dt*13))
    this.action(f.side&&u<.65?'kick':u<.54?skip?'dash':'jump':'fall',f.side&&u<.65?u/.65:u<.54?u/.54:(u-.54)/.46)
    if(u<1) return
    this.flight=undefined
    this.pose.reach=undefined
    this.pose.arrival=undefined
    this.pose.catchAngle=this.pose.catchSide=this.pose.catchWidth=undefined
    if(f.miss)return this.fail(f.miss)
    if(f.free) {
      // A regular jump retains real momentum. No magnet across a missed gap.
      if(this.distance<-.12 || Math.abs(this.x)>2.7){
        return this.fail('Jump from the lit stripe')
      }
      this.pose.grounded=true
      if(isSpring(this.e))this.y=this.e.y+springY(this.distance,this.x)
      this.stride=.855
      this.action('land',0,true);this.inAnimation=.16;this.vy=0
      this.signal('land',.55);this.change('ground')
      return
    }
    if(Math.abs(f.offset)>maxOffset) return this.fail('Aim for the center')
    if(isPad(dest)||dest.hold==='deck'){
      this.land(f.index,f.quality)
    } else {
      this.newHold(f.index,f.quality)
    }
  }
  private updateHold(dt:number,c:Control) {
    const m=this.mark!
    this.holdTime+=dt
    this.pose.swing=0;this.pose.grips=undefined
    const jumping=this.buffer>0&&this.cooldown<=0
    const hands=(lx:number,ly:number,ls:number,rx:number,ry:number,rs:number) => {
      this.pose.grips={left:{x:lx,y:ly,z:-ls},right:{x:rx,y:ry,z:-rs}}
    }
    if(this.ride){
      const {body,command}=this.ride.advance(dt,c,jumping)
      const lastS=this.s,lastY=this.y
      this.place(body)
      this.grip=body.grip
      this.vy=dt>0?(this.y-lastY)/dt:0;this.speed=dt>0?(this.s-lastS)/dt:0
      this.pose.grounded=!!body.grounded
      this.pose.grips=body.hands;this.pose.swing=body.swing||0
      this.pose.barrel=body.offset;this.pose.flightOfSteps=body.weight
      this.pose.side=m.seed
      this.pose.railLean=body.lean
      this.pose.railPitch=body.pitch
      this.lean=body.lean||0
      this.action(body.action,body.phase)
      if(command.consumed)this.buffer=0
      if(command.note)this.text(command.note,.385)
      if(command.sound)this.signal(command.sound,command.strength)
      if(command.bonus!==undefined)this.reward(command.bonus,.025,false)
      if(command.fail)return this.fail(command.fail)
      if(command.release!==undefined)return this.release(command.release)
    }else if(m.hold==='mantle'){
      if(!this.armed&&jumping){
        this.armed=true;this.buffer=0;this.signal('vault')
      }
      this.raised=this.armed?this.raised+dt/MANTLE.duration:Math.min(.15,this.holdTime/MANTLE.duration)
      const p=mantlePath(this.raised)
      this.x=0;this.y=this.e.top+p.y;this.s=this.e.end+p.s
      this.action('mantle',this.raised)
      if(!this.armed)this.grip=1-this.holdTime/3.5
      if(this.raised>=1){
        this.pose.grounded=true
        this.stride=.855
        this.change('ground')
        this.action('land',.5,true)
        this.signal('land',.62)
        this.speed=3.1;this.inAnimation=.072;this.grip=1
        this.checkpointReached(.92)
      }
    } else if(m.hold==='post'){
      this.grip=1-this.holdTime/WHEEL.limit
      this.action('poise',this.holdTime/.43)
      const phase=crossingPhase(m,this.next,this.clock)
      if(c.boost&&this.canSkip){
        if(phase>=skipWindow[0]&&phase<=skipWindow[1]+STEP/Math.abs(m.rise))this.skipBuffer=BUFFER
        else this.text('Burst on cyan',.42)
      }
      if(this.skipBuffer>0&&this.canSkip){
        if(phase>=SKIP.plant&&phase<=skipWindow[1]+.014&&this.cooldown<=0&&this.boostCooldown<=0){
          const quality=skipQuality(phase)
          this.skipBuffer=0;this.boostCooldown=SKIP.rest;this.energy-=SKIP.charge
          this.signal('dash');this.signal('jump',quality);this.lastRelease=this.clock
          this.text(onTime(quality)?'Perfect skip':'Double jump',.42)
          return this.launch(quality,false,true)
        }
        this.skipBuffer-=dt
      }
      if(jumping){
        if(phase<wheelWindow[0]&&phase>wheelWindow[0]-BUFFER/Math.abs(m.rise))return
        const q=wheelQuality(phase)
        if(onTime(q))this.text('Perfect',.34)
        return this.release(q)
      }
      if(this.grip<=0)return this.fail('Jump before you lose balance')
    } else if(m.hold==='glider'){
      const trolley=this.carriage
      const g=trolley.advance(m,dt,c.slide)
      this.place(g);this.pose.swing=g.angle;this.pose.tuck=trolley.tuck
      this.speed=dt>0?Math.max(0,(this.s-this.previous.s)/dt):0
      this.vy=dt>0?(this.y-this.previous.y)/dt:0
      const p=trolley.progress,open=glideZone(m)[0]
      this.action('hang',.5*clamp(p))
      hands(m.x-GLIDER_GRIP,g.gripY,g.gripS,m.x+GLIDER_GRIP,g.gripY,g.gripS)
      const seam=Math.floor((g.gripS-m.s)/1.07)
      if(seam>this.lastStroke){
        this.lastStroke=seam
        this.signal('rail',clamp(trolley.rate*m.span/8,.45,1.14))
      }
      this.grip=clamp(1-p)
      if(jumping&&p>=open){
        const q=glideQuality(p)
        if(onTime(q))this.text('Perfect release')
        return this.release(q)
      }
      if(jumping&&p<open-trolley.rate*BUFFER&&this.holdTime>.205)
        return this.fail('Wait for the gold curve')
      if(p>=1)return this.fail('Jump before the rail ends')
    } else if(isSwing(m)) {
      this.pump.advance(m,dt,c.slide)
      this.swingTime=this.pump.time
      this.pose.tuck=this.pump.tuck*.85
      const t=swingAt(m,this.swingTime)
      this.place(t);this.pose.swing=t.angle
      this.speed=dt>0?Math.max(0,(this.s-this.previous.s)/STEP):0
      this.vy=dt>0?(this.y-this.previous.y)/STEP:0
      this.action(m.hold==='bar'||m.hold==='wing'?'hang':'grapple',t.progress)
      const w=m.hold==='ring'||m.hold==='lamp'?.265:.195
      hands(t.gripX-w,t.gripY,t.gripS,t.gripX+w,t.gripY,t.gripS)
      this.grip=1-this.holdTime/(2.43*t.period)
      if(jumping) {
        this.buffer=0
        const [a,b]=swingWindow(m)
        if(t.progress>=a && t.progress<=b) {
          const q=swingQuality(t.progress)
          if(onTime(q)&&this.pump.clean){
            this.energy=clamp(this.energy+.078);this.signal('pickup',.76)
            this.text('Power swing')
          }else if(onTime(q))this.text('Perfect release')
          return this.release(q)
        }
        // Keep a very early buffered press until the approach window opens.
        if(t.progress<a && t.progress>a-BUFFER*this.pump.rate/t.period){
          this.buffer=(a-t.progress)*t.period/this.pump.rate+STEP
        } else if(this.holdTime>.23) {
          this.speed=Math.max(2.5,this.speed)
          return this.fail(t.progress<a?'Release later':'Release earlier')
        }
      }
    } else if(m.hold==='chimney') {
      const beat=this.climbBeat
      this.grip=1-this.holdTime/17.2
      if(jumping&&beat.peak)return this.release(.94)
      if(jumping&&beat.open){
        const q=beat.drive()
        this.buffer=0;this.cooldown=.149
        this.signal('push',.78+q*.26)
        this.reward(q,.018,false)
        if(onTime(q))this.text('Perfect drive',.25)
      }
      beat.tick(dt,c.run)
      this.raised=beat.height;this.y=m.y+beat.height
      this.vy=beat.speed;this.x=m.x;this.s=m.s
      this.action('chimney',beat.phase)
      const stroke=Math.floor(beat.step*2)
      if(stroke>this.lastStroke){
        this.lastStroke=stroke
        if(stroke%2===0)this.signal('glass',.69)
        if(beat.peak)this.signal('pickup')
      }
    } else if(m.hold==='ladder') {
      this.restTime=this.pull<=0?this.restTime+dt:0
      // Let the last cradle settle before leaving it. The same 140 ms
      // buffer still accepts a tap in the last part of the pull.
      if(jumping && this.pull<(this.rung>=m.rise?1e-5:.078)) {
        this.buffer=0
        if(this.rung>=m.rise) {
          const height=m.y+1.76+this.barLift,rail=m.s-.069*Math.sin(Math.PI*this.rungProgress)
          hands(this.x-.205,height,rail,this.x+.205,height,rail)
          return this.release(.94)
        }
        this.pull=.44;this.rung++;this.signal('rung',Math.min(1.09,.68+this.rung*.055))
        this.reward(this.restTime<.23?.93:.67,.023,false)
        this.cooldown=.15
      }
      this.pull=Math.max(0,this.pull-dt)
      const u=this.rungProgress
      this.grip=1-this.holdTime/(3.8+m.rise*.94)
      this.barLift=this.rung===0?0:this.settledBar+.055*Math.sin(clamp((u-.17)/.79)*Math.PI)
      this.y=m.y+this.barLift+.21*Math.sin(Math.PI*u)
      this.s=m.s-.07-.076*Math.sin(u*Math.PI)
      this.x=m.x
      const gy=m.y+1.76+this.barLift
      const barS=m.s-.069*Math.sin(Math.PI*u)
      hands(this.x-.205,gy,barS,this.x+.205,gy,barS)
      this.action(this.pull>0?'salmon':'hang',u)
    } else if(m.hold==='rope') {
      this.grip=1-this.holdTime/(m.rise*1.52+1)
      if(jumping) {
        this.buffer=0
        if(this.ropeReady){
          const side=Math.abs(c.steer)>.34?Math.sign(c.steer):this.pose.phase<.5?1:-1
          this.releases.set(m,{clock:this.clock,time:this.raised,side})
          this.pose.ropeExit={phase:this.pose.phase,side}
          return this.release(.99)
        }
        this.ropeKick=.34;this.cooldown=.34;this.signal('cord',.94)
      }
      this.ropeKick=Math.max(0,this.ropeKick-dt)
      // Apply the leg drive through the middle of the stroke instead of
      // doubling hand speed on the frame the jump button goes down.
      const drive=this.ropeDrive
      const speed=(c.run>.05?1.14:0)+2.696*drive*(1-drive)
      this.raised=Math.min(m.rise,this.raised+dt*speed)
      this.y=m.y+this.raised;this.s=m.s-.205;this.x=m.x
      this.vy=dt>0?(this.y-this.previous.y)/dt:0
      const h=ropeGrips(this.raised)
      hands(m.x,this.y+h.left,m.s,m.x,this.y+h.right,m.s)
      this.action('rope',(this.raised/ROPE_STRIDE)%1)
      const k=Math.floor(2*this.raised/ROPE_STRIDE)
      if(this.lastStroke<k){
        this.lastStroke=k
        if(k%2===0)this.signal('cord',.72)
        if(k%6===0)this.reward(.82,.029,false,false)
      }
    } else if(m.hold==='ledge'||m.hold==='spider') {
      const side=m.hold==='ledge',speed=(side?1.26:2.01)*this.gripSpeed
      this.grip=1-this.holdTime/(m.span/speed+2.42)
      const d=Math.min(m.span,Math.max(0,this.s-m.s+dt*speed*clamp(c.run)))
      this.s=m.s+d;this.x=m.x;this.y=side?ledgeLevel(m,this.clock):m.y
      if(side)this.vy=dt>0?(this.y-this.previous.y)/dt:0
      this.speed=d>=m.span?0:c.run*speed
      this.yaw=side?-ledgeSide(m)*Math.PI/2:0
      if(side){
        const orient=this.pose.side=ledgeSide(m)
        const {left,right}=ledgeGrips(d,orient),edge=m.x+orient*.205
        hands(edge,this.y+1.72,this.s+left,edge,this.y+1.72,this.s+right)
        const anticipate=smooth((d/m.span-.587)/.245)
        const intensity=this.turning?.692+.29*Math.sin(this.holdTime*5.3):.512
        this.pose.coil=anticipate*intensity
        if(d>m.span*.72)this.restTime+=dt
        this.action('ledge',(d/LEDGE_STRIDE)%1)
      } else {
        this.action('spider',(d/SPIDER_STRIDE)%1)
      }
      const k=Math.floor(2*d/(side?LEDGE_STRIDE:SPIDER_STRIDE))
      if(this.lastStroke<k) {
        this.lastStroke=k
        if(k%2===0)this.signal(side?'grip':'step',.55)
      }
      if(jumping) {
        if(d>m.span*.72) {
          if(this.turning){
            const {phase,range}=turnBeat(m,this.next,this.clock,this.restTime)
            if(phase<range[0]&&phase>range[0]-BUFFER/CLIFF.period)return
            const q=turnQuality(phase)
            if(onTime(q))this.text('Perfect turn',.43)
            return this.release(q)
          }
          this.text('Transfer',.36)
          return this.release(crossingQuality(d/m.span))
        } else if(d<m.span*.72-speed*BUFFER) {
          this.buffer=0;this.text('Reach the stripe',.53)
        }
      }
    } else if(m.hold==='side') {
      this.pose.side=m.seed;this.speed=8.55+this.flow*.95
      this.sideBoost+=this.speed*dt
      this.s=m.s+this.sideBoost;this.y=sideAt(m,this.sideBoost);this.x=m.x
      this.action('wall',(this.sideBoost/3.2)%1)
      this.grip=1-this.sideBoost/(m.span+.91)
      const u=this.sideBoost/m.span
      if(jumping && u>=.41) return this.release(wallQuality(u))
      if(this.sideBoost>m.span+.91)return this.fail('Kick before the wall ends')
      const beat=Math.floor(this.sideBoost/1.53)
      if(this.lastSide<beat) {this.lastSide=beat;this.signal('step',.75)}
    }
    if(this.grip<=0) this.fail('Grip lost')
  }
  private updateGround(dt:number,c:Control) {
    const e=this.e,m=this.mark,d=this.distance
    const onPad=this.onPad
    const isWall=e.kind==='wall'
    const auto=isRun(e)
    const crossing=e.kind==='bridge'
    const doors=e.kind==='shutters',turns=e.kind==='turnstiles'
    if(this.door)return this.liftDoor(this.door,dt,c)
    this.underDoor=Math.max(0,this.underDoor-dt)
    const s0=this.s
    this.pose.grips=undefined;this.pose.swing=0;this.pose.slope=0
    this.pose.grounded=!this.slipping;this.pose.side=0
    const want=clamp(c.run)
    if(c.boost && this.boostCooldown<=0 && this.energy>=.3 && !onPad && this.speed>2 && !this.slipping&&(!crossing||d>2.17)&&(!doors||this.next.hold==='deck')){
      this.boostTime=.64;this.boostCooldown=1.15;this.energy-=.3
      this.signal('dash');this.text('Burst',.35)
    }
    const boost=this.boostTime>0 && !onPad
    const slide=this.underDoor>0||c.slide&&!onPad&&this.speed>2&&(!crossing||d>2.37)&&(!turns||!this.turnstiles.up)&&(!doors||this.next.hold==='deck')
    if(slide && this.slideTimer<=0){this.signal('slide');this.slideTimer=.22;this.slideStart=this.s}
    this.slideTimer=slide?Math.min(1,this.slideTimer+dt):Math.max(0,this.slideTimer-dt*4)
    if(!this.slipping) {
      const vmax=(boost?13.35:9.75)+1.55*this.flow
      let target=vmax
      if(onPad)target=3.68+.54*this.flow
      else if(crossing&&d<4.2)target=7.55+.87*this.flow+(boost?.71:0)
      else if(e.kind==='log' && d<2.1)target=6.9+this.flow*.9
      else if(!auto&&!isWall&&!boost&&d<5.4)target=6.84+this.flow
      if(slide)target=target*.92+(this.slideTimer<.39?2.45:0)
      if(e.kind==='hill' && d<0)target+=this.s-e.edge<6?-2.4:this.s-e.edge>11?1.53:-1.4
      if(doors&&this.next.hold==='gate')target=Math.min(target,2.4+3.1*Math.max(0,this.next.s-this.s-.48))
      if(turns)target=Math.min(target,boost?12.4:9.55)
      this.speed=damp(this.speed,target*want,want>0?(onPad?5.8:5.25):(slide?3.5:9.5),dt)
      // Brake into the squat over the final two steps, including after
      // a fast slide through the preceding shutter.
      if(doors&&this.next.hold==='gate'){
        const remaining=Math.max(0,this.next.s-GATE.distance-this.s)
        this.speed=Math.min(this.speed,Math.sqrt(4.41+42*remaining))
      }
      if(want===0&&this.speed<.12)this.speed=0
    }
    this.s+=this.speed*dt
    this.lean=0
    this.vy=0
    const balancing=e.kind==='log'&&d<1.46
    // On the narrow barrel the same input shifts weight instead of
    // taking a full lateral sprint stride. Let go to plant the next foot.
    const side=balancing?2.19:crossing&&d<1.38?1.95:onPad?3.55:5.45
    this.vx=damp(this.vx,c.steer*side,balancing?Math.abs(c.steer)<.08?23:16.5:12,dt)
    this.x+=this.vx*dt
    if(this.chooseLane&&this.x<=MEGA.threshold&&c.steer<-.2){
      this.merge={x:this.x,distance:this.distance,slope:clamp(this.vx/Math.max(4,this.speed),-.75,0)}
      this.mega=true;this.signal('pickup');this.text('Mega Wall',.52)
    }
    if(isWall&&this.course.id===0&&!this.megaOpen&&!this.merge&&this.x<=MEGA.threshold){
      // The closed lane has a physical gate, but still shares the approach
      // mat. Guide the runner back onto the normal stripe before the fork.
      this.merge={x:this.x,distance:this.distance,slope:clamp(this.vx/Math.max(4,this.speed),-.44,0)}
      this.text('Mega Wall closed',.68)
    }
    if(isWall&&!this.merge&&this.distance<=MEGA.laneEnd){
      this.merge={x:this.x,distance:this.distance,slope:clamp(this.vx/Math.max(4,this.speed),-.5,.5)}
    }
    if(this.merge){
      this.x=mergeLane(this.merge,this.distance,this.lane)
      this.vx=(this.x-this.previous.x)/dt
    }
    if(onPad && m){
      const last=padAt(m,this.clock-dt,this.weight)
      this.weight+=dt
      const now=padAt(m,this.clock,this.weight)
      this.x+=now.x-last.x
      if(Math.abs(c.steer)<.1) this.x=damp(this.x,now.x,4.65,dt)
      this.y=now.y+(m.hold==='step'?.246*(this.x-m.x)*m.seed:0)
      if(m.hold==='drum'&&this.weight>.815)return this.fail('Jump before the drum sinks')
      if(m.hold==='fan'&&this.weight>.593)return this.fail('Jump before the fan closes')
      if(Math.abs(this.x-now.x)>1.52)return this.fail('Stay on the pad')
    } else {
      if(!this.merge&&Math.abs(c.steer)<.1 && (e.kind!=='log'||d>.5))
        this.x=damp(this.x,0,(isWall||crossing&&d<3?6.7:3.58),dt)
      this.y=e.y+(isSpring(e)?springY(e.edge-this.s,this.x):0)
      if(!this.merge&&Math.abs(this.x)>2.94)return this.fail('Stay on the course')
    }
    if(this.slipping) {
      this.coyote-=dt
      this.y-=.5*24*(COYOTE-this.coyote)**2
      this.vy=-24*(COYOTE-this.coyote)
      if(this.coyote<0)return this.fail('Jump from the lit stripe')
    }
    const runDistance=this.s-e.edge
    if(doors){
      if(this.next.hold==='gate'){
        const distance=this.next.s-this.s
        const centre=smooth((3.83-distance)/3.35)
        this.x*=1-centre*clamp(dt*27);this.vx*=1-centre
        if(distance<=GATE.distance){
          const door=new Shutter(this.next,this.clock)
          this.shutters.push(door)
          return this.liftDoor(door,0,c)
        }
      }else if(this.s>=this.next.s)return this.startBuzzer()
    }
    if(crossing&&runDistance>=-7.03){
      const hit=this.bridge.plant(runDistance,this.speed,this.clock)
      const contact=this.bridge.support(runDistance,this.x,this.clock)
      this.bridgeBank=contact.bank
      this.pose.bridge=contact.travel
      this.y=e.y+contact.rise
      if(hit)this.signal('sphere',1.11)
      if(runDistance>0){
        if(Math.abs(this.x)>.545)return this.fail('Aim for the tops of the balls')
        if(this.speed<4.5)return this.fail('Keep running across the bridge')
        if(this.slideTimer>.3)return this.fail('Stay on your feet')
        if(c.boost&&this.skipOpen&&!this.bridge.leaving){
          this.bridge.commit(runDistance,true)
          this.energy-=BRIDGE.charge;this.boostCooldown=1.14;this.buffer=0
        }else if(!this.bridge.leaving&&this.buffer>0&&runDistance>=BRIDGE.open&&runDistance<=BRIDGE.close){
          this.bridge.commit(runDistance,false)
          this.buffer=0
        }
        if(!this.bridge.leaving&&runDistance>BRIDGE.close)return this.fail('Jump off the last ball')
      }
    }
    if(e.kind==='log' && runDistance>0 && this.s<e.end) {
      const roll=logRoll(this.clock,dt)
      this.x+=dt*(roll+this.x*.116)
      this.lean=clamp(this.x*.92+roll*.29+this.vx*.12,-1,1)
      this.y=e.y+logSupport(this.x,runDistance,e.end-e.edge).dy
      if(Math.abs(this.x)>logEdge)return this.fail('Counter the roll')
    }
    if(e.kind==='hill' && runDistance>0 && this.s<e.end) {
      this.y=e.y+hillAt(runDistance)
      this.pose.slope=runDistance<6.05?.355:runDistance>11.55?-.355:0
      if(this.speed<2.8) {
        this.assistTime+=dt
        if(this.assistTime>.74)return this.fail('Keep running on the rollers')
      } else this.assistTime=0
    }
    if(e.kind==='rush') {
      RUSH_PADS.forEach((pad,i)=>{
        const u=(runDistance-pad+2.18)/4.36
        if(u>=0&&u<1) {
          if(i!==this.lastPad){this.lastPad=i;this.signal('vault');this.reward(.825,.028,false,false)}
          this.y=e.y+Math.sin(u*Math.PI)*.965
          this.vaulting=u
        }
      })
      for(let i=0;i<RUSH_GATES.length;i++){
        const gate=RUSH_GATES[i]
        if(runDistance>gate-slideRoom(this.speed)&&runDistance<gate+.89&&!slide&&this.slideTimer<.14){
          this.speed=0;return this.fail(runDistance<gate-.45?'Slide before the stripe':'Hold slide under the bar',true)
        }
        if(runDistance>gate+.9&&this.lastGate<i){
          this.reward(slideQuality(onSlide(gate+e.edge-this.slideStart)));this.lastGate=i;this.signal('pickup')
        }
      }
    }
    this.yaw=damp(this.yaw,crossing&&d<1.56?0:-Math.atan2(this.vx,Math.max(5,this.speed))*.82,12,dt)
    if(!this.slipping) {
      this.stride+=(this.s-s0)/Math.max(1.45,1.3+this.speed*.066)
      if(this.stride>=1){
        this.stride-=1
        if(!slide&&!this.turnstiles.up&&this.vaulting<=0&&(!crossing||runDistance<.49))this.signal('step',clamp(this.speed/10,.33,1.2))
      }
    }
    if(turns){
      const lane=this.turnstiles
      const result=lane.advance(runDistance,this.x,this.clock,this.speed,this.buffer>0,slide||this.slideTimer>.14)
      if(result.hit){this.speed=0;this.signal('padHit');return this.fail(result.hit,true)}
      if(result.begin){this.buffer=0;this.signal('jump');this.slideTimer=0}
      if(result.earned!==undefined){this.reward(result.earned);this.signal('pickup',.76)}
      if(result.land){this.signal('land');this.inAnimation=.165;this.stride=.855}
      if(lane.up){
        this.pose.grounded=false
        this.y=e.y+lane.y;this.vy=lane.vy
        const u=lane.flight
        this.action(u<.54?'jump':'fall',u<.54?u/.54:(u-.54)/.46)
        return
      }
    }
    if(this.vaulting>0) {this.action('vault',this.vaulting);this.vaulting=0}
    else if(this.inAnimation>0&&!(turns&&slide))this.action('land',1-this.inAnimation/.165)
    else if(this.speed<.35)this.action('idle',0)
    else if(slide)this.action('slide',this.slideTimer)
    else if((e.kind==='log'||crossing) && runDistance>=0)this.action('balance',this.stride)
    else this.action('run',this.stride)
    if(crossing){
      if(this.bridge.leaving&&runDistance>=seat(this.bridge.launch)+BRIDGE.push){
        if(this.bridge.long){
          this.boostTime=.42;this.signal('dash');this.text('Long jump',.49)
        }
        this.launch(this.bridge.quality)
      }
      return
    }
    if(doors)return
    if(auto) {
      if(this.s>=e.end){
        this.y=e.top
        this.checkpointReached(e.kind==='log'?clamp(1-Math.abs(this.x)*.5):.9)
      }
      return
    }
    if(isWall) {
      if(this.buffer>0 && this.distance<approachWindow(e) && this.speed>=(this.mega?8.7:5.4) &&
          (this.mega||Math.abs(this.x)<1.86)) {
        this.armed=true;this.buffer=0;this.launchSpeed=this.speed
        this.wallStrike=jumpQuality(this.distance,approachWindow(e))
      }
      if(this.armed) {
        this.speed=Math.max(this.speed,this.launchSpeed*.89)
        if(!this.merge)this.x=damp(this.x,0,13,dt)
        this.yaw=damp(this.yaw,0,11,dt)
      }
      if(this.distance<=0){
        if(!this.armed)return this.fail('Sprint and jump at the stripe',true)
        this.place({x:this.lane,s:e.edge+CLIMB.start,y:e.y});this.yaw=this.vx=0
        this.reward(this.wallStrike,.095);this.signal('jump')
        this.change('climb');this.action('climb',0,true)
      }
      return
    }
    const window=onPad?m!.span*.64:approachWindow(e)
    if(this.canJump&&this.buffer>0) {
      if(this.distance<=window) {
        if(isSpring(e)&&Math.abs(this.x)>SPRING_WIDTH*.5+.086)return this.fail('Aim for the springboard')
        const quality=jumpQuality(this.distance,window)
        this.launch(quality)
        return
      }
      if(this.distance>window+this.speed*BUFFER+.095) {
        this.launch(0,true)
        return
      }
    }
    if(this.distance<0&&!this.slipping){
      this.slipping=true;this.coyote=COYOTE
    }
  }
  private liftDoor(door:Shutter,dt:number,c:Control){
    const event=door.advance(this.clock,dt,this.buffer>0,c.slide)
    const p=door.position(this.clock)
    this.s=p.s;this.y=door.mark.y;this.x=this.yaw=this.vx=this.vy=this.speed=0
    this.action('lift',p.phase)
    this.pose.grounded=true;this.pose.brace=p.brace;this.pose.peel=p.peel;this.pose.grips=p.hands
    if(event.start){this.buffer=0;this.signal('push',.85+door.mark.seed*.1)}
    if(event.done){
      this.target++;this.buffer=0
      this.reward(event.quality,.058)
      this.pose.grips=undefined;this.pose.brace=this.pose.peel=undefined
      this.underDoor=.398;this.slideTimer=.22;this.speed=3.14
      this.signal('slide');this.signal('rail',.68)
      this.action('slide',this.slideTimer)
    }
  }
  /** The wall animation, rail, path and physical buzzer cap share a frame of
   * reference. For the rope final the podium is anchored at the same offset. */
  get podium(){
    const base=podiumOrigin(this.e)
    return {s:base.s,y:base.y+(this.mega?MEGA.extra:0),x:this.lane}
  }
  private startBuzzer(){
    this.change('buzzer')
    this.yaw=this.vx=this.vy=this.speed=0
    this.pose.grips=undefined;this.pose.swing=0;this.pose.grounded=true
    this.action('buzzer',0,true)
    this.x=this.lane;this.y=this.summitHeight;this.s=this.podium.s+CLIMB.end
  }
  private updateClimb(dt:number) {
    if(this.wallPrompt&&this.buffer>0&&this.stageTime>=MEGA.open&&this.stageTime<=MEGA.close){
      const quality=driveQuality(this.stageTime)
      this.driven=true;this.buffer=0
      this.reward(quality,.087,false);this.signal('spring',.9+.3*quality)
    }
    const p=wallPath(this.stageTime,this.driven)
    const u=p.phase,previous=this.pose.phase
    this.action('climb',u)
    this.pose.grounded=u<.286||u>.837
    const old=this.s,lastY=this.y
    this.s=this.e.edge+p.s
    this.y=this.e.y+p.y
    this.speed=(this.s-old)/dt
    this.vy=(this.y-lastY)/dt
    if(this.wallPrompt&&this.stageTime>=MEGA.lift+.016){
      this.wallMiss=retreat(p.s,p.y)
      this.fail('Jump again on the Mega Wall')
      this.pose.wallRebound=-this.wallMiss.time
      return
    }
    const just=(k:number) => previous<k && u>=k
    if(just(.082)||just(.162)||just(.231)) this.signal('step',1)
    if(just(.374))this.signal('grip',1)
    if(just(.683))this.signal('vault',.65)
    if(just(.85))this.signal('land',.86)
    if(u>=1)this.startBuzzer()
  }
  private updateBuzzer() {
    const u=clamp(this.stageTime/BUZZER.duration)
    const pos=buzzerPath(u)
    this.yaw=0
    this.x=this.lane;this.y=this.podium.y+pos.y;this.s=this.podium.s+pos.s
    this.action('buzzer',u)
    if(!this.reached&&this.stageTime>=BUZZER.hit-1e-8) {
      this.reached=true;this.resultTime=this.total
      this.reward(1,.13,false,false)
      if(this.course.site===2) {
        this.flow=this.bestFlow=1
        this.signal('seal')
      }
      this.splits.push({time:this.total,falls:this.stageFalls,flow:this.flow})
      this.signal('buzzer');this.signal('crowd')
      this.messageTime=0
    }
    if(u>=1) this.change('done')
  }
  step(c:Control) {
    if(this.hasEnded)return
    const dt=STEP
    this.frame++
    this.clock=this.frame*dt
    this.previous.x=this.x;this.previous.y=this.y;this.previous.s=this.s
    this.pose.time+=dt
    if(this.status==='ready') {
      if(c.run<=0 && !c.jump && Math.abs(c.steer)<.1)return
      this.change(this.suspendedStart?'hold':'ground')
      if(c.run===0&&c.jump)c={...c,jump:false,run:1}
    }
    this.stageTime+=dt
    if(!this.reached)this.elapsed+=dt
    if(!this.practice&&this.remaining<=-1e-8&&!this.reached){
      this.reason='Time up'
      this.change('out');this.signal('fail')
      return
    }
    this.buffer=c.jump?BUFFER:Math.max(0,this.buffer-dt)
    this.cooldown=Math.max(0,this.cooldown-dt)
    this.boostCooldown=Math.max(0,this.boostCooldown-dt)
    this.boostTime=Math.max(0,this.boostTime-dt)
    this.inAnimation=Math.max(0,this.inAnimation-dt)
    this.energy=clamp(this.energy+.073*dt)
    this.messageTime=Math.max(0,this.messageTime-dt)
    if(this.e.kind==='fishbone'&&!this.fallState){
      const posts=this.e.targets
      for(let i=0;i<posts.length-1;i++){
        const m=posts[i]
        if(!paddlePass(m,this.clock,dt))continue
        const s=wheelPlane(m,posts[i+1])
        const volume=1-Math.abs(this.s+this.speed*.137-s)/6.7
        if(volume>.24)this.queue.push({type:m.rise<0?'sweepLeft':'sweepRight',amount:volume,at:{x:0,y:m.y+1.2,s}})
      }
    }
    if(this.status==='ground')this.updateGround(dt,c)
    else if(this.status==='air')this.updateAir(dt,c)
    else if(this.status==='hold')this.updateHold(dt,c)
    else if(this.status==='climb')this.updateClimb(dt)
    else if(this.status==='buzzer')this.updateBuzzer()
    else if(this.status==='fall'&&this.wallMiss){
      const p=retreatPath(this.wallMiss,this.stageTime)
      this.s=this.e.edge+p.s;this.y=this.e.y+p.y;this.vy=p.vy;this.speed=0
      this.pose.wallRebound=p.contact
      this.action('fall',clamp(this.stageTime/this.wallMiss.time))
      if(p.contact>=0){
        this.pose.grounded=true;this.vy=0
        this.signal('land',1.22);this.change('splash')
      }
    }else if(this.status==='fall'&&this.belay){
      const p=catchPath(this.belay,this.stageTime)
      this.place(p);this.vy=p.vy;this.speed=0
      if(p.contact>=0&&(this.pose.belay??-1)<0)this.signal('belay')
      this.pose.belay=p.contact
      this.action('fall',clamp(this.stageTime/RESET_AFTER))
      if(this.stageTime>=RESET_AFTER)this.change('splash')
    }else if(this.status==='fall'){
      this.fallVel-=dt*26
      this.y+=this.fallVel*dt;this.vy=this.fallVel
      this.s+=this.speed*dt
      this.action('fall',clamp(this.stageTime*2.52))
      if(this.y<this.fallFloor+.03||this.stageTime>.97){
        this.signal('splash');this.change('splash')
      }
    } else if(this.status==='splash') {
      if(this.belay){
        const p=catchPath(this.belay,Math.ceil(RESET_AFTER/STEP)*STEP+this.stageTime)
        this.place(p);this.vy=p.vy;this.pose.belay=p.contact
      }
      if(this.wallMiss)this.pose.wallRebound=this.stageTime
      if(this.stageTime>=.193){
        if(this.mode==='elimination') {this.change('out');return}
        this.bonus+=this.practice?0:RETRY_PENALTY
        this.respawn()
      }
    }
    this.pose.speed=clamp(this.speed,0,24)
    if(this.status!=='ground'||this.e.kind!=='bridge')this.pose.bridge=undefined
    this.pose.bank=this.status!=='ground'?0:this.e.kind==='bridge'?this.bridgeBank:this.mark?.hold==='step'?.246*this.mark.seed:
      this.e.kind==='log'?logSupport(this.x,this.s-this.e.edge,this.e.end-this.e.edge).bank:0
    this.pose.rollers=this.e.kind==='hill'&&this.status==='ground'&&this.s>=this.e.edge-1.6 ? this.s-this.e.edge:undefined
    this.pose.vy=clamp(this.vy,-26,20)
    this.pose.steer=damp(this.pose.steer,this.e.kind==='log'?this.lean:c.steer,17,dt)
    this.pose.flow=this.flow
    if(this.status!=='air'&&this.clock-this.lastRelease>.95&&this.status!=='hold'&&!this.door&&this.pose.grips){
      this.pose.grips=undefined
    }
  }
}
