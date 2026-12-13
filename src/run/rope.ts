import { clamp, smooth, type Mark } from './courses'

export const ROPE_LINKS=104
export const ROPE_RADIUS=.022
const height=4.166
type Push={clock:number,time:number,side?:number}

/** Press the rope away from the torso. At the top the moving end is held by
 * the overhead shackle. Below the hands a travelling wave moves toward the
 * tail. Each segment preserves its original length as it swings out. */
export class SummitLine {
  readonly x=new Float64Array(ROPE_LINKS+1)
  readonly y=new Float64Array(ROPE_LINKS+1)
  constructor(readonly mark:Mark){this.update(0)}
  get top(){return this.mark.y+this.mark.rise+height}
  get link(){return (this.mark.rise+height-.18)/ROPE_LINKS}
  update(clock:number,push?:Push) {
    const {x,y,top,link,mark}=this
    const age=push?Math.max(0,clock-push.clock-.057):0
    const height=push?mark.y+push.time+1.23:mark.y+mark.rise
    const side=push?.side||1
    x[0]=mark.x;y[0]=top
    for(let i=1;i<=ROPE_LINKS;i++){
      const rest=top-link*i
      const w=smooth((i*link)/(top-height))
      const t=Math.max(0,age-Math.max(0,height-rest-.961)*.081)
      const wave=(.483*Math.sin(t*7.83)*Math.exp(-1.5*t)
        +.203*Math.sin(t*1.63)*Math.exp(-.59*t))*smooth(t/.037)
      const dx=clamp(mark.x-side*w*wave-x[i-1],-link*.75,link*.75)
      x[i]=x[i-1]+dx
      y[i]=y[i-1]-Math.sqrt(link*link-dx*dx)
    }
  }
}

/** A quarter turn and a lateral push leave a corridor for the loose rope.
 * The upper body rocks back as both boots unlock before the jump. */
export function ropeLaunch(t:number,duration:number,distance:number) {
  const lag=.087,drive=.167
  const fire=Math.max(0,t-lag)
  const k=clamp(fire/drive)
  const run=(fire-drive*k*(1-.5*k))/(duration-lag-drive*.5)
  const retreat=smooth((t-.041)/.051)*(1-smooth((t-.112)/.161))
  return {advance:distance*run-.115*retreat,side:.353*smooth((t-.047)/.168)*(1-smooth((t/duration-.39)/.61))}
}
