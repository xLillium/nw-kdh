import type { ReplayCamera } from '../../src/run/replay'
import type { ScoreEvent } from '../../src/audio/Score'
import { Run } from '../../src/run/Run'
import { clamp } from '../../src/run/courses'
import { pace } from '../../tests/pacer'

/** One picture beat is exactly 25 samples of a 60 Hz replay. */
export const BPS=144/60
export const END=96
export const DURATION=END/BPS
export type Angle=ReplayCamera|'opening'|'sprint'|'water'|'wall'|'crane'|'summit'
export type Shot={
  at:number,stage:number,source:number,angle:Angle,rate:number,
  mega?:boolean
}
export const edit:Shot[]=[
  {at:0,stage:0,source:.105,angle:'opening',rate:.77},
  {at:2,stage:0,source:.747,angle:'sprint',rate:1},
  {at:4,stage:0,source:1.58,angle:'chase',rate:1},
  {at:10,stage:0,source:12.47,angle:'broadcast',rate:1},
  {at:14,stage:0,source:17.752,angle:'profile',rate:.96},
  {at:18,stage:0,source:22.043,angle:'chase',rate:1},
  {at:20,stage:1,source:1.85,angle:'water',rate:.924},
  {at:24,stage:1,source:14.854,angle:'broadcast',rate:.974},
  {at:30,stage:1,source:24.027,angle:'chase',rate:1},
  // Four bars at sunrise. Use the same director shots as the in-game replay.
  {at:36,stage:4,source:1.518,angle:'director',rate:1},
  {at:40,stage:4,source:6.784,angle:'director',rate:1},
  {at:43,stage:4,source:14.42,angle:'director',rate:.90},
  {at:46,stage:4,source:20.55,angle:'director',rate:1},
  {at:48,stage:4,source:24.11,angle:'director',rate:1},
  {at:52,stage:2,source:7.232,angle:'chase',rate:1},
  {at:58,stage:2,source:12.099,angle:'broadcast',rate:1},
  {at:61,stage:2,source:34.202,angle:'chase',rate:1},
  {at:64,stage:3,source:5.882,angle:'crane',rate:1},
  {at:66,stage:3,source:8.355,angle:'chase',rate:1},
  {at:68,stage:3,source:11.71,angle:'broadcast',rate:1},
  {at:71,stage:3,source:22.336,angle:'chase',rate:1},
  {at:73,stage:0,source:27.633333333,angle:'wall',rate:1,mega:true},
  {at:81,stage:0,source:30.966666667,angle:'chase',rate:1,mega:true},
  {at:89,stage:0,source:34.30,angle:'summit',rate:1,mega:true}
]
export function locate(beat:number) {
  let index=edit.length-1
  while(index>0&&edit[index].at>beat+1e-8)index--
  const shot=edit[index]
  const end=edit[index+1]?.at??END
  const p=clamp((beat-shot.at)/(end-shot.at))
  const source=shot.source+(beat-shot.at)/BPS*shot.rate
  return {index,shot,end,p,source}
}

/** Contacts and movement sounds are taken from the same judged tapes
 * as the shots. The band keeps playing through the cuts. */
export function soundtrack():ScoreEvent[]{
  const out:ScoreEvent[]=[
    [0,'volume',.94,.97,.85],[0,'scene','run',2],[0,'play','start',0,.82],
    [4/BPS,'play','go',0,.84],[20/BPS,'play','rail',-.3,.95],
    [36/BPS,'play','dash',-.34,.68],[52/BPS,'play','dash',.17,.82],
    [64/BPS,'play','rank',.11,.65],[73/BPS,'play','golden',0,.73],
    [82.79/BPS,'play','seal',0,.81],[88/BPS,'scene','finish',2],
    [88/BPS,'play','clear',0,.87],[(END-.3)/BPS,'volume',0,0,0]
  ]
  for(const [i,shot] of edit.entries()){
    const r=new Run(shot.stage)
    const end=edit[i+1]?.at??END
    const to=shot.source+(end-shot.at)/BPS*shot.rate
    const from=shot.at/BPS
    while(!r.hasEnded&&r.clock<=to){
      r.step(pace(r,0,false,false,shot.mega))
      if(r.clock>=shot.source-1e-6&&r.clock<to-1e-6){
        const t=from+(r.clock-shot.source)/shot.rate
        for(const sig of r.queue){
          if(sig.type==='golden'||sig.type==='rank'||sig.type==='checkpoint')continue
          out.push([t,'play',sig.type,clamp((sig.at.x-r.x*.73)*.21,-.57,.57),sig.amount])
        }
        // Open the additional music stems across the montage.
        if(r.frame%5===0)out.push([t,'update',clamp(.19+t/32),r.speed])
      }
      r.queue.length=0
    }
    if(r.falls)throw new Error('Unplanned miss at beat '+shot.at)
    if(i===edit.length-1&&!r.reached)throw new Error('Ending has no buzzer')
  }
  return out.sort((a,b)=>a[0]-b[0])
}
