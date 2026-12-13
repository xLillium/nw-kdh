import { CIRCUITS, COURSES, clamp } from './courses'
import { neutral,type Control,type Hint,type Run } from './Run'
import { DrillStats,type Insight } from './drillStats'
import { BUZZER } from '../hero/climb'
import { demos } from './demos'
import { longSweet } from './bridge'
import { skipSweet } from './wheels'

export type CuePress={label:string,key:'jump'|'slide'|'boost',where:number,zone:[number,number],delta:number}
export type Attempt={time:number,speed:number,perfects:number,total:number,accuracy:number,presses:CuePress[],mega:boolean,best?:number,streak:number,detail?:Insight}
export type DrillAction='again'|'clear'|'loop'

export const nextPace=(n:number)=>n===1?.5:n===.5?.75:1
export const paceLabel=(n:number)=>n+'×'

/** One obstacle, one take at a time. Demonstrations are just recorded
 * player inputs. They run through the same movement and obstacle code. */
export class Practice {
  readonly scene
  readonly choices
  private cursor=0
  private mask=0
  private pressed:CuePress[]=[]
  private priorSlide=false
  private lost=false
  private stats=new DrillStats()
  private bests=new Map<string,number>()
  route=0
  demo=true
  demoRate=.75
  speed=1
  streak=0
  clears=0
  misses=0
  attempt?:Attempt
  call=''
  until=0
  constructor(readonly stage:number,readonly at:number,readonly inRace=false){
    this.scene=CIRCUITS[stage].events[at]
    this.choices=demos[stage][at]
  }
  get guide(){return this.choices[this.route]}
  get pace(){return this.demo?this.demoRate:this.speed}
  get next(){
    const c=CIRCUITS[this.stage]
    if(this.at+1<c.events.length)return {stage:this.stage,at:this.at+1}
    if(this.stage+1<COURSES.length)return {stage:this.stage+1,at:0}
  }
  step(r:Run,player?:Control){
    const c=this.attempt?neutral():this.demo?this.input(r.frame):player??neutral()
    this.read(r,c)
    r.step(c)
    return this.after(r)
  }
  reset(demo:boolean){
    this.demo=demo
    this.cursor=this.mask=0
    this.pressed=[]
    this.stats=new DrillStats()
    this.attempt=undefined
    this.lost=this.priorSlide=false
    this.call='';this.until=0
  }
  input(frame:number):Control{
    const tape=this.guide.inputs
    while(this.cursor<tape.length&&tape[this.cursor]<=frame){
      this.mask=tape[this.cursor+1];this.cursor+=2
    }
    const a=this.mask
    return {run:1,jump:!!(a&1),slide:!!(a&2),boost:!!(a&4),steer:a&8?-1:a&16?1:0}
  }
  /** Read the visible cue before the input changes the support. A launch,
   * for example, clears the ground timing gauge on this very tick. */
  read(r:Run,c:Control){
    if(this.attempt||r.fallState)return
    const h=r.timing
    let label='',key:CuePress['key']|undefined,zone=h.sweet
    if(c.boost&&(r.canSkip||r.canFly)){
      key='boost';label=r.canFly?'Long jump':'Double jump'
      zone=r.canFly?longSweet:skipSweet
    }else if(c.jump){
      key='jump'
      label=h.key==='jump'||h.key==='tap'?h.label==='Wait'?'Jump':h.label:r.mark?.hold==='rope'?'Pull':'Jump'
    }else if(c.slide&&!this.priorSlide){
      key='slide';label=h.key==='slide'?'Slide':'Tuck'
      if(h.key!=='slide')zone=undefined
    }
    this.priorSlide=c.slide
    if(key&&zone&&label!=='Drive up'&&this.pressed.length<16){
      this.pressed.push(this.timing(key,label,h,zone))
    }
    if(this.demo){
      if(!label&&r.clock>=this.until){
        if(c.slide)label=r.swinging||r.mark?.hold==='glider'?'Tuck':'Slide'
        else if(c.steer)label=c.steer>0?'Lean right':r.chooseLane?'Steer left':'Lean left'
      }
      if(label){this.call=label;this.until=r.clock+(key?.275:.145)}
    }
  }
  private timing(key:CuePress['key'],label:string,h:Hint,zone:[number,number]):CuePress{
    const where=clamp(h.progress)
    const delta=where<zone[0]?where-zone[0]:where>zone[1]?where-zone[1]:0
    return {key,label,where,zone,delta}
  }
  after(r:Run):DrillAction|undefined {
    if(r.fallState){
      if(!this.lost&&!this.demo){this.misses++;this.streak=0}
      this.lost=true
      return
    }
    if(this.lost)return 'again'
    if(!this.attempt)this.stats.record(r)
    const split=r.splits[0]
    if(!split)return
    if(!this.attempt){
      const time=split.time
      const route=(r.clearMega?'mega':'regular')+this.pace
      const prior=this.bests.get(route)
      if(!this.demo){
        this.streak++
        this.clears++
        if(!prior||prior>time)this.bests.set(route,time)
      }
      this.attempt={time,speed:this.pace,mega:r.clearMega,perfects:r.perfects,total:r.nActions,
        accuracy:r.nActions?Math.round(100*r.precision/r.nActions):0,
        presses:this.pressed,best:this.bests.get(route),streak:this.streak,detail:this.stats.report(this.scene.kind)}
    }
    const elapsed=r.reached?r.stageTime-BUZZER.hit:r.total-split.time
    if(elapsed>=(r.reached?1.84:this.demo?.55:.245))return this.demo?'loop':'clear'
  }
}
