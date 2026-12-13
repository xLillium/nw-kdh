import * as T from 'three/webgpu'
import { abs, attribute, cameraPosition, color, cos, dot, float, fwidth, max, mix, normalLocal, pow,
  positionLocal, positionWorld, sin, smoothstep, texture, vec2, vec3, vertexColor } from 'three/tsl'
import type { Course } from '../run/courses'
import { createSeededRandom } from '../utils/random'
import type { Finishes } from './Finishes'
import { Kit, type V3, TAU, intense } from './Kit'

/** x, height of the centre above this district, distance, height, radius,
 * and sideways lean. Kept off the route to preserve clear landing cues. */
const spires=[
  [-24,14,-5,18,3.8,.12],[16.4,16,10,14,2.38,-.16],
  [-19.8,16,31,23,3.1,-.15],[24,18,49,26,4.2,.11],
  [-30,18,60,28,2.82,-.05],[14.4,15,73,11.3,1.52,-.23],
  [-16.5,17,85,14.4,2.43,.17],[27,14,106,16.3,2.38,.22],
  [-18.8,20,126,25,3.1,-.04],[24,23,133,33.2,4.1,-.08],
  [-34,14,160,20,3.1,.053],[18.1,17,177,19,2.4,.11],
  [-28.4,27,191,36,3.7,.06],[21.5,19,213,27,2.3,-.17],
  [-17.2,17.4,221,22,3.1,-.18],[31,22,239,36,5.3,.061],
  [-8.7,21.3,248,14,1.3,-.21],
]

function basalt(k:Kit,m:T.Material,x:number,y:number,s:number,h:number,w:number,lean:number,rnd:()=>number,major:boolean){
  const n=major?7:5,seed=rnd()*TAU
  const mark=(kind:number)=>k.mark(m,'stone',y,-s,seed,kind)
  const drift=(rnd()-.5)*.177
  const shape=Array.from({length:n},(_,i)=>{
    const a=seed+(i+rnd()*.48)*TAU/n
    return {x:Math.cos(a)*(.79+rnd()*.36),s:Math.sin(a)*(.73+rnd()*.21),delta:rnd()-.5}
  })
  const cross=(u:number,scale:number,irregular:number)=>shape.map(p=>{
    const yy=h*(u+irregular*p.delta)
    return [x+yy*lean+p.x*w*scale,y+yy,s+yy*drift+p.s*w*scale] as V3
  })
  // Independent skewed fracture planes and a chipped, oblique crown.
  const rings=major?[
    cross(-.568,.032,.016),cross(-.372,.73,.208),cross(-.189,.972,.031),
    cross(.173,1,.063),cross(.376,.94,.18),cross(.478,.68,.164),cross(.496,.002,.006),
  ]:[cross(-.551,.018,.02),cross(-.141,1,.25),cross(.32,.709,.17),cross(.5,.015,.082)]
  mark(0)
  for(let i=0;i<n;i++){
    const j=(i+1)%n
    const base=0x262548
    const colour=intense(base,.57+rnd()*.76)
    const row=(l:number):[V3,V3]=>[rings[l][i],rings[l][j]]
    for(let b=1;b<rings.length;b++){
      const lit=b===rings.length-1?0x57447d:colour
      k.strip([row(b-1),row(b)],lit,m)
    }
  }
  if(!major)return
  // The cut veins run along actual facet edges. The split in each
  // signet matches the gentle spiral of the overhead seal.
  mark(1)
  for(let i=0;i<n;i++){
    if(rnd()<.48)continue
    for(let j=1;j<=4;j++){
      if(j===4&&rnd()<.44)break
      k.rod(rings[j][i],rings[j+1][i],.011+w*.0036,0xff427e,m,3)
    }
  }
  mark(2)
  const line=(u:number,v:number,pad:number,thickness:number,tint:number)=>{
    const a=cross(u,pad,.017),b=cross(v,pad,.017)
    for(let i=0;i<n;i++){
      const j=(i+1)%n
      const p=a[i],q=a[j]
      if(i%3!==0)k.rod(p,q,thickness,tint,m,4)
      if(i%3===0)k.rod(p,b[j],thickness*.86,tint,m,4)
    }
  }
  line(.102,.15,1.117,.027,0xff68ca)
  line(.118,.166,1.124,.016,0xff9dda)
  const shift=Math.sign(x)
  const pc=(du:number,dv:number):V3=>[x-shift*w*1.153+lean*dv*w,y+w*dv,s+w*du+drift*dv*w]
  for(const r of [.22,.385]){
    const p=[pc(0,-1.69*r),pc(r,0),pc(0,r*1.68),pc(-r,0)]
    for(let i=0;i<4;i++)k.rod(p[i],p[(i+1)%4],.028,0xbd79ff,m,4)
  }
  k.bulb(...pc(0,0),.048,.23,.123,0xff9be3,m,6)
}

export function rift(f:Finishes,c:Course,root:T.Object3D) {
  const {now,gold,flow,hardware}=f.optics
  const k=new Kit(f.roles,'Sky tablets',root)
  const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  m.name='Rift obsidian'
  const rnd=createSeededRandom(36666)
  const compact=hardware.low||hardware.mobile
  for(const [x,up,s,h,w,lean] of spires){
    const y=up+(c.events.find(e=>e.end>s)??c.events.at(-1)!).y
    basalt(k,m,x,y,s,h,w,lean,rnd,true)
    const count=compact?5:11
    for(let i=0;i<count;i++){
      const size=i<2?(.24+rnd()*.29):(.012+rnd()*.11)
      const dx=(rnd()-.5)*4.3*w
      const px=Math.sign(x)*Math.max(9.2,Math.abs(x+dx))
      const py=y+h*(rnd()-.48)*.96
      const ds=Math.sign(i%2-.5)*w*(1.55+rnd()*1.44)
      basalt(k,m,px,py,s+ds,h*size,w*size,lean+(rnd()-.5)*.19,rnd,false)
    }
  }
  const p=positionLocal,j=attribute('stone','vec4'),seed=j.z
  const phase=now.mul(.581).add(seed.mul(3.21))
  const dy=p.y.sub(j.x),dz=p.z.sub(j.y)
  const age=f.sealAge
  const travel=abs(j.y.add(c.length)).mul(.0095)
  const seal=smoothstep(.058,.992,age.sub(travel))
  const orbit=sin(phase.mul(.75)).mul(.063).add(seal.mul(cos(seed)).mul(.26))
  const lift=sin(phase).mul(.639).add(sin(phase.mul(.63)).mul(.29)).add(seal.mul(11.71))
  const x=p.x.add(sin(phase.mul(.313)).mul(.41)).mul(seal.mul(.348).add(1))
  const y=dy.mul(cos(orbit)).sub(dz.mul(sin(orbit))).add(j.x).add(lift)
  const z=dz.mul(cos(orbit)).add(dy.mul(sin(orbit))).add(j.y)
  m.positionNode=vec3(x,y,z)

  const pos=positionWorld
  const coord=vec2(pos.x.mul(.114).add(pos.z.mul(.094)),pos.y.mul(.047).add(pos.z.mul(.011)))
  const textureBias=texture(f.noise,coord.mul(1.34)).x
  const r=texture(f.noise,coord.mul(vec2(5.56,1.09)).add(textureBias.mul(.21))).x
  const n=normalLocal
  const v=cameraPosition.sub(pos).normalize()
  const rim=pow(max(float(.0001),dot(n,v).abs().oneMinus()),2.18)
  const seam=r.sub(.514).abs()
  const core=smoothstep(.002,fwidth(r).add(.017),seam).oneMinus().mul(smoothstep(.45,.73,textureBias))
  const glow=sin(now.mul(1.52).sub(pos.y.mul(.571)).add(seed)).mul(.54).add(.61)
  const ember=mix(color(0xff1760),color(0xca42ff),sin(seed).mul(.45).add(.5))
  const lit=mix(ember,color(0xffb52c),seal)
  const glint=rim.mul(.137).mul(r.mul(.58).add(.65))
  const hot=core.mul(glow).mul(.76).add(glint)
  const base=vertexColor().rgb.mul(n.y.abs().mul(.81).add(.28)).mul(textureBias.mul(.86).add(.54))
  const rock=base.add(lit.mul(hot)).add(vec3(.002,.003,.008))
  const gild=mix(vertexColor().rgb,color(0xffbe47),gold.mul(.43).add(seal.mul(.56)))
  const pulse=smoothstep(.017,.218,seal).mul(smoothstep(.47,1,seal).oneMinus()).mul(2.81)
  const intensity=smoothstep(1.2,1.78,j.w).mul(.56).add(.61)
  const vein=gild.mul(pulse.add(1.42).add(glow).add(flow.mul(.64))).mul(intensity)
  m.colorNode=mix(rock,vein,smoothstep(.32,.72,j.w))
  k.bake(false,false)
  return {dispose(){m.dispose()}}
}
