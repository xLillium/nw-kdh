import * as T from 'three/webgpu'
import { MeshBVH } from 'three-mesh-bvh'
import { CIRCUITS } from '../src/run/courses'
import { Run,STEP } from '../src/run/Run'
import type { Arena } from '../src/world/Arena'
import type { ReplayCamera as CameraMode } from '../src/render/Telecast'
import { pace } from './pacer'

type GeometryItem={name:string,mesh:T.Mesh,bvh:MeshBVH}
type Window={start:number,end:number,count:number,worst:number,tag:string,area:string,object:string}
type Sample={mode:CameraMode,aspect:number,hz:number,stage:number,bias:number,reduced:boolean,
  skip?:boolean,pump?:boolean,mega?:boolean,peel?:boolean,section?:string,window?:number}
const inverse=new T.Matrix4(),localRay=new T.Ray(),proj=new T.Vector3(),v=new T.Vector3()
const boneNames=['Head','Spine2','Hips','LeftFoot','RightFoot','LeftHand','RightHand']
const getBones=(arena:Arena)=>{
  const bones=new Map<string,T.Object3D>()
  arena.hero.root.traverse(b=>{
    const key=b.name.replace(/^mixamorig:?/,'')
    if(boneNames.includes(key))bones.set(key,b)
  })
  return boneNames.map(k=>bones.get(k)!)
}
function collect(arena:Arena,stage:number){
  const list:GeometryItem[]=[]
  for(const event of CIRCUITS[stage].events){
    const root=arena.gfx.scene.getObjectByName(event.name)
    if(!root)throw new Error('No geometry for '+event.name)
    root.traverse(o=>{
      if(!(o as T.Mesh).isMesh)return
      const mesh=o as T.Mesh
      const mat=mesh.material as T.Material
      if(mat.transparent||mat.alphaTest>.1||mat.depthWrite===false)return
      const geometry=mesh.geometry
      geometry.computeBoundingBox()
      list.push({name:mesh.name,mesh,bvh:new MeshBVH(geometry,{indirect:true,targetLeafSize:8})})
    })
  }
  return list
}
function near(inst:GeometryItem){
  let node:T.Object3D|null=inst.mesh
  while(node){
    if(!node.visible)return false
    node=node.parent
  }
  return true
}
function hit(meshes:GeometryItem[],eye:T.Vector3,point:T.Vector3){
  let best=point.distanceTo(eye)-.102
  let name=''
  for(const item of meshes) {
    inverse.copy(item.mesh.matrixWorld).invert()
    localRay.origin.copy(eye)
    localRay.direction.subVectors(point,eye).normalize()
    localRay.applyMatrix4(inverse)
    if(!localRay.intersectsBox(item.mesh.geometry.boundingBox!))continue
    const contact=item.bvh.raycastFirst(localRay,T.FrontSide,.054,best)
    if(contact&&contact.distance<best){best=contact.distance;name=item.name}
  }
  return name
}
const round=(t:number)=>+t.toFixed(3)
function view(arena:Arena,meshes:GeometryItem[],test:Sample){
  const {mode,aspect,stage,hz,bias,reduced}=test
  const bones=getBones(arena)
  const r=new Run(stage)
  const dt=1/hz
  const section=test.section?r.course.events.find(e=>e.kind===test.section):null
  const camera=arena.gfx.camera
  camera.aspect=aspect;camera.updateProjectionMatrix()
  arena.reset()
  const areas:Window[]=[],flags=new Map<string,Window>()
  const maxNdc:number[]=[0,0,0,0,0,0,0]
  const minNdc:number[]=[1,1,1,1,1,1,1]
  let frames=0,bad=0,hidden=0,clip=0,privateFrames=0
  let scenicFrames=0,closeFrames=0,lastShot=''
  const framing:Record<string,{num:number,height:number,foot:number,covered:number}>={}
  let lastX=0,lastY=0,maxTravel=0,slip=0
  const note=(tag:string,amount:number,object:string)=>{
    const prior=flags.get(tag)
    if(prior&&r.clock-prior.end<=dt*2.7&&r.e.name===prior.area){
      prior.end=round(r.clock);prior.count++
      if(amount>prior.worst){prior.worst=amount;prior.object=object}
    }else{
      const data={tag,start:round(r.clock),end:round(r.clock),count:1,worst:amount,area:r.e.name,object}
      areas.push(data);flags.set(tag,data)
    }
  }
  let total=0
  while(!r.hasEnded&&r.clock<160){
    const target=Math.round(++total*dt/STEP)
    while(r.frame<target&&!r.hasEnded){
      const c=pace(r,bias,test.skip,test.pump,test.mega)
      if(r.wallPrompt&&test.peel)c.jump=false
      if(r.mark?.hold==='post'&&r.status==='hold'&&test.window){
        const u=r.timing.progress
        const press=u>=test.window&&u<test.window+.009
        c.boost=!!test.skip&&r.canSkip&&press
        c.jump=(!test.skip||!r.canSkip)&&press
      }
      r.step(c)
    }
    if(section&&r.s<section.start-5){r.queue.length=0;continue}
    if(section&&r.s>section.end+12.94)break
    for(const sig of r.queue)arena.signal(sig)
    r.queue.length=0
    arena.animate(r,dt,mode,reduced)
    const shot=arena.director.take
    // The opening crane shows the tower. The leading close-up is
    // shoulders-up until the dolly reaches its full extension.
    const sky=shot==='0-tower'
    const face=shot==='0-lead'
    if(sky)scenicFrames++
    if(face)closeFrames++
    const active=meshes.filter(near)
    for(const item of active)item.mesh.updateWorldMatrix(true,false)
    arena.hero.root.updateMatrixWorld(true)
    const cast:string[]=[]
    let blocks=0,outside=false,occluded=false,cropped=false
    const eye=camera.position
    let head=0,foot=0,tipCovered=false
    for(let i=0;i<bones.length;i++){
      const point=v.setFromMatrixPosition(bones[i].matrixWorld)
      if(i===0)point.y+=.094
      const p=proj.copy(point).project(camera)
      const u=.5+p.x/2,w=.5-p.y/2
      if(i===0)head=w
      if(i===3||i===4){
        foot=Math.max(foot,w)
        if(!r.isFinish&&r.timing.key!=='none'&&w>(aspect<.9?.725:.815)&&Math.abs(.5-u)<(aspect<.9?.247:.099))tipCovered=true
      }
      maxNdc[i]=Math.max(maxNdc[i],round(w));minNdc[i]=Math.min(minNdc[i],round(w))
      if(i===1){
        const dist=Math.hypot((u-lastX)*aspect,w-lastY)
        if(frames>0&&r.status!=='buzzer'&&!sky&&lastShot===shot&&dist>maxTravel){
          maxTravel=dist;slip=round(r.clock)
        }
        lastX=u;lastY=w
      }
      if(i<=2&&!sky&&(!face||i!==2)) {
        const obstruction=hit(active,eye,point)
        if(obstruction){
          cast.push(boneNames[i]+':'+obstruction)
          blocks++
        }
        if(u<.015||u>.985||w<.024||w>.985||p.z>1||p.z<-1)outside=true
        if(!r.isFinish&&r.timing.key!=='none'&&w>(aspect<.9?.737:.827)&&Math.abs(.5-u)<(aspect<.9?.26:.13))occluded=true
      }
      if(i>2&&r.status!=='buzzer'&&(w>1||w<0||u<0||u>1))cropped=true
    }
    lastShot=shot
    frames++
    const metric=framing[r.pose.action]??={num:0,height:0,foot:0,covered:0}
    metric.num++;metric.height+=foot-head;metric.foot+=foot
    if(tipCovered)metric.covered++
    if(blocks){hidden++;note('blocked',blocks,cast.join(' '))}
    if(outside){clip++;note('outside',1,'')}
    if(occluded&&mode!=='director'){privateFrames++;note('cue',1,'')}
    if(cropped)note('crop',1,'')
    if(blocks||outside)bad++
    if(r.falls>(test.peel?1:0))throw new Error('Pace missed '+r.e.name)
  }
  for(const metric of Object.values(framing)){
    metric.height=round(metric.height/metric.num)
    metric.foot=round(metric.foot/metric.num)
  }
  return {...test,frames,bad,hidden,clip,privateFrames,scenicFrames,closeFrames,areas,minNdc,maxNdc,maxTravel:round(maxTravel),slip,framing}
}
export async function inspectAngles(arena:Arena,stage:number,views:Omit<Sample,'stage'>[]) {
  await arena.setCourse(CIRCUITS[stage])
  const meshes=collect(arena,stage)
  return views.map(v=>view(arena,meshes,{...v,stage}))
}
