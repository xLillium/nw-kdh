/** Inspect the actual tick numbers and world positions of a paced run. */
import { Run } from '../../src/run/Run'
import { pace } from '../../tests/pacer'
import { CIRCUITS } from '../../src/run/courses'

const params=new URLSearchParams(process.argv.slice(2).join('&'))
const stages=(params.get('stage')||CIRCUITS.map(c=>c.id).join(',')).split(',').map(Number)
const bias=+(params.get('bias')||0),mega=params.has('mega'),skip=params.has('skip'),pump=params.has('pump')
const detail=params.has('detail'),markers=params.has('signals')
for(const stage of stages){
  const r=new Run(stage)
  let last=''
  const dump=(description:string)=>{
    const coords=[r.x,r.y,r.s].map(p=>p.toFixed(2)).join(' ')
    console.log(r.clock.toFixed(3).padStart(6),String(r.frame).padStart(4),r.e.kind,description,coords)
  }
  console.log('—',stage,r.course.name)
  const inc=+(params.get('interval')||0)
  while(!r.hasEnded&&r.clock<200){
    r.step(pace(r,bias,skip,pump,mega))
    const key=[r.pose.action,detail?r.status:'',r.at,r.target].join(' ')
    if((inc>0?r.frame%inc===0:key!==last))dump(r.pose.action+(detail?' '+r.status+' '+r.target:''))
    if(markers)for(const e of r.queue)dump(e.type+' •')
    r.queue.length=0;last=key
  }
  dump(r.falls+' falls')
}
