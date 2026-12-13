import * as T from 'three/webgpu'
import { attribute, cameraPosition, color, cos, cross, float, mix, normalize, positionLocal,
  pow, sin, smoothstep, uniform, uv, vec3, vertexColor } from 'three/tsl'
import type { Course } from '../run/courses'
import type { Finishes } from '../world/Finishes'
import { Kit, P, TAU, intense } from '../world/Kit'
import { createSeededRandom } from '../utils/random'

/** Face each shaft towards the lens in the plane normal to its optical axis.
 * The illuminated haze tapers in world units. The depth test lets real bars,
 * lamps, roof lines and the athlete cut through the light. */
export function beams(f:Finishes,c:Course,parent:T.Object3D) {
  const anchors:number[]=[],axes:number[]=[],focus:number[]=[],maps:number[]=[],tints:number[]=[],indices:number[]=[]
  const rnd=createSeededRandom(852)
  const k=new Kit(f.roles,'Pool • moving heads',parent)
  const head=(x:number,y:number,s:number,dx:number,dz:number,span:number,angle:number,shade:number,phase:number,wide:number)=>{
    const start=anchors.length/3,colour=new T.Color(shade)
    for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
      anchors.push(x,y,-s);maps.push(u,v);tints.push(colour.r,colour.g,colour.b)
      axes.push(dx,-dz,span,angle)
      focus.push(phase,wide)
    }
    indices.push(start,start+1,start+2,start+2,start+1,start+3)
  }
  for(const d of [-1,1]){
    let count=0
    for(let s=d===1?10:4;s<c.length+8;s+=16.87) {
      const section=c.events.find(e=>e.end>s)??c.events.at(-1)!
      const y=c.vertical?0:section.y,x=d*7.79
      const bright=count%3===0?0xb7d7ff:(d<0?c.hue:c.accent)
      // Water-level fan fixtures.
      k.cylinder(x,y-.88,s,.33,1.27,P.ink,k.mat.metal,10)
      k.cylinder(x,y-.242,s,.367,.134,P.black,k.mat.metal,12)
      k.cylinder(x,y-.176,s,.325,.059,intense(bright,2),k.mat.light,12)
      for(const wing of [-1,1]){
        k.box(x+wing*.282,y+.038,s,.078,.43,.33,0x151736,k.mat.metal)
      }
      k.cylinder(x,y+.158,s,.201,.48,0x12152e,k.mat.metal,14,0,.225*d)
      k.cylinder(x-d*.059,y+.382,s,.202,.084,0x617592,k.mat.metal,14,0,.225*d)
      k.cylinder(x-d*.07,y+.422,s,.151,.093,intense(bright,4.52),k.mat.light,14,0,.225*d)
      const phase=rnd()*TAU
      head(x-d*.07,y+.46,s,-d*.185,.226,16.3,1.45,bright,phase,1)
      if(!f.optics.hardware.low){
        head(x-d*.07,y+.46,s,-d*.223,.28,17.35,.17,0xe8f7ff,phase,.7)
        if(count%2===0) {
          const hue=count%4===0?0x7f7cff:c.accent
          for(const j of [-1,0,1]){
            head(d*16.5,y+5.86,s,d*(-.56+.127*j),.34+.1*j,39.6,2.4,hue,phase+j*.27,.84)
          }
        }
      }
      count++
    }
    const last=c.events.at(-1)!
    for(let n=0;n<6;n++) {
      const x=d*(3.92+.84*n),y=last.top-.22,s=last.end+6+.26*n
      head(x,y,s,d*(-.56+n*.264),.23,23,.71,0xffcb76,n*.46,1.25)
    }
  }
  k.bake(false,false)
  const geometry=new T.BufferGeometry()
  for(const [key,data,n] of [
    ['position',anchors,3],['uv',maps,2],['color',tints,3],['shafts',axes,4],['lens',focus,2],
  ] as const)geometry.setAttribute(key,new T.Float32BufferAttribute(data,n))
  geometry.setIndex(indices)
  const m=new T.MeshBasicNodeMaterial({side:T.DoubleSide,depthWrite:false,transparent:true,blending:T.AdditiveBlending,fog:false})
  m.name='Sweeping lights • concert haze'
  const {flow,gold,beat,show}=f.optics
  const settle=uniform(1)
  const axis=attribute('shafts','vec4'),lamp=attribute('lens','vec2')
  const angle=beat.mul(TAU/9.6).add(lamp.x)
  const strength=settle.mul(flow.mul(.081).add(.146))
  const direction=normalize(vec3(axis.x.add(sin(angle).mul(strength)),float(1),axis.y.add(cos(angle).mul(strength))))
  const origin=positionLocal.toVar()
  const lateral=normalize(cross(direction,cameraPosition.sub(origin)))
  const section=uv().y,u=uv().x.sub(.5).mul(2)
  const side=lateral.mul(u.mul(section.mul(axis.w).add(.088)))
  m.positionNode=origin.add(direction.mul(section.mul(axis.z))).add(side)
  const fade=smoothstep(.88,1,u.abs()).oneMinus().mul(smoothstep(.04,1,section).oneMinus())
  const horizontal=float(1).sub(u.mul(u)).saturate()
  const bloom=pow(horizontal.add(.001),1.75).mul(.77).add(.23)
  const soft=pow(section.oneMinus(),2.61)
  const bed=soft.mul(.145).add(pow(section.oneMinus(),12).mul(.19))
  const tint=mix(vertexColor().rgb,color(0xffbb38),gold.mul(.81))
  const pulse=cos(beat.mul(TAU).add(lamp.x.mul(.12))).mul(.068).mul(show).add(.957)
  const distance=positionLocal.z.sub(cameraPosition.z).abs()
  const cut=smoothstep(38,77,distance).oneMinus()
  const light=bed.mul(fade).mul(bloom).mul(pulse).mul(lamp.y).mul(cut).mul(flow.mul(.56).add(.64))
  m.colorNode=tint.mul(light)
  const lit=new T.Mesh(geometry,m)
  lit.name='Light beams';lit.frustumCulled=false;lit.renderOrder=1
  parent.add(lit)
  return {
    update(reduced:boolean){
      settle.value=reduced?.1:1
    },
    dispose(){m.dispose()}
  }
}
