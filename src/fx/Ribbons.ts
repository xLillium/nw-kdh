import * as T from 'three/webgpu'
import { abs, attribute, cameraPosition, color, cross, float, length, max, mix, positionLocal,
  sin, smoothstep, uv, vec3 } from 'three/tsl'
import type { Run } from '../run/Run'
import type { Runner } from '../hero/Runner'
import type { Optics } from '../render/Optics'
import { clamp, smooth } from '../run/courses'
import { DETAIL_LAYER } from '../render/Optics'

const sources=['leftFoot','rightFoot','leftHand','rightHand','braidTip'] as const
const width=[.066,.066,.049,.049,.037]
const hue=[.02,.92,.162,.819,.526]
const capacity=32
const step=1/96
const loc=new T.Vector3(),axis=new T.Vector3()

/** Keep the last quarter second of each solved joint in world space.
 * Sampling at a fixed cadence also makes a 240 Hz panel and a slow-motion
 * replay leave trails of the same length. The first point always stays on
 * the moving joint between samples. */
class Path {
  private points=Array.from({length:capacity},()=>({pos:new T.Vector3(),t:0,power:0}))
  private head=0
  private count=0
  clear(){this.head=this.count=0}
  get(i:number){return this.points[(this.head-i+capacity)%capacity]}
  sample(t:number,power:number,where:T.Vector3){
    if(this.count&&this.get(0).pos.distanceToSquared(where)>5.29)this.clear()
    if(this.count<2||t-this.get(1).t>=step-1e-6){
      this.head=(this.head+1)%capacity
      this.count=Math.min(capacity,this.count+1)
    }
    const a=this.get(0)
    a.pos.copy(where);a.t=t;a.power=power
  }
  get length(){return this.count}
}

function silk(gfx:Optics){
  const mat=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
    fog:false,blending:T.AdditiveBlending,forceSinglePass:true})
  mat.name='Iridescent threads'
  const u=uv(),side=u.x.mul(2).sub(1),age=u.y
  const path=attribute('thread','vec3')
  const tangent=attribute('heading','vec3')
  const span=cross(tangent,cameraPosition.sub(positionLocal))
  const normal=span.div(max(float(.55),length(span)))
  // Avoid a sudden width flip when a limb traces a line straight at the lens.
  mat.positionNode=positionLocal.add(normal.mul(side.mul(path.y)))
  const weave=sin(age.mul(12.8).sub(gfx.now.mul(15)).add(path.z.mul(7)))
  const w=abs(side.add(weave.mul(.159)))
  const centre=smoothstep(.02,.196,w).oneMinus()
  const wrap=smoothstep(.015,.102,abs(w.sub(.47).sub(weave.mul(.162)))).oneMinus()
  const haze=smoothstep(.15,.96,w).oneMinus()
  const energy=centre.mul(1.48).add(wrap.mul(.52)).add(haze.mul(.233))
  const tint=mix(color(0x20ddff).rgb,color(0xfc3fb7).rgb,
    smoothstep(.1,.91,path.z.add(weave.mul(.25))))
  const warm=mix(color(0xff7415).rgb,color(0xffe68d).rgb,age.oneMinus())
  const pigment=mix(tint,warm,smoothstep(.09,.79,gfx.gold))
  mat.colorNode=pigment.mul(energy).add(vec3(1,.944,.883).mul(centre).mul(.553))
  mat.opacityNode=path.x.mul(smoothstep(.012,.139,age)).mul(smoothstep(.13,1,age).oneMinus())
  return mat
}

function channel(geo:T.BufferGeometry,name:string,n:number){
  const attr=new T.BufferAttribute(new Float32Array(sources.length*capacity*2*n),n)
  attr.setUsage(T.DynamicDrawUsage)
  geo.setAttribute(name,attr)
  return attr
}

export class Ribbons {
  private readonly paths=sources.map(()=>new Path())
  private readonly geo=new T.BufferGeometry()
  private readonly pos=channel(this.geo,'position',3)
  private readonly vec=channel(this.geo,'heading',3)
  private readonly flow=channel(this.geo,'thread',3)
  private readonly uv=channel(this.geo,'uv',2)
  private readonly cloth
  private readonly mesh
  private prior=-1
  constructor(parent:T.Group,gfx:Optics){
    this.cloth=silk(gfx)
    const indices:number[]=[]
    for(let i=0;i<sources.length;i++){
      const first=i*capacity*2
      for(let j=0;j<capacity-1;j++){
        const a=first+j*2
        indices.push(a,a+1,a+2,a+2,a+1,a+3)
      }
    }
    this.geo.setIndex(indices)
    const mesh=this.mesh=new T.Mesh(this.geo,this.cloth)
    mesh.layers.set(DETAIL_LAYER)
    mesh.renderOrder=4;mesh.frustumCulled=false;mesh.visible=false
    mesh.name='Flow • woven light'
    parent.add(mesh)
  }
  reset(){
    this.prior=-1;this.mesh.visible=false
    for(const p of this.paths)p.clear()
  }
  update(r:Run,hero:Runner,reduced:boolean){
    const t=r.clock
    if(reduced||r.fallState||r.isFinish||r.hasEnded||r.status==='ready'){
      if(this.prior>=0)this.reset()
      return
    }
    if(t<this.prior||t-this.prior>.15)this.reset()
    if(t===this.prior)return
    this.prior=t
    const boost=clamp(r.boostTime*6.66),speed=Math.hypot(r.speed,r.vx,r.vy*.74)
    const sprint=smooth((speed-4.3)/5.8)
    const airborne=r.status==='air'||r.pose.action==='wall'||r.pose.action==='vault'
    const high=smooth((r.flow-.27)/.69)
    const drive=Math.max(boost,sprint*(high*(airborne?1:.65)+(airborne?.23:0)))
    let active=false
    for(let i=0;i<sources.length;i++){
      const leg=i<2,braid=i===4
      const power=drive*(braid?.52:leg?.94:airborne?.64:.436)
      const life=(leg?.174:braid?.146:.137)+boost*.05+high*.018
      const path=this.paths[i]
      hero[sources[i]].getWorldPosition(loc)
      if(leg)loc.y+=.084
      path.sample(t,power,loc)
      let last=0
      while(last+1<path.length&&t-path.get(last).t<life)last++
      for(let j=0;j<=last;j++){
        const spot=path.get(j),p=spot.pos
        const age=clamp((t-spot.t)/life)
        const exposure=spot.power*(leg?1:.96)
        if(exposure>.015&&j>0&&age<1)active=true
        const taper=smooth(1-age)*.84+.16
        const w=width[i]*taper*(.534+.654*exposure)
        const prev=path.get(Math.max(0,j-1)),next=path.get(Math.min(last,j+1))
        axis.subVectors(next.pos,prev.pos).normalize()
        const k=(i*capacity+j)*2
        for(let l=k;l<k+2;l++){
          this.pos.setXYZ(l,p.x,p.y,p.z)
          this.vec.setXYZ(l,axis.x,axis.y,axis.z)
          this.uv.setXY(l,l%2,age)
          this.flow.setXYZ(l,exposure,w,hue[i])
        }
      }
      // Unused triangles have zero area, including just after respawn.
      const end=(i+1)*capacity*2
      if(last<capacity-1){
        const p=path.get(last).pos
        for(let l=(i*capacity+last+1)*2;l<end;l++){
          this.pos.setXYZ(l,p.x,p.y,p.z)
          this.vec.setXYZ(l,0,0,0)
          this.uv.setXY(l,l%2,1);this.flow.setXYZ(l,0,0,0)
        }
      }
    }
    this.mesh.visible=active
    if(active)this.pos.needsUpdate=this.vec.needsUpdate=this.uv.needsUpdate=this.flow.needsUpdate=true
  }
  dispose(){this.cloth.dispose()}
}
