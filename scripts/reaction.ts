import { mkdirSync,writeFileSync } from 'node:fs'
import { CIRCUITS } from '../src/run/courses'
import { drill,type Reaction } from '../tests/player'

const name=process.argv[2]||'readability'
const count=Number(process.argv[3]||20)
const root='artifacts/reaction'
mkdirSync(root,{recursive:true})
const speeds=[.12,.18,.23,.27,.32,.38,.46]
const specials:[string,Partial<Reaction>][]=[['thumb',{balance:'axis'}],['alert',{balance:'alert'}],['boost',{burst:true}],['aim',{steerToNext:.56}],['full',{steerToNext:1}]]
const presets:[string,Reaction][]=[
  ...speeds.map(d=>[String(Math.round(d*1000)),{delay:d}] as [string,Reaction]),
  ...specials.map(([k,o])=>[k,{delay:.23,...o}] as [string,Reaction]),
]
const reports=[]
console.log('Left columns measure reaction time in ms. Remaining columns use 230ms with named behaviour.')
console.log('Obstacle'.padEnd(23),...presets.map(([n])=>n.padStart(5)),'  common miss')
for(const course of CIRCUITS){
  if(process.argv[4]&&!process.argv[4].split(',').includes(String(course.id)))continue
  for(const e of course.events){
    if(process.argv[5]&&!process.argv[5].split(',').includes(String(e.index)))continue
    const row:{[k:string]:number}={}
    const reasons:Record<string,number>={}
    for(const [label,o] of presets){
      let successes=0
      for(let i=0;i<count;i++){
        const run=drill(course.id,e.index,{...o,jitter:.047,seed:i*1827+course.id*73+e.index,
          hz:[30,60,90,120][i%4]})
        if(run.cleared)successes++
        else{const key=run.label+' '+run.at;reasons[key]=(reasons[key]||0)+1}
      }
      row[label]=Math.round(successes*100/count)
    }
    const common=Object.entries(reasons).sort((a,b)=>b[1]-a[1])
    console.log((course.id+' '+e.name).padEnd(23),...presets.map(([n])=>String(row[n]).padStart(5)),common[0]?.[0]??'-')
    reports.push({course:course.id,event:e.name,row,reasons})
  }
}
writeFileSync(root+'/'+name+'.json',JSON.stringify({name,count,presets,reports},null,2))
