import { Run, STEP, type Control } from '../src/run/Run'
import { clamp } from '../src/run/courses'
import { createSeededRandom } from '../src/utils/random'

/** Emulate one thumb reacting to a visible cue and the other making
 * delayed balance corrections. Never read geometry, pose or the solution
 * route to time a button. Sample the HUD once per display frame. */
export type Reaction={
  delay:number, jitter?:number, hz?:number, seed?:number, balance?:'keys'|'axis'|'none'|'alert',
  burst?:boolean, steerToNext?:number
}
export function player(opt:Reaction){
  const rnd=createSeededRandom(321+(opt.seed??0))
  const frameTime=1/(opt.hz||60)
  const delay=()=>Math.max(0,opt.delay+(rnd()*2-1)*(opt.jitter??0))
  let next=0,jumpAt=Infinity,slideAt=Infinity,slideUntil=-1,previousJump=-1
  let steer=0,boostAt=0,prompt=false,duck=false,last=-1,previous=0
  let counter=0
  const queue:{t:number,value:number}[]=[]
  return (r:Run)=>{
    const t=r.clock
    const c:Control={run:1,jump:false,steer,slide:t>=slideAt&&t<=slideUntil,boost:false}
    if(t+1e-8<next)return c
    next=(t-next>frameTime*2?t:next)+frameTime
    const h=r.timing
    const hot=h.key==='jump'&&h.hot
    if(hot&&!prompt)jumpAt=t+delay()
    if(hot&&t-previousJump>=.69&&jumpAt===Infinity)jumpAt=t+delay()
    if(!hot)jumpAt=Infinity
    if(hot&&t>=jumpAt&&t-previousJump>=.16){
      c.jump=true;previousJump=t;jumpAt=Infinity
    }
    prompt=hot
    const gate=h.key==='slide'&&h.hot
    if(gate&&!duck){slideAt=t+delay();slideUntil=Infinity}
    if(!gate&&duck)slideUntil=t+Math.min(.2,delay())
    c.slide=t>=slideAt&&t<=slideUntil
    duck=gate
    if(opt.burst&&t>boostAt&&h.key==='run'){
      boostAt=t+1.53;c.boost=true
    }
    if(opt.balance!=='none'&&h.key==='steer'){
      const x=(h.progress-.5)/.55
      const drift=last<0?0:(x-previous)/(t-last||STEP)
      if(!counter++||t>=last+.078){
        last=t;previous=x
        const projected=x+drift*.095
        const value=opt.balance==='axis'?clamp(-projected*1.72,-1,1):
          opt.balance==='alert'?!h.hot?0:-Math.sign(x):
          Math.abs(projected)<.156?0:-Math.sign(projected)
        queue.push({t:t+delay()*.73,value})
      }
      while(queue.length&&queue[0].t<=t+1e-6)steer=queue.shift()!.value
    }else{
      steer=0;last=-1;queue.length=0;counter=0
    }
    if(opt.steerToNext&&r.status==='air'&&r.flight&&!r.flight.free&&r.flight.entry){
      const offset=r.flight.to.x-r.x
      if(Math.abs(offset)>.55)steer=opt.steerToNext*Math.sign(offset)
    }
    c.steer=steer
    return c
  }
}

/** From a real checkpoint to the next safe landing or official buzzer. */
export function drill(stage:number,at:number,opt:Reaction){
  const r=new Run(stage,'practice',at),input=player(opt)
  let taps=0,window=0,shortest=100,launch=0
  for(let i=0;i<3600&&!r.fallState&&!r.hasEnded&&r.at===at;i++){
    const c=input(r),h=r.timing
    if(h.key==='jump'&&h.hot)window+=STEP
    if(c.jump){taps++;shortest=Math.min(shortest,window)}
    if(!h.hot)window=0
    r.step(c)
    if(r.flight&&r.flight.time===0)launch=Math.max(launch,r.flight.height)
    r.queue.length=0
  }
  return {cleared:r.at>at||r.reached,elapsed:r.elapsed,clock:r.clock,taps,at:r.target,
    label:r.reason||r.status,shortest,launch}
}
