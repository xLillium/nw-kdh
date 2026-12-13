import { Arena } from '../src/world/Arena'
import { Run, STEP } from '../src/run/Run'
import { BUZZER } from '../src/hero/climb'
import { MotionFrame } from '../src/render/MotionFrame'
import { pace } from './pacer'
import { edit,locate,BPS,DURATION,soundtrack } from '../scripts/film/edit'
import { titles } from '../scripts/film/titles'
import { camera,rig } from '../scripts/film/cameras'

const q=new URLSearchParams(location.search)
const screen=document.querySelector('canvas')!
const sheet=document.createElement('canvas')
const g=sheet.getContext('2d',{alpha:false})!
const [arena,print]=await Promise.all([Arena.load(screen,'high'),titles()])
sheet.width=screen.width;sheet.height=screen.height
const motion=new MotionFrame()
let race:Run,last=-1,previous=0
let currentStage=-1
let prevSource=0
const draw=async(f:number,fps:number)=>{
  const t=f/fps,b=t*BPS
  const {index,shot,p,source}=locate(b)
  const mode=rig(shot.angle)
  const changed=index!==last||source<prevSource
  const beat=()=>b+(race.clock-source)*BPS/shot.rate
  if(changed){
    last=index
    race=new Run(shot.stage)
    if(currentStage!==shot.stage){
      currentStage=shot.stage
      await arena.setCourse(race.course)
      sheet.width=screen.width;sheet.height=screen.height
    }
    motion.clear();arena.reset();arena.musicBeat=beat()
    arena.animate(race,0,mode)
    previous=0
  }
  const exact=source/STEP
  const tick=Math.max(0,Math.ceil(exact-1e-6))
  const advance=()=>{
    motion.capture(race)
    race.step(pace(race,0,false,false,shot.mega))
    for(const cue of race.queue)arena.signal(cue)
    race.queue.length=0
  }
  // Sample the simulation at its native 120 Hz, tick camera and hair
  // at the display cadence during pre-roll. Rendering every 60 Hz
  // frame or sampling cut boundaries follows the same pacing.
  while(tick-race.frame>2&&!race.hasEnded){
    advance()
    if(!race.hasEnded)advance()
    arena.musicBeat=beat()
    arena.animate(race,race.clock-previous,mode)
    previous=race.clock
  }
  while(race.frame<tick&&!race.hasEnded)advance()
  if(race.falls)throw new Error('Film pace missed '+race.eventName)
  const dt=Math.max(0,source-previous)
  const r=race.hasEnded?Object.create(race) as Run:motion.sample(race,exact-tick+1)
  if(race.hasEnded){
    r.clock=source
    r.stageTime=BUZZER.duration+Math.max(0,source-race.clock)
    r.pose={...race.pose,action:'finish',phase:1,time:r.stageTime-BUZZER.duration}
  }
  arena.musicBeat=b
  const lens=arena.animate(r,dt,mode)
  camera(arena,r,shot.angle,p)
  arena.paint(r,lens,true)
  previous=prevSource=source
  g.drawImage(screen,0,0,sheet.width,sheet.height)
  if(!q.has('plain'))print(g,b)
  const stats=arena.gfx.stats()
  if(stats.triangles<1000)throw new Error('Missing draw at '+f)
  return [f,index,shot.stage,r.frame,r.pose.action,+r.clock.toFixed(5),stats.calls,stats.triangles]
}

async function frame(f:number,fps:number,quality:number,png:boolean){
  await new Promise(requestAnimationFrame)
  const details=await draw(f,fps)
  const blob=await new Promise<Blob>((ok,no)=>sheet.toBlob(
    b=>b?ok(b):no(new Error('Failed to take frame '+f)),png?'image/png':'image/jpeg',quality))
  const saved=await fetch('/__reel/'+f,{method:'POST',body:blob})
  if(!saved.ok)throw new Error('Writing frame '+f+' failed')
  return details
}

const state=()=>({edit,duration:DURATION,events:soundtrack(),stats:arena.gfx.stats(),output:[sheet.width,sheet.height]})
Object.assign(window,{studio:{frame,state,dispose:()=>arena.dispose()}})
