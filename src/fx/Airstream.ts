import * as T from 'three/webgpu'
import { abs, attribute, cameraPosition, color, cross, distance, float, fract, length, max,
  mix, positionLocal, sin, smoothstep, uniform, uv, varying, vec3 } from 'three/tsl'
import type { Run } from '../run/Run'
import type { Optics } from '../render/Optics'
import { clamp, damp, smooth } from '../run/courses'
import { DETAIL_LAYER } from '../render/Optics'
import { createSeededRandom } from '../utils/random'
import { TAU } from '../world/Kit'

/** In a fast run, sparks of mist just off the lane catch the moving lights.
 * Points live in a wrapping volume in venue coordinates. A shutter interval
 * stretches their image along the relative velocity of the athlete. */
export function airstream(parent:T.Group,gfx:Optics){
  const count=gfx.hardware.mobile||gfx.hardware.low?278:679
  const geometry=new T.BufferGeometry()
  const rnd=createSeededRandom(0x71183)
  const position:number[]=[],random:number[]=[],indices:number[]=[],tex:number[]=[]
  for(let i=0;i<count;i++){
    const x=rnd(),y=rnd(),z=rnd()
    const phase=rnd()*TAU,power=rnd(),tint=rnd(),size=rnd()
    for(let j=0;j<4;j++){
      position.push(x,y,z);random.push(phase,power,tint,size)
      tex.push(j%2,j>>1)
    }
    const a=4*i
    indices.push(a,a+1,a+2,a+2,a+1,a+3)
  }
  geometry.setAttribute('position',new T.Float32BufferAttribute(position,3))
  geometry.setAttribute('dust',new T.Float32BufferAttribute(random,4))
  geometry.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  geometry.setIndex(indices)
  const shader=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,depthWrite:false,
    forceSinglePass:true,blending:T.AdditiveBlending,fog:false})
  shader.name='Mist • speed glints'
  const center=uniform(new T.Vector3()),wind=uniform(new T.Vector3()),force=uniform(0)
  const p=attribute('dust','vec4'),u=uv().sub(.5).mul(2)
  const period=vec3(12,7,16)
  const phase=gfx.now.mul(1.33).add(p.x)
  const drift=vec3(sin(phase).mul(.29),gfx.now.mul(p.w.mul(.61).add(.31)).negate(),p.w.mul(gfx.now).mul(.22))
  const rel=fract(positionLocal.add(drift.sub(center).div(period))).sub(.5).mul(period)
  const origin=center.add(rel).toVar()
  const tail=wind.mul(p.y.mul(.034).add(.012)).add(vec3(.002,.021,.005))
  const side=cross(tail,cameraPosition.sub(origin))
  const spread=side.div(max(float(.002),length(side)))
  const w=p.w.mul(.018).add(.007)
  shader.positionNode=origin.add(spread.mul(u.x.mul(w))).add(tail.mul(u.y).mul(.5))
  const closeness=smoothstep(.57,2.38,distance(origin,cameraPosition))
  const offAxis=smoothstep(.57,1.97,length(rel.xy))
  const fade=smoothstep(.64,.99,length(rel.div(period).mul(2))).oneMinus()
  const flash=sin(phase.mul(3.21)).mul(.268).add(.732)
  const light=varying(fade.mul(offAxis).mul(closeness).mul(flash).mul(force))
  const tint=mix(color(0x6ce1ff).rgb,color(0xff9edb).rgb,p.z)
  const highlight=mix(tint,color(0xffd067).rgb,gfx.gold)
  const hot=smoothstep(.02,.77,abs(u.x)).oneMinus()
  shader.colorNode=highlight.mul(hot.mul(.74).add(.11))
  shader.opacityNode=smoothstep(.046,1,abs(u.y)).oneMinus().mul(light).mul(p.y.mul(.57).add(.43))
  const mesh=new T.Mesh(geometry,shader)
  mesh.name='Flow • glints'
  mesh.frustumCulled=false;mesh.visible=false
  mesh.layers.set(DETAIL_LAYER);mesh.renderOrder=3
  parent.add(mesh)
  let prior=-1
  return {
    reset(){prior=-1;mesh.visible=false;force.value=0},
    update(r:Run,reduced:boolean){
      const dt=r.clock-prior
      if(prior<0||dt<0||dt>.23){force.value=0;wind.value.set(0,0,.15)}
      prior=r.clock
      if(reduced||r.fallState||r.status==='ready'||r.isFinish){mesh.visible=false;force.value=0;return}
      const speed=Math.hypot(r.speed,r.vx*.57,r.vy*.5)
      const rush=Math.max(clamp(r.boostTime*5),smooth((speed-8.37)/5.5))
      const drive=clamp(smooth((r.flow-.46)/.51)*smooth((speed-6.49)/4)*.68+rush*.94)
      const tick=clamp(dt,0,.067)
      force.value=damp(force.value,drive,drive>force.value?27:16,tick)
      const v=wind.value
      v.set(damp(v.x,-r.vx,16,tick),damp(v.y,-r.vy*.47,12,tick),damp(v.z,r.speed,22,tick))
      center.value.set(r.x,r.y+1.01,-r.s)
      mesh.visible=force.value>.022
    },
    dispose(){shader.dispose()}
  }
}
