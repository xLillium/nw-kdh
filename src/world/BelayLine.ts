import * as T from 'three/webgpu'
import { color, mix, smoothstep, uniform, uv } from 'three/tsl'
import type { Runner } from '../hero/Runner'
import type { Run } from '../run/Run'
import { clamp, smooth, TOWER_HEIGHT } from '../run/courses'
import type { Finishes } from './Finishes'
import { Kit, P, TAU, type V3 } from './Kit'

const yTop=TOWER_HEIGHT+3.872,railX=.561
const clip=new T.Vector3(.088,.038,.071)
const up=new T.Vector3(0,1,0)
const segments=32,rings=6

/** Evaluated after the skinned athlete. Rings are denser near the body.
 * The motion audit samples the same curve as the renderer. */
export class BelayCurve {
  readonly path=Array.from({length:segments+1},()=>new T.Vector3())
  readonly frames=Array.from({length:segments+1},()=>new T.Quaternion())
  readonly radii=new Float32Array(segments+1)
  readonly carriage=new T.Vector3()
  private readonly origin=new T.Vector3()
  private readonly guide=new T.Vector3()
  private readonly dir=new T.Vector3()
  private readonly cross=new T.Vector3()
  length=0
  update(r:Run,hero:Runner){
    const {origin,guide,dir,cross}=this
    const input=r.pose.belay
    const slack=input===undefined?1:1-smooth((input+.143)/.143)
    const s=clamp((r.belay?.s??r.s)-.898,0,25.04)
    this.carriage.set(railX,yTop,-s)
    guide.set(railX,yTop-.37,-s)
    // The top deck releases the hook after landing. Reel it clear before
    // the athlete turns around for the close-up.
    const landed=r.pose.action==='buzzer'?r.pose.time:r.pose.action==='finish'?1:0
    if(landed>=.53)return false
    origin.copy(clip).applyMatrix4(hero.waist.matrixWorld)
    if(landed>.075){
      const delay=landed-.075
      origin.x+=.36*smooth(delay/.088)
      origin.z+=.581*smooth(delay/.119)
      origin.lerp(guide,smooth((delay-.062)/.404))
    }
    dir.subVectors(guide,origin)
    const span=this.length=dir.length()
    const sway=.112+slack*(-.065+.021*Math.sin(r.clock*4.2))
    const trail=.14+slack*(.054+.021*Math.sin(r.clock*6.38)+.009*r.speed)
    for(let i=0;i<=segments;i++){
      const t=i/segments,u=t*t,d=span*u,k=(1-Math.exp(-4.64*d))*(1-u)
      const v=this.path[i].copy(origin).addScaledVector(dir,u)
      v.x+=sway*k;v.z+=trail*k
      const derivative=Math.exp(-4.64*d)*(4.64*span*(1-u)+1)-1
      cross.set(sway*derivative,0,trail*derivative).add(dir).normalize()
      this.frames[i].setFromUnitVectors(up,cross)
      this.radii[i]=.0044+.0029*(1-smooth(d/.21))
    }
    return true
  }
}

/** A travelling carriage tensioning a single line from a belt loop. The
 * short section near the waist is banded, the upper line stays dark
 * for contrast with the handholds. A pulse runs up it under sudden load. */
export function belayLine(f:Finishes,parent:T.Object3D) {
  const {metal,paint}=f.roles
  const trolley=new Kit(f.roles,'Moonrise • keeper',parent)
  for(const d of [-1,1]){
    trolley.box(.089*d,-.061,0,.048,.29,.461,0x331831,metal)
    for(const z of [-.149,.149]){
      trolley.cylinder(.071*d,0,z,.074,.073,P.ink,metal,12,0,Math.PI/2)
      trolley.cylinder(.118*d,0,z,.04,.031,P.silver,metal,10,0,Math.PI/2)
    }
  }
  trolley.box(0,-.116,0,.245,.173,.483,0xce2350,metal)
  trolley.cylinder(0,-.223,0,.114,.327,P.ink,metal,16,0,Math.PI/2)
  trolley.cylinder(0,-.315,0,.066,.102,P.gold,metal,12)
  const carriage=trolley.bake()
  const kit=new Kit(f.roles,'Moonrise • harness',parent)
  const ribbon=(x:number,y:number,d:number,w:number,z:number)=>{
    const rows:[V3,V3][]=[]
    for(let i=0;i<=24;i++){
      const a=i/24*TAU
      const u=x*Math.sin(a),s=d*Math.cos(a)-.009
      rows.push([[u,y-w*.5,s],[u,y+w*.5,s]])
    }
    kit.strip(rows,z,paint,true)
  }
  ribbon(.105,0,.083,.034,0x171632)
  ribbon(.106,.0116,.084,.0063,0xd64678)
  kit.box(.031,0,.09,.047,.034,.013,0xdaa148,metal)
  kit.box(.072,0,-.057,.042,.044,.036,0x17203e,paint)
  kit.rod([.077,0,-.062],[.088,.024,-.071],.013,P.ink,paint)
  kit.ring(.088,.031,-.071,.019,.004,P.gold,metal,0,.563,12)
  const belt=kit.bake(false)

  const curve=new BelayCurve()
  const geo=new T.CylinderGeometry(1,1,1,rings,segments,true)
  const position=geo.getAttribute('position') as T.BufferAttribute
  const tex=geo.getAttribute('uv') as T.BufferAttribute
  for(let i=0;i<tex.count;i++)tex.setY(i,tex.getY(i)**2)
  position.setUsage(T.DynamicDrawUsage)
  const length=uniform(12),front=uniform(-20)
  const material=new T.MeshBasicNodeMaterial()
  const h=uv().y.mul(length)
  const band=smoothstep(.103,.109,h).sub(smoothstep(.186,.193,h))
  const wave=smoothstep(0,.84,h.sub(front).abs()).oneMinus()
  const signal=mix(color(0x272340),color(0xfac255),band)
  material.colorNode=mix(signal,color(0x3cfaff).mul(3.21),wave)
  material.name='Moonrise • load indicator'
  const wire=new T.Mesh(geo,material)
  wire.name='Moonrise • belay'
  wire.frustumCulled=false
  wire.castShadow=false
  parent.add(wire)
  const off=new T.Vector3()
  const edges=Array.from({length:rings+1},(_,i)=>new T.Vector3(Math.sin(TAU*i/rings),0,Math.cos(TAU*i/rings)))
  return {
    update(r:Run,hero:Runner,reduced:boolean) {
      hero.waist.getWorldPosition(belt.position)
      hero.waist.getWorldQuaternion(belt.quaternion)
      wire.visible=curve.update(r,hero)
      carriage.position.copy(curve.carriage)
      if(!wire.visible)return
      length.value=curve.length
      const input=r.pose.belay
      front.value=!reduced&&input!==undefined&&input>=0?input*31:-20
      for(let i=0;i<=segments;i++){
        const radius=curve.radii[i],tt=curve.frames[i],v=curve.path[i]
        for(let j=0;j<=rings;j++){
          off.copy(edges[j]).applyQuaternion(tt).multiplyScalar(radius).add(v)
          position.setXYZ((segments-i)*(rings+1)+j,off.x,off.y,off.z)
        }
      }
      position.needsUpdate=true
    },
    dispose(){material.dispose()}
  }
}
