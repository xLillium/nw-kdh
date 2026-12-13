import * as T from 'three/webgpu'
import { vec3,vec2,mix,color,smoothstep,positionWorld,texture,reflector,screenUV,float,uv,
  normalize,cameraPosition,abs,sin,pow,max,atan } from 'three/tsl'
import { waterline,type Course } from '../run/courses'
import type { Run } from '../run/Run'
import type { Finishes } from './Finishes'
import { Kit, P, H, intense, type V3 } from './Kit'
import { DETAIL_LAYER } from '../render/Optics'

/** One shared reflection capture for the current pool. Low power settings
 * shade the same moving wave normals using the far-city texture instead. */
export function pool(f:Finishes,course:Course,parent:T.Object3D,
  sky:{texture:T.Texture,origin:number,span:number,horizon:number,ratio:number}) {
  const {now,gold,hardware}=f.optics
  const wet=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  wet.name='Blackwater • rippled stadium reflection'
  const mirror=hardware.mobile||hardware.low ? null : reflector({resolutionScale:.415,bounces:false})
  if(mirror){
    mirror.target.rotation.x=-H
    mirror.reflector.getVirtualCamera(f.optics.camera).layers.disable(DETAIL_LAYER)
    parent.add(mirror.target)
  }
  const p=positionWorld
  const n=texture(f.normal,p.xz.mul(vec2(.037,.117)).add(vec2(now.mul(.019),now.mul(.026)))).xy.sub(.5)
  const n2=texture(f.normal,p.zx.mul(vec2(.254,.093)).add(vec2(now.mul(-.071),now.mul(.025)))).yx.sub(.5)
  const view=normalize(cameraPosition.sub(p))
  const wave=n.mul(.6).add(n2.mul(.4))
  const flat=abs(view.y)
  const fresnel=pow(max(float(.002),flat.oneMinus()),3)
  const shift=wave.mul(vec2(.079,.172)).mul(flat.mul(.8).add(.11))
  const rippled=screenUV.flipX().add(shift)
  // Sample the matching cylindrical panorama using the reflected view ray
  // on compact GPUs. Reflections stay in world space while the lens orbits.
  const horizon=vec2(atan(view.x.negate(),view.z).div(sky.span).add(sky.origin),
    flat.div(max(float(.4),view.xz.length().mul(sky.ratio))).add(sky.horizon))
  const image=mirror?mirror.sample(rippled).rgb:texture(sky.texture,horizon.add(shift)).rgb.mul(1.35)
  const caustic=texture(f.noise,p.xz.mul(vec2(.075,.19)).add(wave.mul(.104)).add(now.mul(.025))).r
  const sparkle=smoothstep(.70,.87,caustic.add(n.x.mul(.34)).add(n2.y.mul(.28)))
  const shimmer=sin(p.z.mul(.82).add(p.x.mul(.28)).add(wave.x.mul(6))).mul(.5).add(.5)
  const neon=mix(color(0xe51598),color(0x169bff),shimmer)
  const power=smoothstep(1.8,7.3,abs(p.x)).mul(.72).add(.18)
  const base=mix(color(0x040f2e),color(0x03569d),caustic.mul(.45))
  const light=mix(neon,color(0xffaf39),gold.mul(.67))
  wet.colorNode=base.add(image.mul(vec3(.64,.74,.94)).mul(fresnel.mul(.5).add(.43)))
    .add(light.mul(sparkle.mul(1.77).add(.061)).mul(power))
    .add(vec3(.36,.59,.78).mul(pow(sparkle,4)).mul(.85))
  const k=new Kit(f.roles,'Pool • Seoul',parent)
  // Separate horizontal tanks. A steep polygon between two water levels
  // would otherwise show a vertical patch of mirrored sky at a ladder.
  const spill=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  spill.name='Cascade • silk water'
  const u=uv()
  const along=u.y.sub(now.mul(1.43))
  const stream=texture(f.noise,vec2(p.x.mul(1.012),along.mul(.52))).r
  const streak=texture(f.noise,vec2(p.x.mul(4.09).add(stream.mul(.116)),along.mul(.875))).r
  const mist=texture(f.noise,vec2(p.x.mul(.43),along.mul(.387))).r
  const fine=smoothstep(.383,.89,streak.mul(.63).add(stream.mul(.47)))
  const baseSpray=smoothstep(.873,1.08,u.y.add(mist.sub(.44).mul(.42)))
  const froth=baseSpray.add(smoothstep(.02,.104,u.y).oneMinus().mul(.48))
  const side=mix(color(course.hue).rgb,color(course.accent).rgb,smoothstep(-2,2,p.x))
  const spray=mix(side,color(0x93d9ff).rgb,fine.mul(.43).add(froth.mul(.27)))
  spill.colorNode=color(0x0b1638).rgb.add(spray.mul(fine.mul(.387).add(.045)).mul(froth.mul(1.58).add(.633)))
    .add(vec3(.64,.86,1).mul(smoothstep(.62,.877,streak)).mul(froth.add(.29)))
  // White water fans out at the impact line, breaking into a pair of
  // travelling eddies. A single thin curved sheet covers every cascade.
  const foam=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,depthWrite:false})
  foam.name='Cascade • white water'
  const roll=vec2(p.x.mul(.72),u.y.mul(.87).sub(now.mul(.83)))
  const clouds=texture(f.noise,roll).r
  const sprayUv=vec2(p.x.mul(1.67).add(now.mul(.076)),u.y.mul(1.93).sub(now.mul(.64)))
  const bubbles=texture(f.noise,sprayUv.add(clouds.mul(.236))).r
  const crest=clouds.mul(.64).add(bubbles.mul(.55)).add(sin(u.y.mul(19).sub(now.mul(9)).add(clouds.mul(7))).mul(.092))
  const rim=smoothstep(.0,.097,u.x).mul(smoothstep(.0,.097,u.x.oneMinus()))
  const wash=smoothstep(.272,.86,crest.sub(u.y.mul(.67)).add(.259))
  const ao=smoothstep(.005,.15,u.y)
  foam.colorNode=mix(side.mul(.457),vec3(.69,.902,1.08),smoothstep(.336,.85,crest)).mul(ao.mul(.67).add(.62))
  foam.opacityNode=wash.mul(rim).mul(smoothstep(.67,1,u.y).oneMinus())
  for(const e of course.events){
    if(course.vertical&&e.index>0)continue
    const y=waterline(course,e)
    const a=e.index===0?-27:e.start+.082
    const b=course.vertical?course.length+28:e.index===course.events.length-1?e.end+28:e.end+.082
    k.strip([[[-9.35,y,a],[9.35,y,a]],[[-9.35,y,b],[9.35,y,b]]],0xffffff,wet)
    if(e.index===0)continue
    const base=waterline(course,course.events[e.index-1])
    const dy=y-base
    if(dy<.01)continue
    k.box(0,base+dy*.5-.062,a,18.47,dy+.238,.527,0x151d3d,k.mat.ink)
    if(dy>.52){
      for(let j=-2;j<=2;j++){
        k.pad(j*1.315,base+dy*.46,a-.286,1.3,dy+.12,.121,.043,j%2?0x192449:0x1c2753,k.mat.paint)
      }
      for(let j=-2;j<=3;j++){
        const x=(j-.5)*1.315
        k.box(x,base+dy*.48,a-.366,.079,dy+.084,.105,0x314263,k.mat.metal)
        k.box(x,base+dy*.69,a-.428,.031,.135,.017,P.silver,k.mat.ink)
      }
      for(let i=0;i<3;i++)k.box(0,base+dy-.11-i*.102,a-.367,6.42,.042,.049,0x0f1833,k.mat.metal)
      k.box(0,base+.159,a-.361,6.91,.083,.05,0x324265,k.mat.metal)
      k.box(0,base+.097,a-.378,6.78,.023,.046,intense(0x2995ff,1.23),k.mat.light)
    }
    for(const d of [-1,1]){
      const tint=d<0?course.hue:course.accent
      k.box(d*5.96,y+.059,a,6.06,.124,.663,0x292d51,k.mat.metal)
      k.light(d*5.96,y+.019,a-.34,5.91,.039,.037,tint,1.56)
      const span=dy>.8?3.77:2.83
      for(const side of [-1,1]){
        const x=d*5.96+side*(span*.5+.26)
        k.box(x,y-dy*.5,a-.323,.35,dy+.123,.311,0x282e51,k.mat.metal)
        k.box(x,y-dy*.5,a-.491,.057,dy*.715,.035,intense(tint,1.08),k.mat.light)
      }
      if(dy<.37)continue
      const surface:[V3,V3][]=[]
      for(let j=0;j<=7;j++){
        const t=j/7,sz=a-.345-.381*t
        const h=y-.077-(dy-.055)*t*t
        surface.push([[d*5.96-span/2,h,sz],[d*5.96+span/2,h,sz]])
      }
      k.strip(surface,0xffffff,spill)
      const foamEdge:[V3,V3][]=[]
      for(let j=0;j<6;j++){
        const t=j/5,z=a-.669-.829*t*t,w=span*.559+t*.412
        const h=base+[.01,.142,.094,.046,.026,.008][j]
        foamEdge.push([[d*5.96-w,h,z],[d*5.96+w,h,z]])
      }
      k.strip(foamEdge,0xffffff,foam)
      k.rod([d*5.96-span/2,y-.042,a-.308],[d*5.96+span/2,y-.042,a-.308],.042,0x737699,k.mat.metal,6)
    }
  }
  k.bake(false,false)
  return {
    update(run:Run) {
      if(mirror)mirror.target.position.set(0,course.vertical?-1.42:waterline(course,run.e),-run.s)
    },
    dispose(){mirror?.dispose();wet.dispose();spill.dispose();foam.dispose()}
  }
}
