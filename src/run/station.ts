import { clamp, smooth, type Mark } from './courses'
import { onTime, slideRoom } from './technique'
import type { Hint } from './Run'

export const TURNSTILES=[
  {s:4.5,high:false,side:-1},{s:14.6,high:true,side:1},
  {s:25.6,high:false,side:1},{s:35.8,high:true,side:-1},
]
export const TURN_HEIGHT=.797
export const TURN_SPAN=.681
const lowStart=.537,lowEnd=.151,duckLead=.648
/** Each gate sweeps about its outer axle. Solve the moving intersection
 * at the runner's lateral position rather than at the centre of the mat. */
export function turnAngle(i:number,time:number){
  return .153*Math.sin(2.716*time+1.528*i+.87)
}
export function turnPlane(i:number,x:number,time:number) {
  const a=TURNSTILES[i]
  return a.s+(3.243-a.side*x)*Math.tan(turnAngle(i,time))
}
const hurdleQ=(t:number)=>clamp(1-Math.abs(t-.338)*3.411,.145,1)
type Passed={hit?:string,earned?:number,begin?:boolean,land?:boolean}
export class Turnstiles {
  next=0
  flight=-1
  private start=0
  private quality=0
  get up(){return this.flight>=0}
  get y(){const u=Math.max(0,this.flight);return TURN_HEIGHT*4*u*(1-u)}
  get vy(){return this.up?TURN_HEIGHT*(4-8*this.flight)/TURN_SPAN:0}
  private measure(s:number,x:number,time:number,speed:number){
    const d=turnPlane(this.next,x,time)-s
    const v=Math.max(4,speed)
    const eta=(turnPlane(this.next,x,time+clamp(d/v,0,.75))-s)/v
    return {d,eta}
  }
  guide(s:number,x:number,time:number,speed:number,sliding:boolean):Hint{
    const a=TURNSTILES[this.next]
    // Let the player prepare a slide on descent. A held press takes
    // effect at foot contact and never cuts a hurdle short.
    if(this.up&&(!a?.high||this.flight<.53))return {key:'none',label:'',explain:'',hot:false,progress:-1}
    if(!a)return {key:'run',label:'Sprint',explain:'Through to the exit',hot:false,progress:-1}
    const {d,eta}=this.measure(s,x,time,speed)
    if(a.high){
      const progress=clamp(1-eta/.915),close=sliding?1:1-slideRoom(speed)/Math.max(4,speed)/.915
      const hot=eta<=duckLead&&(sliding||d>=slideRoom(speed))
      return {key:'slide',label:sliding?'Stay low':'Slide',explain:'Hold under the pink bar',hot,progress,
        range:[1-duckLead/.915,close],perfect:onTime(hurdleQ(eta)),sweet:[1-.398/.915,1-.278/.915]}
    }
    return {key:'jump',label:'Hurdle',explain:'Jump over the yellow bar',
      hot:eta<=lowStart&&eta>=lowEnd,progress:clamp(1-eta/.902),range:[1-lowStart/.902,1-lowEnd/.902],
      sweet:[1-.398/.902,1-.278/.902],perfect:onTime(hurdleQ(eta))}
  }
  advance(s:number,x:number,time:number,speed:number,press:boolean,low:boolean):Passed{
    const out:Passed={}
    if(this.up){
      this.flight=clamp((time-this.start)/TURN_SPAN)
      if(this.flight>=1){this.flight=-1;out.land=true}
    }
    const a=TURNSTILES[this.next]
    if(!a)return out
    const {d,eta}=this.measure(s,x,time,speed)
    if(a.high){
      if(low&&this.quality===0)this.quality=hurdleQ(eta)
      if(d<slideRoom(speed)&&d>-.69&&!low)out.hit='Slide under the pink bar'
    }else{
      if(!this.up&&press&&eta<=lowStart&&eta>.082&&speed>3.41){
        this.flight=0;this.start=time;this.quality=hurdleQ(eta);out.begin=true
      }
      if(Math.abs(d)<.358&&this.y<.348)out.hit='Jump over the yellow bar'
    }
    if(d<-.706&&!out.hit){out.earned=this.quality;this.next++;this.quality=0}
    return out
  }
}

export const GATE={distance:.657,grip:.548,handle:.287,width:.244,height:1.136,seat:.209,peel:.128}
export const gateMass=(i:number)=>30+10*i
export function openHeight(phase:number){
  const u=clamp(phase)
  const press=smooth((u-.021)/.943)
  // The drive starts in the knees, eases over the sticking point,
  // then finishes with the elbows extending overhead.
  return GATE.height*press-.062*Math.sin(Math.PI*press*2)**2+.036*Math.sin(Math.PI*clamp((u-.78)/.22))
}
const liftQ=(age:number)=>clamp(1-Math.abs(age-.267)*1.98,.24,1)
export class Shutter {
  private strike?:number
  private lettingGo?:number
  private duration=0
  private passed?:number
  private load=0
  private quality=0
  constructor(readonly mark:Mark,readonly arrival:number){}
  get up(){return this.strike!==undefined}
  get clear(){return this.passed!==undefined}
  phase(time:number){return this.strike===undefined?0:clamp((time-this.strike)/this.duration)}
  height(time:number){
    const t=this.passed===undefined?0:Math.max(0,time-this.passed-.494)
    return openHeight(this.phase(time))*(1-smooth(t/.68))
  }
  position(time:number){
    const phase=this.phase(time)
    const brace=smooth((time-this.arrival)/GATE.seat)
    const peel=this.lettingGo===undefined?0:clamp((time-this.lettingGo)/GATE.peel)
    const x=this.mark.x,s=this.mark.s-GATE.distance
    const y=this.mark.y+this.height(time)+GATE.grip-.046
    const z=-this.mark.s+GATE.handle
    const hands={left:{x:x-GATE.width,y,z},right:{x:x+GATE.width,y,z}}
    return {phase,brace,peel,hands,s}
  }
  guide(time:number):Hint {
    if(this.up){
      const p=this.phase(time)
      return {key:'slide',label:p>.781?'Slide through':'Lift',explain:'Hold slide for the opening',
        progress:p,hot:p>=.783,range:[.783,1],sweet:[.834,1],perfect:p>=.834&&this.load<.163}
    }
    const age=time-this.arrival
    return {key:'jump',label:'Lift '+gateMass(this.mark.seed)+' kg',explain:'Raise the shutter',
      hot:age>=GATE.seat,progress:clamp(age/.58),range:[GATE.seat/.58,1],sweet:[GATE.seat/.58,.371/.58],perfect:onTime(liftQ(age))}
  }
  advance(time:number,dt:number,press:boolean,slide:boolean) {
    const age=time-this.arrival
    let start=false
    if(press&&!this.up&&age>=GATE.seat){
      this.quality=liftQ(age)
      this.duration=.588+this.mark.seed*.145+.123*(1-this.quality)
      this.strike=time;start=true
    }
    const p=this.phase(time)
    if(p>=1)this.load+=dt
    if(slide&&p>=.963&&this.lettingGo===undefined)this.lettingGo=time
    if(this.lettingGo!==undefined&&time-this.lettingGo>=GATE.peel&&this.passed===undefined)this.passed=time
    return {start,done:this.clear,quality:this.quality*clamp(1-this.load*.477,.34,1)}
  }
}
