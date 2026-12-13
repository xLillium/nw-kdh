/** Capture only the button transitions and judged results used by the
 * course previews. No race state or bone transforms are baked in. */
import { writeFileSync } from 'node:fs'
import { CIRCUITS } from '../src/run/courses'
import { Run } from '../src/run/Run'
import { Recorder,readTape } from '../src/run/records'
import { pace } from '../tests/pacer'

const output=[
  '// Exhibition inputs. Regenerate with scripts/preview-runs.ts.',
  "import type { Tape } from './records'",
  'export const previews:readonly Tape[]=[',
]
for(const c of CIRCUITS){
  const r=new Run(c.id),capture=new Recorder(r)
  let jump=-90,boost=-90,steer=0
  while(!r.hasEnded&&r.clock<200){
    const action=pace(r,0,true,true,true)
    if(r.e.kind==='log'){
      if(r.frame%15===0){
        const lean=r.x+.085*r.vx
        steer=lean>.135?-1:lean<-.135?1:0
      }
      action.steer=steer
    }
    if(r.frame-jump<18)action.jump=false
    if(r.frame-boost<24)action.boost=false
    if(action.jump)jump=r.frame
    if(action.boost)boost=r.frame
    capture.tick(action)
    r.queue.length=0
  }
  const tape=capture.finish()
  if(!r.reached||r.falls||!readTape(JSON.stringify(tape),c.id,'standard'))throw Error(c.name+' failed')
  output.push('  // '+c.name,'  '+JSON.stringify(tape)+',')
  console.log(c.name,tape.time.toFixed(2),tape.controls.length/2,'signals')
}
output.push(']','')
writeFileSync('src/run/previews.ts',output.join('\n'))
