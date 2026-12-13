import { clamp, damp, mix, smooth, type Mark, type Point } from './courses'
import { onTime, type Zone } from './technique'
import type { Grip, RunnerAction } from '../hero/types'
import type { Control, Hint, SignalName } from './Run'

export const railHold=(m?:Mark)=>m?.hold==='stair'||m?.hold==='board'||m?.hold==='pipe'||m?.hold==='tank'
const TAU=Math.PI*2
const cue=(key:Hint['key'],label:string,explain:string,progress:number,range:Zone,hot:boolean,sweet?:Zone):Hint=>
  ({key,label,explain,progress,range,hot,sweet,perfect:!!sweet&&hot&&progress>=sweet[0]&&progress<=sweet[1]})
const quality=(p:number,centre:number,width:number)=>clamp(1-Math.abs(p-centre)*.205/width,.18,1)

type Hands={left:Grip,right:Grip}
type Contact=Point&{
  action:RunnerAction, phase:number, hands?:Hands, swing?:number, lean?:number, slope?:number,
  weight?:number,drive?:number,progress:number,grip:number, grounded?:boolean, offset?:number,pitch?:number,
}
type Command={
  consumed?:boolean,release?:number,bonus?:number,fail?:string,
  note?:string,sound?:SignalName,strength?:number,
}
type Travel={cue:Hint,body:Contact,command:Command}

/** A barrel running downhill advances one circumference per revolution.
 * The landing clutch accelerates the axle from rest over the first 0.21 s.
 * A soft end-stop leaves a final chance to jump as the drum recoils. */
export const TANK={radius:.928,width:2.39,open:.681,close:1.034,centre:.889,band:.054}
export function tankTravel(m:Mark,age:number,entry:number) {
  const push=1.6+.68*entry
  const acc=1.39
  const bottom=(Math.sqrt(push*push+2*acc*m.span)-push)/acc
  const pickup=.21
  const u=clamp(age/pickup)
  const t=Math.max(0,age-pickup*u*(1-.5*u))
  const z=Math.max(0,t-bottom)
  const d=t<=bottom?push*t+.5*acc*t*t:m.span-.054*(1-Math.exp(-z*22))*Math.sin(z*12.6)*Math.exp(-z*4.6)
  const speed=t<=bottom?u*(push+acc*t):0
  const g=m.rise/m.span
  const turn=-Math.hypot(1,g)*d/TANK.radius
  return {x:m.x,s:m.s+d,y:m.y+g*d,turn,speed,progress:clamp(d/m.span)+z*.203}
}

export const STAIR_SEGMENTS=6
export const BOARD_SEGMENTS=7
export const GRIP_HEIGHT=1.749
export const boardHalfWidth=.315
export const stairHalfWidth=.279
export const segments=(m:Mark)=>m.hold==='stair'?STAIR_SEGMENTS:BOARD_SEGMENTS
export const anchor=(m:Mark,u:number)=>({x:m.x,y:m.y+GRIP_HEIGHT+u*m.rise,s:m.s+u*m.span})
export type DeckTilt={roll:number,pitch:number,sway:number,drop:number}
export const stillDeck:DeckTilt={roll:0,pitch:0,sway:0,drop:0}
/** Position a loaded board and its two handrails from the same two angles.
 * Apply pitch about X, then roll about Z to the offset from its hinge. */
export function boardPoint(m:Mark,a:DeckTilt,x:number,y:number,d:number) {
  const t=d-m.span*.5
  const cp=Math.cos(a.pitch),sp=Math.sin(a.pitch),cr=Math.cos(a.roll),sr=Math.sin(a.roll)
  const level=y*cp+t*sp
  return {x:m.x+a.sway+cr*x-sr*level,y:m.y+GRIP_HEIGHT+a.drop+sr*x+cr*level,s:m.s+m.span*.5+cp*t-y*sp}
}

/** Count an extra stroke so that both hands meet at the far lip.
 * One hand remains planted while the other passes it. A stair change
 * first unweights the fingers and then reaches up below the next step. */
export function handPath(m:Mark,tilt:DeckTilt,stroke:number){
  const n=segments(m)
  const move=Math.min(n,Math.floor(stroke)),u=clamp(stroke-move)
  const rightFirst=m.seed>0
  const arm=(side:-1|1)=>{
    const moving=(move%2===0)===(side>0===rightFirst)
    const start=moving?Math.max(0,move-1):move
    const end=moving?Math.min(n,move+1):move
    const along=mix(start,end,smooth((u-.04)/.92))
    const offset=Math.sin(Math.PI*clamp((u-.033)/.94))**2 * (moving?1:0)
    const fraction=along/n
    let grip
    if(m.hold==='board'){
      grip=boardPoint(m,tilt,side*boardHalfWidth,0,m.span*fraction)
    }else{
      // Unhook, withdraw under the first bar, then extend forward. On
      // the descent the wrist drops ahead of the elbow to meet the low grip.
      const lift=m.rise>0?smooth((u-.367)/.451):smooth((u-.236)/.472)
      const across=smooth((u-.25)/.553)
      const tuck=moving?smooth((u-.14)/.171)*(1-smooth((u-.498)/.306)):0
      const reach=anchor(m,mix(start,end,across)/n)
      grip={x:reach.x+side*(stairHalfWidth-.031*offset),
        y:m.y+GRIP_HEIGHT+m.rise*mix(start,end,lift)/n-.181*tuck,s:reach.s-.095*tuck}
    }
    return {grip:{x:grip.x,y:grip.y,z:-grip.s},fraction,offset}
  }
  const a=arm(-1),b=arm(1)
  const left=a.grip,right=b.grip
  const actual=(a.fraction+b.fraction)*.5
  const extension=m.span*Math.abs(a.fraction-b.fraction)
  const forward=(rightFirst?1:-1)*Math.sin(Math.PI*stroke)
  const shift=Math.min(.037,extension*.12)*Math.sign(forward)
  const x=(left.x+right.x)*.5+shift
  const stair=m.hold==='stair'
  const level=stair?m.y+Math.max(a.fraction*m.rise,b.fraction*m.rise):Math.max(left.y,right.y)-GRIP_HEIGHT
  const y=level+extension*.064+.031*(a.offset+b.offset)
  const s=(stair?m.s+m.span*actual:-(left.z+right.z)*.5)-.061
  return {x,y,s,grips:{left,right},actual}
}

export const PIPE={entry:-.454,half:.223,open:.246,close:.636,centre:.431,band:.069}
export type PipeStop={d:number,v:number,age:number}
export function pipePose(m:Mark,d:number,time:number,impactAge:number){
  const hit=impactAge>=0
  const cycles=Math.max(0,impactAge)/1.998
  const oscillation=-PIPE.entry*Math.exp(-1.3*time)
  const coast=-(oscillation+.106*Math.sin(5.1*time))
  const angle=hit?mix(coast,-.73*Math.cos(TAU*cycles+.494)*Math.exp(-cycles*.168),
    smooth(impactAge/.285)):coast
  const gripS=m.s+d,gripY=m.y+1.76
  const hands={left:{x:m.x-PIPE.half,y:gripY,z:-gripS},right:{x:m.x+PIPE.half,y:gripY,z:-gripS}}
  return {x:m.x,y:gripY-1.76*Math.cos(angle),s:gripS+1.76*Math.sin(angle)-.07,angle,hands,phase:cycles%1}
}
export function entryAt(m:Mark):Point{
  if(m.hold==='tank')return m
  if(m.hold==='pipe')return pipePose(m,0,0,-1)
  return handPath(m,stillDeck,0)
}

/** The state belongs to this attempt on a single apparatus. The renderer
 * keeps it on release to coast and settle the actual object behind Rumi. */
export class RailRide {
  age=0
  progress=0
  stroke=0
  lean=0
  private axle=0
  private vx=0
  private x=0
  private strokeSpeed=0
  private lastDrive=-1
  private rollRate=0
  private carry=0
  private arrival=-1
  private barSpeed:number
  private timeAtEnd=0
  private off?:number
  private tilt=stillDeck
  private lastTilt=stillDeck
  private priorCarry=0
  sample!:Travel
  constructor(readonly mark:Mark,readonly catchTime:number,readonly quality:number) {
    this.barSpeed=2.61+quality*.857
  }
  release(clock:number){this.off=clock}
  barrel(clock:number){return tankTravel(this.mark,clock-this.catchTime,this.quality)}
  board(clock:number){
    const t=this.off===undefined?0:Math.max(0,clock-this.off)
    const k=Math.exp(-1.85*t)*Math.cos(6.4*t)
    const u=this.off===undefined?clamp((this.catchTime+this.age-clock)*120):0
    const a=this.tilt,b=this.lastTilt
    return {roll:k*mix(a.roll,b.roll,u),pitch:k*mix(a.pitch,b.pitch,u),sway:k*mix(a.sway,b.sway,u),drop:k*mix(a.drop,b.drop,u)}
  }
  pipe(clock:number) {
    const dt=this.off===undefined?0:Math.max(0,clock-this.off)
    if(dt===0)return mix(this.carry,this.priorCarry,clamp((this.catchTime+this.age-clock)*120))
    const d=Math.min(this.mark.span,this.carry+this.barSpeed*dt)
    return d-.084*(1-Math.exp(-19*dt))*Math.exp(-1.76*dt)
  }
  advance(dt:number,c:Control,press:boolean){
    this.age+=dt
    const m=this.mark
    const path=m.hold==='tank'?this.balance(dt,c,press):
      m.hold==='pipe'?this.slide(dt,c,press):this.traverse(dt,c,press)
    this.progress=path.body.progress
    return this.sample=path
  }
  private balance(dt:number,c:Control,press:boolean):Travel {
    const m=this.mark,t=this.age
    const state=tankTravel(m,t,this.quality),p=state.progress
    const command:Command={}
    // A forward rolling axle carries the crown forward at twice axle
    // speed. Backpedalling removes that excess surface velocity.
    this.axle=clamp(this.axle+dt*(state.speed*(1-clamp(c.run))-.86*clamp(c.run)),0,1.3)
    const interference=.27*Math.sin(3.57*t)+.186*Math.sin(6.72*t-.35)
    this.vx=damp(this.vx,c.steer*2.08+interference,13,dt)
    this.x+=this.vx*dt
    this.lean=clamp(.53*this.x+.34*this.vx,-1,1)
    const late=p>TANK.close
    const hot=p>=TANK.open&&!late
    if(press){
      if(hot)command.release=quality(p,TANK.centre,TANK.band)
      else if(p<TANK.open-.081){command.consumed=true;command.note='Wait for the gold rail'}
    }
    if(this.axle>.639)command.fail='Run to match the barrel'
    else if(Math.abs(this.x)>.975)command.fail='Balance over the white band'
    else if(late)command.fail='Jump before the barrel stops'
    const step=-state.turn*TANK.radius/1.53
    if(Math.floor(step*2)>Math.floor((this.sample?.body.drive??0)*2))command.sound='step'
    const dy=TANK.radius-Math.sqrt(Math.max(0,TANK.radius**2-this.axle**2))
    const body:Contact={x:m.x+this.x,s:state.s+this.axle,y:state.y-dy,action:'barrel',phase:step%1,drive:step,
      progress:p,grounded:true,lean:this.lean,offset:this.axle,grip:1-Math.max(this.axle/.639,Math.abs(this.x)/.975)}
    const h=cue('jump','Jump off','Run to keep pace, then jump on gold',clamp(p),[TANK.open,1],hot,
      [TANK.centre-TANK.band,TANK.centre+TANK.band])
    if(!hot&&Math.abs(this.x)>.529){
      h.label=this.x>0?'Lean left':'Lean right';h.key='steer';h.explain='Stay on the white band'
    }else if(!hot&&c.run<.69){h.key='hold';h.label='Run';h.explain='Keep pace with the barrel'}
    return {cue:h,body,command}
  }
  private slide(dt:number,c:Control,press:boolean):Travel{
    const m=this.mark
    const command:Command={}
    this.priorCarry=this.carry
    if(this.arrival<0){
      const accel=clamp(c.run)*1.78-1.12-.108*this.barSpeed
      this.barSpeed=clamp(this.barSpeed+accel*dt,0,5.1)
      this.carry=Math.min(m.span,this.carry+this.barSpeed*dt)
      if(this.carry>=m.span){
        this.arrival=this.age
        command.sound='rung';command.strength=1.17
      }
    }
    const hit=this.arrival>=0
    const since=hit?this.age-this.arrival:-1
    const back=hit?.071*Math.exp(-4.4*since)*Math.sin(11*since)**2:0
    this.carry=hit?m.span-back:this.carry
    const at=pipePose(m,this.carry,this.age,since)
    const p=at.phase,hot=hit&&p>=PIPE.open&&p<=PIPE.close
    const grip=1-this.age/6.78
    if(press) {
      if(hot)command.release=quality(p,PIPE.centre,PIPE.band)
      else if(!hit||p<PIPE.open-.066||p>PIPE.close){
        command.consumed=true;command.note=hit?'Swing forward':'Reach the stops'
      }
    }
    if(grip<=0)command.fail='Release on the forward swing'
    return {command,body:{x:at.x,y:at.y,s:at.s,phase:hit?p:this.carry/m.span,
      progress:this.carry/m.span,hands:at.hands,action:'grapple',swing:at.angle,grip},
      cue:!hit?cue('hold','Drive the bar','Keep moving to the stops',this.carry/m.span,[.959,1],false):
        cue('jump','Release','Jump on the forward swing',p,[PIPE.open,PIPE.close],hot,[PIPE.centre-PIPE.band,PIPE.centre+PIPE.band])}
  }
  private traverse(dt:number,c:Control,press:boolean):Travel{
    const m=this.mark,stair=m.hold==='stair',n=segments(m)
    const command:Command={}
    const k=Math.floor(this.stroke),u=this.stroke-k
    const end=k>=n-1
    const step=stair?.413:.377
    // Both hands must meet on the outgoing edge. The final moving hand
    // settles at u=.973, leaving the normal jump buffer for an early tap.
    const release=n+.98
    const driveStart=.292,driveEnd=.91
    if(press&&stair&&k<n-1){
      if(k!==this.lastDrive&&u>=driveStart&&u<=driveEnd){
        this.lastDrive=k
        command.consumed=true
        command.bonus=quality(u,.632,.124)
        command.note=onTime(command.bonus)?'Perfect pull':'Power pull'
        command.sound='push'
      }else if(u>driveEnd||u<driveStart-.14/step||k===this.lastDrive)command.consumed=true
    }
    const rate=(.91+.117*this.quality)*clamp(c.run)/step
    const burst=this.lastDrive===k?1.77:1
    this.strokeSpeed=damp(this.strokeSpeed,rate*burst,18,dt)
    this.stroke=Math.min(n+1,this.stroke+this.strokeSpeed*dt)
    const next=Math.floor(this.stroke)
    if(next>k){command.sound=stair?'grip':'palm';command.strength=.82}
    const p=this.stroke/(n+1)
    const ready=this.stroke>=release
    const last=this.stroke===n+1
    if(last)this.timeAtEnd+=dt
    const exit=clamp((this.stroke+this.timeAtEnd/step)/(n+1+.862))
    this.lastTilt=this.tilt
    if(!stair){
      const w=m.seed>0?1:1.69
      const t=this.age
      // The alternating arms twist the plank. As the second hand meets
      // the first on the stripe the load centres under the two chains.
      const brace=smooth((this.stroke-n+.49)/1.46)
      const strength=16.95/w+brace*3.4
      const torque=w*(.98*Math.sin(Math.PI*this.stroke)*3.25+(m.seed>0?1.065:-3.174))*(1-.79*brace)-c.steer*8.74
      // Planting a leg to counterweight the roll also damps overshoot.
      const damping=3.527+(m.seed>0?.94:0)+2.31*brace+Math.abs(c.steer)*1.363
      this.rollRate+=dt*(torque-strength*this.lean-damping*this.rollRate)
      this.lean=clamp(this.lean+dt*this.rollRate,-.84,.84)
      const load=smooth(t/.35)
      this.tilt={
        roll:this.lean,
        pitch:(1-2*p)*(m.seed>0?.033:.106)*load+.018*Math.sin(Math.PI*2*this.stroke)*load,
        sway:.122*Math.sin(4.12*t)*Math.exp(-.4*t)+.35*this.lean,
        drop:-.079*Math.sin(clamp(t/.49)*Math.PI)-load*.038,
      }
      if(Math.abs(this.lean)>.632)command.fail='Counter the roll with a gentle steer'
    }
    const solved=handPath(m,this.tilt,this.stroke)
    const grip=1-this.age/((n+1)*step+2.22)
    if(grip<=0)command.fail='Keep moving to the far stripe'
    const hot=ready&&Math.abs(this.lean)<.431
    if(press&&end) {
      if(hot)command.release=quality(exit,.956,.046)*clamp(1-Math.max(0,this.timeAtEnd-.314)*.56,.45,1)
      else if(this.stroke<release-.335||ready){
        command.consumed=true;command.note=ready?'Level the board':'Reach the stripe'
      }
    }
    const top=stair&&m.seed>0
    const guide=end?
      cue('jump',top?'Cross the peak':m.seed>0?'Transfer':'Dismount',
        !stair&&Math.abs(this.lean)>.431?'Level the board':'Jump from the far stripe',exit,[release/(n+1+.862),1],hot,[.91,1]):
      stair?cue('jump','Power pull','Keep moving. Tap on gold for speed',u,[driveStart,driveEnd],
        this.lastDrive!==k&&u>=driveStart&&u<=driveEnd,[.508,.756]):
      cue('hold','Traverse','Reach the far stripe',p,[release/(n+1),1],false)
    if(!stair&&!hot){
      const alert=Math.abs(this.lean)>.247
      guide.key='steer';guide.label=alert?this.lean>0?'Lean right':'Lean left':'Balance';guide.explain='Keep the board level'
      guide.hot=alert;guide.progress=clamp(.5-this.lean/1.264);guide.range=[.29,.71];guide.sweet=undefined;guide.perfect=false
    }
    const body:Contact={x:solved.x,y:solved.y,s:solved.s,phase:(this.stroke*.5)%1,action:'brachiate',hands:solved.grips,
      weight:stair?m.seed:0,progress:p,grip,lean:this.lean,pitch:this.tilt.pitch}
    return {cue:guide,command,body}
  }
}
