import { logEdge,type Kind } from './courses'
import { STEP,type Run } from './Run'

export interface Insight {
  items:[string,string][]
  tip?:string
}

const sec=(f:number)=>(f*STEP).toFixed(2)+' s'
const percent=(f:number)=>Math.round(100*f)+'%'
const speed=(v:number)=>(v*3.6).toFixed(1)+' km/h'

/** Integrate only while the athlete is on the equipment. The approach,
 * flight and landing are timed separately by the regular split clock.
 * All measurements use 120 Hz course ticks, independent of display rate. */
export class DrillStats {
  private on=0
  private peak=0
  private lowest=Infinity
  private centered=0
  private lateral=0
  private grip=0
  private climb=0
  private drive=0
  private pulls=0
  private hits=0
  private atBand=0
  private lastRung=0
  private rungs=0
  private lastLift=0
  private intervals=0
  private spacing=0
  private pause=0
  private catches=0
  private pumped=0
  private tucked=0
  private downhill=0
  private engaged=false
  record(r:Run){
    const e=r.e
    if(r.status==='ground'&&(e.kind==='log'||e.kind==='hill')&&r.s>e.edge&&r.s<e.end){
      this.on++
      this.peak=Math.max(this.peak,r.speed)
      this.lowest=Math.min(this.lowest,r.speed)
      this.lateral=Math.max(this.lateral,Math.abs(r.x))
      if(Math.abs(r.x)<logEdge*.38)this.centered++
    }
    const m=r.mark
    if(!m||r.status!=='hold'){
      if(this.engaged&&r.pump.clean)this.pumped++
      this.engaged=false
      this.lastRung=this.lastLift=0
      return
    }
    if(!this.engaged)this.catches++
    this.engaged=true
    this.grip++
    this.peak=Math.max(this.peak,r.speed)
    if(m.hold==='chimney'){
      this.climb=r.raised
      this.pulls=r.climbBeat.pushes
      this.hits=r.climbBeat.accurate
    }else if(m.hold==='rope'){
      this.climb=r.raised
      if(r.ropeDrive>this.drive)this.pulls++
      this.drive=r.ropeDrive
      if(r.ropeReady)this.atBand++
    }else if(m.hold==='ladder'&&r.rung>this.lastRung){
      this.rungs++
      if(this.lastLift){
        this.intervals++
        const delay=r.frame-this.lastLift
        this.spacing+=delay
        this.pause=Math.max(this.pause,delay)
      }
      this.lastRung=r.rung;this.lastLift=r.frame
    }else if(m.hold==='glider'&&r.carriage.progress<.46){
      this.downhill++
      if(r.carriage.tuck>.5)this.tucked++
    }
  }
  report(kind:Kind):Insight|undefined {
    if(kind==='chimney'&&this.grip){
      return {items:[['Drives',String(this.pulls)],['On beat',String(this.hits)],['Climb rate',(this.climb/(this.grip*STEP)).toFixed(2)+' m/s']],
        tip:this.hits<10?'Jump once per pair of steps to push harder off the walls.':undefined}
    }
    if(kind==='rope'&&this.grip){
      const pace=this.climb/(this.grip*STEP)
      return {items:[['Power pulls',String(this.pulls)],['Climb rate',pace.toFixed(2)+' m/s'],['On gold',sec(this.atBand)]],
        tip:this.atBand*STEP>.55?'Jump as soon as your hands reach the gold band.':
          pace<1.38?'Keep running and tap jump at a steady rhythm to climb faster.':undefined}
    }
    if((kind==='ladder'||kind==='double')&&this.rungs){
      return {items:[['Rungs',String(this.rungs)],['Per step',sec(this.spacing/Math.max(1,this.intervals))],['On bar',sec(this.grip)]],
        tip:this.pause*STEP>.64?'Tap as the next rung lights to keep the bar moving.':undefined}
    }
    if(kind==='log'&&this.on){
      const p=this.centered/this.on
      return {items:[['In center',percent(p)],['Max drift',Math.round(100*this.lateral)+' cm'],['Crossing',sec(this.on)]],
        tip:p<.69?'Use short counter-steers before your boots drift off the line.':'You kept a steady line through the roll.'}
    }
    if(kind==='hill'&&this.on){
      return {items:[['Uphill low',speed(this.lowest)],['Peak speed',speed(this.peak)],['Crossing',sec(this.on)]],
        tip:'Burst just before the rollers to carry speed up the slope.'}
    }
    if(kind==='glider'&&this.downhill){
      const coverage=this.tucked/this.downhill
      return {items:[['In tuck',percent(coverage)],['Peak speed',speed(this.peak)],['On rail',sec(this.grip)]],
        tip:coverage<.65?'Tuck as you catch each bar, then extend for the jump.':undefined}
    }
    if(this.catches&&(kind==='bars'||kind==='rings'||kind==='wingnuts'||kind==='lanterns')){
      return {items:[['Power swings',this.pumped+'/'+this.catches],['Peak speed',speed(this.peak)],['On grip',sec(this.grip)]],
        tip:this.pumped<this.catches?'Hold slide as you catch. Let go of slide at the end of the cyan band.':undefined}
    }
  }
}
