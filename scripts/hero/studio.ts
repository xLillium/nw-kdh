import * as T from 'three/webgpu'
import { Runner, type RunnerAction } from '../../src/hero/Runner'
import { BUZZER, buzzerTop, CLIMB, MANTLE } from '../../src/hero/climb'
import { SPIDER_WIDTH } from '../../src/hero/holds'
import { sample } from './scenarios'
import { neutral, Run, STEP, swingWindow } from '../../src/run/Run'
import { freeSwing, hillAt, isSpring, isSwing, RUSH_GATES, RUSH_PADS, SPRING_LENGTH, springReturn, springY, swingAt } from '../../src/run/courses'
import { BALL, BRIDGE, ballAt } from '../../src/run/bridge'
import { slideRoom } from '../../src/run/technique'
import { freeGlider } from '../../src/run/glider'
import { crossingPhase, wheelAngle, wheelPlane, WHEEL } from '../../src/run/wheels'
import { ledgeLevel, ledgeSide } from '../../src/run/cliff'
import { SummitLine } from '../../src/run/rope'
import { barOpening } from '../../src/run/belay'
import { BelayCurve } from '../../src/world/BelayLine'
import { pace } from '../../tests/pacer'
import { stillDeck } from '../../src/run/rail'
import { turnAngle } from '../../src/run/station'

const scale = location.search.includes('small=1') ? .5 : 1
const w = 394 * scale, h = 426 * scale
const renderer = new T.WebGPURenderer({
  antialias: true, forceWebGL: !location.search.includes('gpu=1'),
})
await renderer.init()
document.body.style.cssText = 'background:#080b16;margin:0'
renderer.toneMapping = T.ACESFilmicToneMapping
renderer.toneMappingExposure = 1
renderer.setSize(w, h)
document.body.appendChild(renderer.domElement)
const scene = new T.Scene()
scene.background = new T.Color(0x1e2947)
const camera = new T.PerspectiveCamera(27, w/h, .01, 70)
const runner = await Runner.load()
const ghost = runner.ghost()
const root = new T.Group()
scene.add(runner.root, ghost.root, root)
scene.add(new T.HemisphereLight(0xffeadb, 0x7d6caf, 1.4))
for (const [x, y, z, intensity, color] of [
  [-4, 6, 3.65, 2.3, 0xffeddb],
  [4.96, 2.36, 2.6, 1.6, 0x79cfff],
  [1.42, 2.7, -4.6, 2.2, 0xffe5c7],
  [-3.84, .9, -4.6, 1.6, 0xff7ac9],
]) {
  const light = new T.DirectionalLight(color, intensity)
  light.position.set(x, y, z)
  scene.add(light)
}
const unit = new T.BoxGeometry()
const pipe = new T.CylinderGeometry(1,1,1,48).rotateZ(Math.PI / 2)
const dome = new T.SphereGeometry(1,40,16,0,Math.PI*2,0,Math.PI/2)
const blue = new T.MeshStandardNodeMaterial({color:0x264373, roughness:.74})
const red = new T.MeshStandardNodeMaterial({color:0xff3852, roughness:.58})
const orange = new T.MeshStandardNodeMaterial({color:0xffba39, roughness:.34})
const glass = new T.MeshStandardNodeMaterial({color:0x61dfec, transparent:true, opacity:.21, depthWrite:false})
const wood = new T.MeshStandardNodeMaterial({color:0xeda856, roughness:.81})
function shape(mat:T.Material, x:number,y:number,z:number, sx:number,sy:number,sz:number, g:T.BufferGeometry=unit) {
  const o = new T.Mesh(g, mat)
  o.position.set(x,y,z)
  o.scale.set(sx,sy,sz)
  root.add(o)
  return o
}

function setup(action: RunnerAction, u: number, az: number, el: number, stage: number, dt: number) {
  const a = sample(action,u)
  const {x,y,s,yaw,p} = a
  root.clear()
  if (['idle','run','slide','balance','land','vault','jump','kick','dash','fall'].includes(action)) {
    shape(blue,0,-.074,-s,3,.148,11)
    for (let n=-5;n<=10;n++) shape(orange,0,-.011,-n,3,.023,.013)
  }
  if (action==='vault') shape(red,0,.365,0,2,.73,.46)
  if (action==='hang'||action==='salmon'||action==='grapple') shape(orange,0,1.76,-a.barS,1.65,.024,.024,pipe)
  if (action==='spider') for(const sign of [-1,1]) shape(glass,sign*(SPIDER_WIDTH/2+.033),.9,-s,.066,2.4,8)
  if (action==='ledge') {
    shape(glass,.29,.8,-s,.08,3,7)
    shape(red,.2025,1.698,-s,.095,.044,7)
  }
  if (action==='rope') shape(wood,0,1.2,0,7,.022,.022,pipe).rotation.z=Math.PI/2
  if (action==='wall') shape(glass,.667,.9,-s,.094,2.6,6)
  if (action==='mantle') {
    shape(blue,0,-1.345,-1.5,2,2.51,3)
    shape(blue,0,-.045,-1.5355,2,.09,2.929)
    shape(red,0,MANTLE.lipY,-MANTLE.lipS,2,MANTLE.lipR,MANTLE.lipR,pipe)
  }
  if (action==='climb'||action==='buzzer') {
    shape(blue,0,CLIMB.height-.605,-5.30,1.86,1.03,4.50)
    shape(blue,0,CLIMB.height-.045,-5.3355,1.86,.09,4.429)
    shape(red,0,CLIMB.lipY,-CLIMB.lipS,1.86,CLIMB.lipR,CLIMB.lipR,pipe)
    if (action==='buzzer'){
      const top=buzzerTop(u)-BUZZER.domeHeight
      shape(blue,BUZZER.x,CLIMB.height+.45,-BUZZER.s,.89,.158,.158,pipe).rotation.z=Math.PI/2
      shape(red,BUZZER.x,top,-BUZZER.s,BUZZER.dome,BUZZER.domeHeight,BUZZER.dome,dome)
    }
  }
  const athlete = stage===1?ghost:runner
  runner.root.visible = athlete===runner
  ghost.root.visible = athlete===ghost
  athlete.root.position.set(x,y,-s)
  athlete.root.rotation.y=yaw
  athlete.update(dt,p)
  const center = new T.Vector3(x, y+(action==='slide'?.62:action==='salmon'?1.0:.882), -s)
  if(action==='buzzer'&&u>.56&&u<.72)center.y+=.32
  if(p.action==='hang'||p.action==='grapple') center.lerp(new T.Vector3(0,1.76,0),.34)
  camera.position.setFromSphericalCoords(4.5, (90-el)*Math.PI/180, az*Math.PI/180).add(center)
  camera.lookAt(center)
  renderer.render(scene,camera)
}

async function grid(frames:[RunnerAction,number,number,number,number?][],cols=4){
  const sheet=document.createElement('canvas'), g=sheet.getContext('2d')!
  sheet.width=w*cols; sheet.height=h*Math.ceil(frames.length/cols)
  for(const [i,[action,t,yaw,pitch,stage]] of frames.entries()){
    // SkinningNode updates its bone palette once per animation frame.
    await new Promise<void>(resolve => requestAnimationFrame(() => resolve()))
    setup(action,t,yaw,pitch,stage??0,0)
    const x=(i%cols)*w, y=Math.floor(i/cols)*h
    g.drawImage(renderer.domElement,x,y)
    g.fillStyle='#070a19'
    g.fillRect(x,y,scale<1?94:146,scale<1?14:23)
    g.fillStyle='#d2f3ff';g.font=scale<1?'600 11px monospace':'600 15px monospace'
    g.fillText(action+' '+t.toFixed(3),x+6,y+(scale<1?11:17))
  }
  return sheet.toDataURL('image/jpeg',.95)
}
function dispose(){
  const a=runner.root.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh
  const b=ghost.root.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh
  if(a.geometry!==b.geometry||a.skeleton===b.skeleton||a.skeleton.bones[0]===b.skeleton.bones[0]
    ||a.material===b.material)throw Error('Incorrect sharing between athlete and personal best')
  let geometry=0,texture=0
  a.geometry.addEventListener('dispose',()=>geometry++)
  ;(a.material as T.MeshStandardNodeMaterial).map!.addEventListener('dispose',()=>texture++)
  runner.dispose()
  if(geometry||texture)throw Error('Shared resource disposed while still in use')
  setup('run',.15,115,9,1,0)
  ghost.dispose()
  if(geometry!==1||texture!==1)throw Error('Last reference failed to release shared resources')
  renderer.dispose()
}
async function portrait(){
  const sheet=document.createElement('canvas'), g=sheet.getContext('2d')!
  sheet.width=w*3; sheet.height=h
  for(const [i,az] of [155,-47,10].entries()){
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
    setup('idle',.53,az,8,0,0)
    const center=new T.Vector3(0,1.31,-.101)
    camera.position.setFromSphericalCoords(1.63,84*Math.PI/180,az*Math.PI/180).add(center)
    camera.lookAt(center)
    renderer.render(scene,camera)
    g.drawImage(renderer.domElement,i*w,0)
  }
  return sheet.toDataURL('image/jpeg',.98)
}
/** Measure the exact same class and skeleton as the visible athlete. */
function measure(action: RunnerAction, count: number) {
  const athlete=runner.ghost()
  const mesh=athlete.root.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh
  const bones=mesh.skeleton.bones
  const names=bones.map(b=>b.name.replace(/^mixamorig:?/,''))
  const out=new Float32Array(count*(bones.length*20+5))
  let k=0, last=0
  const start=performance.now()
  for(let i=0;i<count;i++){
    const u=i/(count-1)
    const {x,y,s,yaw,p}=sample(action,u)
    athlete.root.position.set(x,y,-s)
    athlete.root.rotation.y=yaw
    athlete.update(p.time-last,p)
    last=p.time
    out.set([u,p.time,x,y,s],k)
    k+=5
    for(const bone of bones){
      bone.matrixWorld.toArray(out,k)
      bone.quaternion.toArray(out,k+16)
      k+=20
    }
  }
  const ms=(performance.now()-start)/count
  athlete.dispose()
  const bytes=new Uint8Array(out.buffer)
  let raw=''
  for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return {names,count,ms,data:btoa(raw)}
}
/** Exercise the actual controller, including every crossfade and release,
 * at a selectable render rate. Read back the live skeleton in chunks. */
let racePalette = new Uint8Array()
/** Short presses and re-presses while the previous slide is still blending.
 * The last block deliberately changes slope during the drop. */
function reversals(run: Run, index: number, dt: number) {
  const t = index*dt
  const block = Math.floor(t/2.5)
  const cycle = t - block*2.5
  const p = run.pose
  const slide = [[.14,.16],[.27,.35],[.40,.61],[.64,.73],[.78,1.12],[1.24,1.32],[1.67,1.72],[1.89,2.1]]
    .some(([a,b])=>cycle>=a&&cycle<b)
  const action = slide?'slide':'run'
  p.time = action===p.action?p.time+dt:0
  p.action = action
  p.speed = block<2?10.3:13.6
  p.grounded = true
  p.steer = Math.sin(t*8)
  p.slope = block===2?.355:block===3?-.355:block===4?.355*Math.sin(cycle*9):0
  run.yaw = -.33*p.steer
  run.s += p.speed*dt
  p.phase = (p.phase+dt*p.speed/(1.3+p.speed*.066))%1
}
function race(id: number, interval: number, bias: number, focus = '') {
  const athlete=runner.ghost()
  const mesh=athlete.root.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh
  const bones=mesh.skeleton.bones
  const names=bones.map(b=>b.name.replace(/^mixamorig:?/,''))
  // Capture 3 is the historic floor stress test. Capture 4 covers
  // the loaded 25 m tower, which is circuit 3 in the actual game.
  const run=new Run(id===3?0:id>=4?id-1:id,'elimination')
  const cordMark=run.course.events.find(e=>e.kind==='rope')?.targets[0]
  const cord=cordMark?new SummitLine(cordMark):undefined
  const hoist=run.course.vertical?new BelayCurve():undefined
  const out=new Float32Array(12000*(bones.length*20+5))
  const frames=[]
  const dt=STEP*interval
  const drop=focus.startsWith('belay')?Number(focus.slice(5)):-1
  let k=0, ms=0, updates=0
  while(!run.hasEnded&&frames.length<12000){
    if(id===3){
      if(frames.length*dt>=12.5)break
      reversals(run,frames.length,dt)
    }else{
      for(let i=0;i<interval;i++){
        const gates=focus.startsWith('gate')
        const testPad=focus==='spring'&&run.status==='ground'&&isSpring(run.e)
        const fixture=focus.startsWith('mount')
        const crossing=focus.startsWith('bridge')
        const mega=focus.startsWith('mega')
        const c=pace(run,focus==='spring'?testPad?bias:0:fixture||gates||mega||crossing||focus.startsWith('glider')||focus.startsWith('wheel')?0:bias,
          false,focus==='expressPower'||focus==='peelPower',mega&&run.timeInSection>=bias)
        if(focus==='megaMiss'&&run.wallPrompt)c.jump=false
        if(focus==='shaftWalk'&&run.pose.action==='chimney')c.jump=run.climbBeat.peak
        if(focus==='shaftDrift'&&run.status==='air')c.steer=Math.sign(bias)
        if(run.at===drop&&run.status==='hold'&&run.holdTime>=2.74+bias*1.6){
          c.jump=false;c.run=0
        }
        if(crossing&&run.e.kind==='bridge'){
          const d=-run.distance
          const fly=focus.startsWith('bridgeFly')
          c.jump=!fly&&d>=BRIDGE.open+Math.abs(bias)*(BRIDGE.close-BRIDGE.open-.104)
          c.boost=fly&&run.skipOpen&&d>=BRIDGE.longStart+(BRIDGE.longEnd-BRIDGE.longStart-.106)*Math.abs(bias)
          if(focus.endsWith('Lane'))c.steer=d>.027&&d<1.38?Math.sign(bias)*.91:0
          if(focus.endsWith('Fast'))c.boost=d<-2.25&&d>-4.55
          if(focus.endsWith('Slow'))c.run=.61
        }
        if(fixture&&run.status==='hold'&&run.mark){
          const m=run.mark
          if(isSwing(m)){
            const [a,b]=swingWindow(m)
            const beat=swingAt(m,run.swingTime+STEP*run.pump.rate)
            if(focus==='mountPump')c.slide=beat.progress<.194
            if(focus==='mountCurl')c.slide=true
            c.jump=beat.progress>=a&&(beat.progress>=a+(b-a)*bias||beat.progress+STEP*run.pump.rate/beat.period>b)
          }
          if(m.hold==='ladder'&&run.rung===m.rise)c.jump=run.pull<=.077*(1-bias)
          if(m.hold==='rope'&&run.raised>=m.rise-.68){
            c.jump=run.raised>=m.rise-.68*(1-Math.abs(bias))-.00001
            if(c.jump&&focus==='mountRope')c.steer=Math.sign(bias)
          }
        }
        if(focus.startsWith('wheelSkip')&&run.mark?.hold==='post'&&run.status==='hold'&&
          run.target>=(focus.endsWith('Odd')?1:0)&&run.e.targets[run.target+2]?.hold==='post'){
          const phase=crossingPhase(run.mark,run.next,run.clock)
          c.jump=false
          c.boost=run.skipOpen&&phase>=bias&&phase<bias+.008
        }
        if(focus==='wheel'&&run.mark?.hold==='post'&&run.status==='hold'){
          const phase=crossingPhase(run.mark,run.next,run.clock)
          c.jump=phase>=bias&&phase<bias+.008
        }
        if(focus.startsWith('glider')&&run.mark?.hold==='glider'&&run.status==='hold'){
          c.jump=run.carriage.progress>Math.max(run.timing.range![0],Math.abs(bias))
          if(bias<0)c.slide=false
        }
        if(gates && run.e.kind==='rush'){
          const d=run.s-run.e.edge
          const distance=RUSH_GATES.find(g=>d<g+.955)
          if(focus==='gateFast')c.boost=!!distance&&distance-d<6.45&&d<distance
          if(focus==='gateSlow')c.run=.54
          c.slide=!!distance&&distance-d<=slideRoom(run.speed)+bias
        }
        run.step(c)
        run.queue.length=0
      }
    }
    if(run.falls&&focus!=='megaMiss'&&drop===-1)throw Error('Controller fell at '+run.e.name+' / '+run.reason)
    const {x,y,s,yaw,pose:p}=run
    athlete.root.position.set(x,y,-s)
    athlete.root.rotation.y=yaw
    const start=performance.now()
    athlete.update(dt,p)
    ms+=performance.now()-start
    updates++
    const m=run.mark
    const outgoing=m&&run.status==='air'&&!run.flight?.carry&&
      (m.hold==='rope'?run.flight!.time<.405:p.action==='jump'&&p.time<.234)
    const subject=outgoing||run.status==='hold'||run.belay||run.flight?.carry?m:run.status==='air'&&p.action==='fall'?run.next:undefined
    const mount=subject&&(isSwing(subject)||subject.hold==='ladder'||subject.hold==='rope')?subject:undefined
    if(focus){
      const near=p.reach&&['bar','rope'].includes(p.reach)&&p.action==='fall'
      const contact=p.grips&&p.time<dt*1.1&&['hang','grapple','rope'].includes(p.action)
      const gate=run.e.kind==='rush'&&p.action!=='vault'
      const release=run.mark?.hold==='glider'&&run.status==='air'&&p.action==='jump'&&p.time<.205
      const onBed=isSpring(run.e)&&run.s>run.e.edge-SPRING_LENGTH-1&&
        (run.status==='ground'||run.flight?.entry||run.status==='hold'&&run.target===0&&run.holdTime<dt*1.1)
      if(!(focus==='shutters'?run.e.kind==='shutters'&&run.status==='ground':
        focus.startsWith('peel')?run.course.site===3&&(run.pose.peelFrom||run.pose.action==='brachiate'&&run.pose.time>1.92||
        run.pose.action==='fall'&&run.pose.reach==='board'):
        focus.startsWith('express')?run.course.site===3&&run.at>0:
        focus==='mountRope'?mount?.hold==='rope'&&(outgoing||run.raised>=mount.rise-.759):
        focus==='mountExit'?mount&&outgoing:focus.startsWith('mount')?mount:
        focus==='grasp'?near||contact:focus==='glider'?run.e.kind==='glider':focus==='gliderExit'?release:
        focus==='spring'?onBed:focus.startsWith('wheel')?run.e.kind==='fishbone':
        focus==='cliff'?run.e.kind==='dimension'||run.e.kind==='ledge':
        focus.startsWith('bridge')?run.e.kind==='bridge':
        drop!==-1?run.belay||run.at===drop&&run.status==='hold'&&run.grip<.04:
        focus==='shaftDrift'?run.course.vertical&&run.status==='air':
        focus.startsWith('shaft')?run.e.kind==='chimney'||run.e.kind==='ladder'&&y<9:
        focus.startsWith('mega')?run.e.kind==='wall':gate))continue
    }
    out.set([p.phase,p.time,x,y,s],k)
    k+=5
    for(const bone of bones){
      bone.matrixWorld.toArray(out,k)
      bone.quaternion.toArray(out,k+16)
      k+=20
    }
    const spent=run.mark?.hold==='glider'&&run.status==='air'
      ?freeGlider(run.mark,run.clock,run.releases.get(run.mark)):undefined
    const f=run.flight
    const bed=!isSpring(run.e)?undefined:run.status==='ground'?springY(run.e.edge-run.s,run.x):
      f?.entry&&!f.free?springReturn(springY(run.e.edge-f.from.s,f.from.x),f.time):0
    if(!out.subarray(k-5-bones.length*20,k).every(Number.isFinite)){
      throw new Error('Invalid pose at '+run.e.name+' / '+run.clock)
    }
    const arms=run.e.kind==='fishbone'?run.e.targets.slice(0,-1).map((mark,i)=>({
      plane:wheelPlane(mark,run.e.targets[i+1]),angle:wheelAngle(mark,run.clock),
      height:run.e.y+WHEEL.axis,radius:WHEEL.radius,length:WHEEL.length,
    })).filter(arm=>Math.abs(s-arm.plane)<1.9):undefined
    const ledges=run.e.kind==='dimension'||run.e.kind==='ledge'?run.e.targets.slice(0,-1).map((mark,i)=>({
      x:mark.x,y:ledgeLevel(mark,run.clock)+1.72,l:mark.s-.53,h:mark.s+mark.span+.53,
      axis:ledgeSide(mark),i,overhead:run.e.kind==='dimension',
    })).filter(m=>s>=m.l-1.42&&s<m.h+1.42):undefined
    const fixture=mount&&(focus.startsWith('mount')||run.course.vertical)?{
      type:mount.hold,
      phase:outgoing?'release':run.status==='hold'?'load':run.flight?.carry?'carry':'catch',
      ...(isSwing(mount)?outgoing?freeSwing(mount,run.clock,run.releases.get(mount)):
        swingAt(mount,run.status==='hold'?run.swingTime:0):{
          gripX:mount.x,gripY:mount.y+1.76+(mount===run.mark?run.barLift:0),gripS:mount.s,a:0,
        }),
    }:undefined
    if(fixture&&p.grips?.left&&p.grips.right&&fixture.type!=='rope'){
      fixture.gripS=-p.grips.left.z;fixture.gripY=p.grips.left.y
      fixture.gripX=(p.grips.left.x+p.grips.right.x)*.5
    }
    if(cord&&outgoing&&m.hold==='rope')cord.update(run.clock,run.releases.get(m))
    const rope=cord&&outgoing&&m.hold==='rope'?{x:[...cord.x],y:[...cord.y],s:m.s}:undefined
    const bridge=run.e.kind==='bridge'?Array.from({length:BALL.count},(_,i)=>{
      const {d,y}=ballAt(i,run.clock,run.bridge.hits[i])
      return {s:run.e.edge+d,y:run.e.y+y,r:BALL.radius}
    }):undefined
    const active=run.at===1&&run.status==='hold'&&p.grips?.left
    const bar=run.course.vertical?run.course.events[1].targets[0]:undefined
    const tether=hoist&&bar&&hoist.update(run,athlete)?{
      line:hoist.path.map(({x,y,z},j)=>[x,y,z,hoist.radii[j]]),
      y:active?active.y:bar.y+1.76+(run.at===0?0:run.at===2?7.05:run.barLift),
      s:active?-active.z:bar.s,
      opening:barOpening(run.at>1?1:run.at===1&&run.status==='air'?run.flight?.time||0:0)
    }:undefined
    const express=run.course.site===3?run.e.targets.slice(0,-1).map((mark,i)=>{
      const d=run.rides.get(mark)
      if(mark.hold==='tank')return d?.barrel(run.clock)??mark
      if(mark.hold==='pipe')return d?.pipe(run.clock)??0
      if(mark.hold==='board')return d?.board(run.clock)??stillDeck
      if(mark.hold==='gate')return run.shutters[i]?.height(run.clock)??0
      return null
    }):undefined
    const turn=run.e.kind==='turnstiles'?[0,1,2,3].map(i=>turnAngle(i,run.clock)):undefined
    frames.push({ ...p, yaw, tick:run.frame, n:run.at, target:run.target,spent,bed,arms,ledges,fixture,rope,bridgeBodies:bridge,tether,express,turn,
      mega:run.mega?run.summitHeight-run.e.y:undefined })
  }
  athlete.dispose()
  racePalette=new Uint8Array(out.buffer,0,k*4)
  return { names, frames, dt, ms:ms/updates, events:run.course.events,
    podium:run.podium, bytes:racePalette.length }
}
function readPalette(offset:number, length:number) {
  const bytes=racePalette.subarray(offset,offset+length)
  let raw=''
  for(let i=0;i<bytes.length;i+=32768)raw+=String.fromCharCode(...bytes.subarray(i,i+32768))
  return btoa(raw)
}
/** Real-time controller output, sampled at the indicated 60 Hz frames.
 * The simple test rigging keeps occlusion and support errors legible. */
async function sequence(id: number, start: number, stride: number, az: number, count=16) {
  const run=id===4?new Run(0,'standard'):new Run(id>4?id-1:id,'elimination')
  const sheet=document.createElement('canvas'), g=sheet.getContext('2d')!
  const cols=4
  sheet.width=w*cols; sheet.height=h*Math.ceil(count/cols)
  ghost.root.visible=false
  runner.root.visible=true
  for(let i=0;i<start+stride*(count-1)+1;i++){
    for(let n=0;n<2;n++){
      run.step(id===4?{...neutral(),run:1}:pace(run))
      run.queue.length=0
    }
    const {x,y,s,yaw,pose:p,e}=run
    runner.root.position.set(x,y,-s);runner.root.rotation.y=yaw
    runner.update(i?STEP*2:0,p)
    if(i<start||(i-start)%stride!==0)continue
    root.clear()
    if(id===4)shape(glass,0,e.y-1.45,-s,10,.06,8)
    if(e.kind==='hill'&&s>e.edge-1.8){
      for(let j=0;j<16;j++){
        const d=(j+.5)*1.1
        shape(j%2?red:blue,0,e.y+hillAt(d)-.55,-e.edge-d,4.78,.553,.553,pipe)
      }
      shape(blue,0,e.y-.09,-e.edge+1.5,4.78,.18,3)
      shape(blue,0,e.top-.09,-e.end-1.5,4.78,.18,3)
    }else if(p.grounded||e.kind==='rush'||p.action==='vault'){
      const deck=e.kind==='rush'?e.y:y
      const plate=shape(blue,x,deck-.073,-s,3,.146,13)
      plate.rotation.x=Math.atan(p.slope)
      plate.rotation.z=Math.atan(p.bank??0)
      for(let d=Math.floor(s)-4;d<s+6;d++)shape(orange,x,deck-.011+(d-s)*p.slope,-d,3,.023,.013)
        .rotation.z=plate.rotation.z
    }
    if(e.kind==='rush'){
      for(const d of RUSH_PADS)shape(red,0,e.y+.365,-e.edge-d,2,.73,.46)
      for(const d of RUSH_GATES)shape(red,0,e.y+1.23,-e.edge-d,2.4,.16,.18)
    }
    if(e.kind==='jumpHang'){
      shape(blue,0,e.top-1.345,-e.end-1.5,2,2.51,3)
      shape(blue,0,e.top-.045,-e.end-1.5355,2,.09,2.929)
      shape(red,0,e.top+MANTLE.lipY,-e.end-MANTLE.lipS,2,MANTLE.lipR,MANTLE.lipR,pipe)
    }
    const hold=run.status==='hold'?run.mark:run.next
    if(hold){
      if(isSwing(hold)){
        const q=swingAt(hold,run.status==='hold'?run.swingTime:0)
        shape(orange,q.gripX,q.gripY,-q.gripS,1.3,.024,.024,pipe)
      }else if(hold.hold==='ladder'){
        shape(orange,hold.x,hold.y+1.76+run.barLift,p.grips?.left?.z??-hold.s,1.3,.024,.024,pipe)
      }else if(hold.hold==='ledge'){
        for(const m of e.targets.slice(0,-1)){
          const plane=ledgeSide(m),h=ledgeLevel(m,run.clock)+1.72,raised=e.kind==='dimension'
          shape(glass,m.x+plane*.29,h+(raised?.21:-.92),-m.s-m.span/2,.08,raised?.49:3,m.span+1.06)
          shape(red,m.x+plane*.2025,h-.022,-m.s-m.span/2,.095,.044,m.span+1.06)
        }
      }else if(hold.hold==='spider'){
        for(const sign of [-1,1])shape(glass,hold.x+sign*(SPIDER_WIDTH/2+.033),hold.y+.9,
          -hold.s-hold.span/2,.066,2.4,hold.span+.81)
      }else if(hold.hold==='side'){
        shape(glass,hold.x+.667*hold.seed,hold.y+.9,-hold.s-hold.span/2,.094,2.6,hold.span)
      }else if(hold.hold==='rope'){
        shape(wood,hold.x,hold.y+5,-hold.s,14,.022,.022,pipe).rotation.z=Math.PI/2
      }
    }
    const center=new T.Vector3(x,y+.882,-s)
    if(p.reach==='bar'&&p.catchAngle){
      center.z+=.856*Math.sin(p.catchAngle)
    }
    if((p.action==='grapple'||p.action==='hang')&&p.grips?.left){
      const m=p.grips.left
      center.lerp(new T.Vector3(x,m.y,m.z),.27)
    }
    camera.position.setFromSphericalCoords(4.85,83*Math.PI/180,az*Math.PI/180).add(center)
    camera.lookAt(center)
    await new Promise<void>(resolve=>requestAnimationFrame(()=>resolve()))
    renderer.render(scene,camera)
    const k=(i-start)/stride,tx=(k%cols)*w,ty=Math.floor(k/cols)*h
    g.drawImage(renderer.domElement,tx,ty)
    g.fillStyle='#070a19';g.fillRect(tx,ty,scale<1?94:146,scale<1?14:23)
    g.fillStyle='#d2f3ff';g.font=scale<1?'600 11px monospace':'600 15px monospace'
    g.fillText(p.action+' '+i,tx+6,ty+(scale<1?11:17))
  }
  return sheet.toDataURL('image/jpeg',.95)
}
Object.assign(window, {grid, portrait, measure, race, readPalette, sequence, dispose, backend:renderer.backend.constructor.name})
