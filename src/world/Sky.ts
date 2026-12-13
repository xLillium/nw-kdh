import * as T from 'three/webgpu'
import { color, float, vec3, mix, uv, positionLocal, texture, sin, cos, smoothstep, pow, max } from 'three/tsl'
import type { Course } from '../run/courses'
import { createSeededRandom } from '../utils/random'
import { Kit, H, TAU, type V3 } from './Kit'
import { picture } from './Art'
import { Finishes } from './Finishes'
import { honmoon } from './Honmoon'

/** Independently curved sky ribbons in a scalloped, broken diamond weave.
 * A second layer of individual glass facets catches travelling highlights. */
function canopy(f:Finishes,course:Course,group:T.Group){
  const {now,flow,gold}=f.optics
  const lattice=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false})
  lattice.name='Honmoon • moving silk'
  const v=positionLocal
  const pulse=v.x.mul(.114).add(v.y.mul(.126)).add(now.mul(.98))
  const spectrum=mix(color(0xeb197b),color(0x773aff),sin(pulse).mul(.5).add(.5))
  const pearl=mix(spectrum,color(0x31f8ff),smoothstep(.69,1,cos(pulse.mul(1.379))))
  const warm=mix(color(0xff9b29),color(0xffef91),sin(pulse.mul(.56)).mul(.5).add(.5))
  const sheen=pow(max(float(.00001),sin(pulse.mul(1.5))),15)
  lattice.colorNode=mix(pearl,warm,gold).mul(sheen.mul(2.4).add(1.3).add(flow.mul(.56)))
  const strength=[.26,.105,.52,.126][course.site]
  const settle=smoothstep(.044,.873,f.sealAge).mul(.961).oneMinus()
  lattice.opacityNode=float(strength).add(flow.mul(.081)).mul(smoothstep(-10,6,v.y)).mul(settle)
  const film=new T.MeshBasicNodeMaterial({side:T.DoubleSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false})
  film.name='Honmoon • glass facets'
  film.colorNode=mix(pearl,warm,gold).mul(1.5)
  film.opacityNode=sin(v.x.mul(.16).sub(v.y.mul(.285)).add(now)).mul(.5).add(.5)
    .mul(float(.048).add(sheen.mul(.28))).mul(smoothstep(-10,5,v.y)).mul(strength*1.86).mul(settle)
  const k=new Kit(f.roles,'Sky • five-colour silk',group)
  const rand=createSeededRandom(706)
  const count=38
  // Arc centre lies well below the horizon. Curved hems stay continuous
  // between the individual broken cells.
  for(const z of [1,-1]){
    const radius=[117,131,105,143][course.site]
    const site=(a:number,height:number,depth=0):V3=>[
      Math.sin(a)*(radius+height)+14,Math.cos(a)*(radius+height)-67+Math.sin(1.47*a+course.site)*12,
      z*(101+depth-Math.abs(a)*16)]
    const t=(i:number)=>-1.22+i*2.44/count
    for(let j=0;j<=5;j++){
      const rows:[V3,V3][]=[]
      for(let i=0;i<=count*3;i++){
        const a=t(i/3),r=(j-2.4)*2.5+.45*Math.sin(5.2*a+j)
        rows.push([site(a,r),site(a,r+(j===0||j===5?.18:.049))])
      }
      k.strip(rows,0xffffff,lattice)
    }
    const spots:V3[][]=[]
    for(let j=0;j<=3;j++){
      const row:V3[]=[]
      for(let i=0;i<=count;i++) {
        const a=t(i+.5*(j%2)+(rand()-.5)*.49)
        const r=(j-1.5)*3.91+rand()*1.9-.94
        const point=site(a,r,rand()*3-1.5)
        row.push(point)
        if(point[1]<-3)continue
        if(i>0)k.rod(row[i-1],point,.048,0xffffff,lattice,3)
        if(j>0&&i>0){
          const prev=spots[j-1]
          k.rod(point,prev[i],.076,0xffffff,lattice,3)
          if(rand()>.15)k.rod(point,prev[i-1],.047,0xffffff,lattice,3)
          if(rand()>.22)k.strip([[prev[i-1],point],[prev[i],point]],0xffffff,film)
          if(rand()>.65) {
            const [x,y,s]=point
            k.strip([[[x-.29,y,s],[x,y-1.85,s]],[[x,y+1.85,s],[x+.29,y,s]]],0xffffff,lattice)
          }
        }
      }
      spots.push(row)
    }
  }
  k.bake(false,false)
  return [lattice,film]
}

export async function skyline(f:Finishes,course:Course,parent:T.Object3D) {
  const centre=new T.Group()
  centre.name='Skyline • Seoul'
  const {gold,now}=f.optics
  const panorama=new T.MeshBasicNodeMaterial({side:T.DoubleSide,depthWrite:false,fog:false})
  const path=['seoul','namsan','rift','hangang'][course.site]
  const sky=new T.Texture(await picture('art/'+path+'.webp'))
  sky.colorSpace=T.SRGBColorSpace;sky.needsUpdate=true
  sky.wrapS=T.MirroredRepeatWrapping
  sky.anisotropy=4
  const sceneMap=texture(sky,uv())
  const night=course.site===3?vec3(1.02,1.04,1.13):course.site===1?vec3(.92,1.1,1.13):course.site===2?vec3(1.12,.84,1.15):vec3(.91,.97,1.16)
  const blaze=smoothstep(.1,.48,uv().y.sub(.34).abs()).oneMinus()
  const warmth=course.site===2?gold.mul(.21).add(smoothstep(.16,1.06,f.sealAge).mul(.79)):gold.mul(course.site===3?.24:.61)
  const ray=smoothstep(.018,.28,sceneMap.r.sub(sceneMap.g))
  const fire=sceneMap.r.mul(vec3(1.87,.626,.071)).add(sceneMap.g.mul(.81))
  const daybreak=mix(sceneMap.rgb.mul(vec3(1.32,1.19,1)),fire,ray.mul(course.site===2?1:.54))
  // Take the house down behind the seal. The narrow, bright rim of the
  // cloud bank survives even at the darkest point of the last reveal.
  const nightfall=smoothstep(.15,.83,f.sealAge)
  const dim=nightfall.mul([.59,.48,.916,.269][course.site]).oneMinus()
  const lit=mix(sceneMap.rgb.mul(night),daybreak,warmth).mul(1.13).mul(dim)
    .add(vec3(.038,.018,.005).mul(blaze).mul(warmth).mul(dim))
    .add(vec3(.004,.002,.009).mul(sin(now.mul(.15)).mul(.15).add(.85)))
  // Fade the upper edge of the city into a continuous zenith. A finite
  // open cylinder showed its end cap on a high bar release and in photos.
  const pole=mix(color([0x151447,0x041d3e,0x281035,0x243b80][course.site]),color(0x261939),warmth).mul(dim)
  panorama.colorNode=mix(lit,pole,smoothstep(.842,1.3,uv().y))
  const radius=252
  const horizon=[.225,.292,.074,.223][course.site]
  const angleOffset=[.619,.547,.462,.609][course.site]
  const angularWidth=[3.24,3.54,3.17,3.19][course.site]
  const ratio=[1.046,1.078,1.17,1.06][course.site]
  const v:number[]=[],u:number[]=[],ix:number[]=[]
  const elevation=[-H,-1.05,-.765,-.545,-.35,-.24,-.12,0,.135,.258,.365,.475,.58,.673,.78,.88,1.05,1.26,H]
  const bands=elevation.length
  for(let i=0;i<=112;i++){
    const a=TAU*(i/112-.5)
    // Close the rear seam without changing the hero composition ahead.
    const correction=T.MathUtils.smoothstep(Math.abs(a),1.63,Math.PI)
    const tx=angleOffset+a*T.MathUtils.lerp(1/angularWidth,1/Math.PI,correction)
    for(const angle of elevation) {
      const r=radius*Math.cos(angle)
      v.push(r*Math.sin(a),radius*Math.sin(angle),-r*Math.cos(a))
      u.push(tx,T.MathUtils.clamp(horizon+Math.tan(angle)/ratio,-1.2,2))
    }
    if(i>0)for(let j=0;j<bands-1;j++){
      const k=bands*i+j
      ix.push(k-bands,k-bands+1,k,k,k-bands+1,k+1)
    }
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(v,3));geo.setAttribute('uv',new T.Float32BufferAttribute(u,2))
  geo.setIndex(ix)
  const skyline=new T.Mesh(geo,panorama)
  skyline.renderOrder=-18;skyline.frustumCulled=false
  centre.add(skyline)
  const canopyMats=[...canopy(f,course,centre),honmoon(f,course,centre)]
  parent.add(centre)
  return {
    reflection:{texture:sky,origin:angleOffset,span:angularWidth,horizon,ratio},
    update(camera:T.PerspectiveCamera){
      centre.position.copy(camera.position)
      centre.rotation.y=Math.sin(now.value*.024)*.013
    },
    dispose(){panorama.dispose();sky.dispose();canopyMats.forEach(x=>x.dispose())}
  }
}


/** A local light rig follows the athlete. Scenery uses baked graphic accents,
 * leaving only the athlete and major props in the narrow shadow frustum. */
export class Lights {
  key=new T.DirectionalLight(0xffece4,2.4)
  back=new T.DirectionalLight(0x568bff,3.8)
  pink=new T.DirectionalLight(0xff3d8d,2.63)
  wash=new T.HemisphereLight(0xe4ddff,0xa670be,1.1)
  group=new T.Group()
  constructor(public f:Finishes) {
    const {scene,hardware}=f.optics
    scene.fog=new T.FogExp2(0x29235c,.0185)
    this.group.add(this.key,this.key.target,this.back,this.pink,this.wash)
    this.group.name='Stadium keys'
    this.back.position.set(-5,3.4,-5.7)
    this.pink.position.set(6,1.1,-3.3)
    this.key.castShadow=!hardware.low
    const shadow=this.key.shadow
    // Both the pool and the main camera use the same local light space.
    // One skinning/shadow pass is sufficient for the two views.
    shadow.autoUpdate=false
    shadow.mapSize.setScalar(hardware.mobile?768:1536)
    Object.assign(shadow.camera,{left:-6,right:6,top:7,bottom:-7,near:.2,far:29})
    shadow.camera.updateProjectionMatrix()
    shadow.normalBias=.018;shadow.bias=-.00019;shadow.radius=2
    scene.add(this.group)
  }
  update(x:number,y:number,s:number,flow:number,gold:number,district:number) {
    this.key.shadow.needsUpdate=true
    this.key.target.position.set(x,y+.9,-s-1.54)
    this.key.position.set(x-4.1,y+8.92,-s+3.46)
    const mist=this.f.optics.scene.fog as T.FogExp2
    mist.color.setHex([0x22245c,0x0b3452,0x41194b,0x865d92][district])
    mist.density=[.0164,.0157,.0207,.0142][district]
    this.key.color.setHex([0xffece4,0xffddaf,0xffcadc,0xffddbf][district])
    this.back.color.setHex([0x568bff,0x30d6ed,0x8d79ff,0xd3caff][district])
    this.pink.color.setHex([0xff3d8d,0xff7443,0xff1674,0xff7553][district])
    this.key.intensity=(district===3?2.45:2.32)+gold*.45
    this.back.intensity=3.08+flow*.52
    this.pink.intensity=2.28+Math.sin(s*.42)*.27+flow*.46
    this.wash.intensity=(district===3?1.31:1.09)+flow*.16
    this.f.gold.value=gold
  }
  dispose(){this.key.shadow.dispose();this.group.removeFromParent()}
}
