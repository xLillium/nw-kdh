import { Arena } from '../src/world/Arena'
import { Run, STEP } from '../src/run/Run'
import { pace } from './pacer'
import type { Quality } from '../src/render/Optics'
import type { ReplayCamera as CameraMode } from '../src/render/Telecast'
const q=new URLSearchParams(location.search)
let mode:CameraMode=q.get('camera') as CameraMode || 'chase'
const canvas=document.querySelector('canvas')!
const stage=Number(q.get('stage')||0)
const bias=Number(q.get('bias')||0)
const skip=q.get('skip')==='1'
const pump=q.get('pump')==='1'
const mega=q.get('mega')==='1'
const eye=q.get('eye')?.split(',').map(Number)
const stall=q.has('stall')?Number(q.get('stall')):-1
let r=new Run(stage)
let ready:()=>void=()=>{}
if(q.has('capture')){
  const initialized=new Promise<void>(resolve=>{ready=resolve})
  const shots:Record<string,number>={'active-play':1.754,'fan-dance':3.436,'balance-tank':8.463,
    'devil-steps':12.36,'line-seven':24.513,'unstable-bridge':29.77,'wall-lift':39.94}
  let paused=true,rendering=false
  const render=()=>{
    frame(paused?0:2)
    requestAnimationFrame(render)
  }
  Object.assign(window,{__THREE_GAME_TEST_HOOKS__:{
    setPausedForScreenshot(value:boolean){paused=value},
    async setState(state:string){
      if(!Object.hasOwn(shots,state)||stage!==4&&state!=='active-play')throw new Error('Unknown shot '+state)
      await initialized
      const sample=seek(shots[state])
      if(sample.status==='ready'||r.hasEnded||r.falls)throw new Error('Failed to reach '+state)
      if(!rendering){rendering=true;requestAnimationFrame(render)}
      return {state}
    },
  }})
}
const arena=await Arena.load(canvas,q.get('q') as Quality||'auto')
await arena.setCourse(r.course)
const obs=()=>{
  const {s,x,y,clock,status,at,pose}=r
  return {s,x,y,clock,status,at,action:pose.action,phase:pose.phase,flow:pose.flow,take:arena.director.take,...arena.gfx.stats()}
}
function frame(n:number,draw=true) {
  for(let i=0;i<n;i++){
    const c=pace(r,bias,skip,pump,mega)
    if(r.at===stall&&r.status==='hold'&&!r.falls&&r.holdTime>=2.74+bias*1.6){c.run=0;c.jump=false}
    if(r.wallPrompt&&q.get('peel')==='1')c.jump=false
    r.step(c)
  }
  for(const a of r.queue)arena.signal(a)
  r.queue.length=0
  const lens=arena.animate(r,n*STEP,mode)
  if(draw&&eye){
    const [x,y,s,tx,ty,ts,fov]=eye
    const cam=arena.gfx.camera
    cam.clearViewOffset()
    cam.position.set(x,y,-s)
    cam.up.set(0,1,0)
    cam.lookAt(tx,ty,-ts)
    cam.fov=fov
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    arena.gfx.focus.subject.set(tx,ty,-ts)
  }
  if(draw)arena.paint(r,lens,!!eye)
}
function seek(t:number){
  if(t<r.clock){r=new Run(stage);arena.reset();frame(0,false)}
  const steps=Math.round(t/STEP)
  while(steps-r.frame>2&&!r.hasEnded)frame(2,false)
  const coda=q.has('podium')
  frame(Math.max(0,Math.min(steps-r.frame,2)),!coda)
  if(coda){
    if(r.status==='done'&&t>=r.clock){
      arena.rig.reset()
      arena.podium(r,t-r.clock,0,mode==='director'?'broadcast':mode)
    }
    else arena.draw(r,0,mode)
  }
  return obs()
}
const clips=async (n:number)=>{
  const frames=[]
  for(let i=0;i<n;i++){
    const t=performance.now()
    frame(2);await new Promise(requestAnimationFrame)
    frames.push(performance.now()-t)
  }
  return {frames,obs:obs()}
}
window.addEventListener('resize',()=>{arena.gfx.resize();frame(0)})
arena.draw(r,0,mode)
Object.assign(window,{lab:{arena,seek,obs,clips,mode:(m:CameraMode)=>mode=m,frame,get run(){return r}},
  __THREE_GAME_DIAGNOSTICS__:{get renderer(){return arena.gfx.stats()},get state(){return obs()}}})
ready()
