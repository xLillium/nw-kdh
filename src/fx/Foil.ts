import * as T from 'three/webgpu'
import type { Course } from '../run/courses'
import type { Run } from '../run/Run'
import { clamp, podiumOrigin, smooth } from '../run/courses'
import { BUZZER } from '../hero/climb'
import { createSeededRandom } from '../utils/random'
import { P, TAU } from '../world/Kit'

type Slip = {
  x:number,y:number,z:number, vx:number,vy:number,vz:number,
  spin:number,a:number,fall:number,f:number,w:number,h:number,start:number,
  col:T.Color
}
const pos=new T.Vector3(),size=new T.Vector3(),axis=new T.Quaternion(),m=new T.Matrix4(),euler=new T.Euler()
const glow=new T.Color()
const eye=new T.Vector3(),face=new T.Vector3(),local=new T.Vector3()
const colours=[0xffcd38,0xffd66c,0xffdf83,0xffea9f,P.white,0xff497a,0xe544ff,0x24eeff]

/** Thin pieces of folded stage foil. The high-velocity throw quickly sheds
 * energy to drag, then each piece tumbles sideways at terminal velocity. */
export class Foil {
  private slips:Slip[]=[]
  private readonly mesh
  private readonly mat
  constructor(parent:T.Group,c:Course,low:boolean) {
    const rnd=createSeededRandom(73+c.id)
    const last=c.events.at(-1)!,y=last.top,base=-podiumOrigin(last).s-BUZZER.s
    for(let i=0;i<(low?335:846);i++){
      const lane=i%3,side=i%2===0?1:-1
      const w=.026+rnd()*.037
      this.slips.push({
        x:side*(lane===0?2.36:3.98+rnd()*.42),y:y+.34,
        z:base-(lane===0?.37:lane===1?2.17:-1.64)+(rnd()-.5)*.84,
        vx:-side*(.83+rnd()*6.68),vy:7.3+rnd()*11.85,vz:3.72-rnd()*8.21,
        a:rnd()*TAU,spin:(rnd()-.5)*18.5,f:1.55+rnd()*.86,
        fall:1.55+rnd()*.96,w,h:w*(1.46+rnd()*1.97),
        start:rnd()*.31+(lane===2?.71:lane===1?.26:.02),
        col:new T.Color(colours[Math.floor(rnd()*colours.length)]),
      })
    }
    const geo=new T.PlaneGeometry(1,1,1,2)
    const p=geo.getAttribute('position')
    p.setZ(2,.23);p.setZ(3,.23);geo.computeVertexNormals()
    this.mat=new T.MeshBasicMaterial({side:T.DoubleSide})
    this.mat.name='Metallic party foil'
    const mesh=this.mesh=new T.InstancedMesh(geo,this.mat,this.slips.length)
    mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
    mesh.setColorAt(0,new T.Color())
    mesh.instanceColor!.setUsage(T.DynamicDrawUsage)
    mesh.count=0;mesh.visible=false;mesh.frustumCulled=false;mesh.name='Buzzer • falling confetti'
    parent.add(mesh)
  }
  update(r:Run,reduced:boolean,camera:T.Camera,head:T.Object3D){
    const mesh=this.mesh
    if(!r.reached){mesh.visible=false;return}
    const t=r.status==='done'?BUZZER.duration-BUZZER.hit+(r.pose.action==='finish'?r.pose.time:0):r.stageTime-BUZZER.hit
    if(t>9){mesh.visible=false;return}
    let index=0
    const podium=r.podium.s+BUZZER.s
    mesh.position.set(r.lane,r.summitHeight-r.e.top,0)
    eye.copy(camera.position).sub(mesh.position)
    head.getWorldPosition(face);face.y+=.091
    face.sub(mesh.position).sub(eye)
    const distance=face.length()
    face.normalize()
    const n=reduced?Math.floor(this.slips.length*.29):this.slips.length
    for(let i=0;i<n;i++){
      const a=this.slips[i],dt=t-a.start
      if(dt<=0)continue
      const vertical=(1-Math.exp(-a.f*dt))/a.f
      const travel=(1-Math.exp(-dt*1.74))/1.74
      const swing=a.a+dt*4.2
      const dx=Math.sin(swing)*.24*clamp(dt*1.7)
      const dz=Math.cos(swing*1.4)*.33*clamp(dt*1.05)
      const x=a.x+a.vx*travel+dx,y=a.y+(a.vy+a.fall)*vertical-dt*a.fall
      const z=a.z+a.vz*travel+dz
      const ground=Math.abs(x)<2.05&&Math.abs(z+podium)<2.1?r.e.top+.023:r.e.top-6
      if(y<ground)continue
      const pitch=a.a+a.spin*dt
      axis.setFromEuler(euler.set(pitch,dt*1.27+a.a,swing+Math.cos(pitch)*.45))
      // Protect the live closeup. Taper large slips approaching the
      // lens and those travelling directly through the line to her eyes.
      pos.set(x,y,z)
      local.copy(pos).sub(eye)
      const depth=local.dot(face)
      if(depth<.27)continue
      const near=smooth((depth-.27)/1.04)
      const miss=local.addScaledVector(face,-Math.min(distance,depth)).lengthSq()
      const q=clamp(dt*7.75)*near*smooth((miss-.017)/.076)
      if(q<.008)continue
      size.set(a.w*q,a.h*q,a.w*q)
      m.compose(pos,axis,size);mesh.setMatrixAt(index,m)
      const glint=Math.max(0,Math.sin(pitch*.79+.41))
      glow.copy(a.col).multiplyScalar(.71+.49*glint+2.6*glint**12)
      mesh.setColorAt(index,glow)
      index++
    }
    mesh.count=index;mesh.visible=index>0
    mesh.instanceMatrix.needsUpdate=true
    mesh.instanceColor!.needsUpdate=true
  }
  dispose(){this.mesh.dispose();this.mat.dispose()}
}
