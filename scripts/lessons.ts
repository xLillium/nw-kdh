/** Record the training hall demonstrations with real controls. Only the
 * input changes and measured clear times ship with the game. Regenerate
 * after course adjustments, then run tests/practice.spec.node.ts. */
import { writeFileSync } from 'node:fs'
import { Run } from '../src/run/Run'
import { CIRCUITS } from '../src/run/courses'
import { pace } from '../tests/pacer'

const alternatives:Record<string,string>={
  '0-wall':'Mega Wall',bridge:'Long jump',fishbone:'Double jump',rings:'Power swing',
  bars:'Power swing',lanterns:'Power swing',wingnuts:'Power swing',glider:'Tuck',
  stairs:'Power pulls',
}

const script:string[]=[
  '// Recorded in the same 120 Hz course as the player. See scripts/lessons.ts.',
  '// Pairs of absolute tick and gesture flags. Forward is held from the line.',
  'export type Demo={name:string,frames:number,inputs:number[]}',
  'export const demos:Demo[][][]=[',
]
for(const c of CIRCUITS){
  script.push('  [')
  for(const [at,e] of c.events.entries()){
    const alt=alternatives[c.id+'-'+e.kind]||alternatives[e.kind]
    script.push('    [ // '+e.name)
    for(const expert of alt?[false,true]:[false]){
      const r=new Run(c.id,'practice',at),changes:number[]=[]
      let current=-1,jump=-100,boost=-100,tilt=0
      while(!r.falls&&!r.splits.length&&r.frame<3600){
        const h=r.timing
        const action=pace(r,.01,expert,expert,expert)
        if(e.kind==='log'){
          // Give each counter-steer time to register in a human hand.
          if(r.frame%15===0){
            const lean=r.x+.085*r.vx
            tilt=lean>.135?-1:lean<-.135?1:0
          }
          action.steer=tilt
        }
        if(e.kind==='glider'&&!expert)action.slide=false
        if(h.key==='jump'&&h.label!=='Power pull'&&h.sweet&&h.hot&&!r.armed&&(!r.canFly||!expert)&&(!r.canSkip||!expert)){
          const centre=(h.sweet[0]+h.sweet[1])*.5
          if(h.progress>=centre)action.jump=true
        }
        if(r.frame-jump<18)action.jump=false
        if(r.frame-boost<24)action.boost=false
        if(action.jump)jump=r.frame
        if(action.boost)boost=r.frame
        const bits=+action.jump+2*(+action.slide)+4*(+action.boost)+(action.steer===-1?8:action.steer===1?16:0)
        if(bits!==current){changes.push(r.frame,bits);current=bits}
        r.step(action)
        r.queue.length=0
      }
      if(!r.splits.length)throw new Error(e.name+' at '+r.frame+' '+r.reason)
      const title=expert?alt:'Standard'
      script.push(`      {name:'${title}',frames:${r.frame},inputs:[${changes.join(',')}]},`)
      console.log(c.id,at,e.name,title,r.total.toFixed(2),r.perfects+'/'+r.nActions,changes.length/2)
    }
    script.push('    ],')
  }
  script.push('  ],')
}
script.push(']','')
writeFileSync('src/run/demos.ts',script.join('\n'))
