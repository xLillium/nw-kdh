import { Run, STEP, neutral } from '../src/run/Run'
import { player,type Reaction } from '../tests/player'
import { mkdirSync,writeFileSync } from 'node:fs'

const label=process.argv[2]||'log'
const count=Number(process.argv[3]||80)
const out:Record<string,{success:number,rate:number,mean:number,tip:number,taps:number}>={}
const times=[.155,.2,.24,.28,.32,.38,.42]
for(const balance of ['keys','axis','alert','none'] as const){
  for(const time of times){
    let success=0,avg=0,peak=0,taps=0
    for(let i=0;i<count;i++){
      const opt:Reaction={balance,delay:time,seed:i*7853,jitter:.047,hz:[30,60,90,120][i%4]}
      const c=player(opt),r=new Run(0,'practice',1)
      // Vary the approach phase, forward speed and rate of correction.
      r.frame=Math.round(39.775*i/count/STEP)
      r.clock=r.frame*STEP
      r.flow=.14+.46*i/count
      let max=0,prev=0
      r.step({...neutral(),run:1})
      for(let f=0;f<650&&!r.fallState&&r.at===1;f++){
        const a=c(r)
        if(a.steer&&Math.sign(a.steer)!==Math.sign(prev))taps++
        prev=a.steer
        r.step(a)
        max=Math.max(max,Math.abs(r.x))
      }
      success+=+(r.at===2)
      if(r.at===2)avg+=max
      if(max>.67)peak++
    }
    out[balance+'-'+time]={success,rate:Math.round(100*success/count),mean:+(avg/Math.max(1,success)).toFixed(3),
      tip:Math.round(100*peak/count),taps:+(taps/count).toFixed(1)}
    if(balance==='none')break
  }
  console.log(balance.padEnd(6),' / successful crossings of '+count,times.map(t=>String(out[balance+'-'+t]?.success??'-').padStart(3)).join('  '))
}
mkdirSync('artifacts/reaction',{recursive:true})
writeFileSync('artifacts/reaction/'+label+'.json',JSON.stringify({count,times,out},null,2))
