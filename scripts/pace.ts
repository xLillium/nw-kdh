import { mkdirSync,writeFileSync } from 'node:fs'
import { Run, STEP } from '../src/run/Run'
import { COURSES } from '../src/run/courses'
import { pace } from '../tests/pacer'
import { player } from '../tests/player'

const name=process.argv[2]||'pace'
const count=Number(process.argv[3]||24)
const results=[]
for(const c of COURSES){
  const events=c.events.map(e=>({name:e.name,actions:[] as object[],start:-1,end:-1,sinceLaunch:0,finish:0}))
  for(const key of ['target','burst','early','last','smash','120','190','240','300','350','440','aim']){
    let complete=0,raw=0,clean=0,flow=0,quality=0,perfect=0,actions=0
    const reasons:Record<string,number>={}
    const n=['early','target','burst','last','smash'].includes(key)?1:count
    for(let i=0;i<n;i++){
      const r=new Run(c.id)
      const input=player({delay:key==='aim'?.235:Number(key)*.001,jitter:.054,seed:231*i+i,hz:[30,60,90,120][i%4],
        steerToNext:key==='aim'?.7:0})
      let lastMiss=0
      while(!r.hasEnded&&r.frame<18000){
        const h=r.timing,e=events[r.at]
        if(e.start===-1)e.start=r.total
        const a=n===1?pace(r):input(r)
        if(key==='early')a.jump=h.hot&&h.key==='jump'
        if(key==='last')a.jump=pace(r,-.6).jump
        if(key==='burst')a.boost=r.status==='ground'&&h.key==='run'&&r.speed>1
        if(key==='smash')a.jump=r.frame%24===0
        if(a.jump&&key==='target')e.actions.push({name:h.label,time:+r.elapsed.toFixed(3),depth:r.distance,
          hold:r.holdTime,perfect:h.perfect,section:r.e.name,target:r.target})
        r.step(a)
        if(r.falls>lastMiss){
          const reason=r.e.name+' / '+r.reason
          reasons[reason]=(reasons[reason]||0)+1
          lastMiss=r.falls
        }
        if(key==='target'){
          if(r.flight&&r.flight.time===0&&e.actions.length){
            Object.assign(e.actions.at(-1)!,{flight:r.flight.duration,height:r.flight.height,ds:r.flight.to.s-r.s,
              vx:r.vx,vy:r.vy,forward:r.speed,quality:r.flight.quality})
          }
          if(e!==events[r.at]||r.reached&&e.end===-1)e.end=r.total
        }
        r.queue.length=0
      }
      if(r.reached){
        complete++;raw+=r.resultTime;quality+=r.precision/r.nActions
        clean+=+(r.falls===0);flow+=r.flow
        perfect+=r.perfects;actions+=r.nActions
      }
    }
    const best=Math.max(1,complete)
    const common=Object.entries(reasons).sort((a,b)=>b[1]-a[1])
    const res={key,complete,n,clean,raw:+(raw/best).toFixed(3),quality:+(quality/best).toFixed(3),
      flow:+(flow/best).toFixed(2),perfect:+(perfect/best).toFixed(1),actions:+(actions/best).toFixed(1)}
    console.log(c.id,key.padEnd(7),(clean+'/'+n).padEnd(6),String(res.raw).padStart(6),'s',res.quality,'perfect',res.perfect,'/',res.actions,common[0]??'-')
    results.push({stage:c.id,...res,reasons,...(key==='target'?{events}:{})})
  }
}
mkdirSync('artifacts/reaction',{recursive:true})
writeFileSync('artifacts/reaction/'+name+'.json',JSON.stringify({name,count,step:STEP,results},null,2))
