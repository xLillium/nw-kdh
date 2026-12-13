import * as T from 'three/webgpu'
import { color, float, mix, vec3, vec2, uniform, texture, positionWorld, normalWorld,
  normalize, cameraPosition, dot, pow, max, sin, vertexColor, attribute, cos, normalLocal,
  modelNormalMatrix, positionLocal, output, vec4, smoothstep } from 'three/tsl'
import { cityBlocks, detailMap, paintGraphics, picture, surface } from './Art'
import { type Roles } from './Kit'
import { type Optics } from '../render/Optics'
import { flowerMask } from './Honmoon'
import { paperAndTile } from './Paper'
import { RouteLighting } from './RouteLight'

function studio() {
  const env=surface(1024,512,g=>{
    g.fillStyle='#10132b';g.fillRect(0,0,1024,512)
    const a=g.createLinearGradient(0,0,0,512)
    a.addColorStop(0,'#7683b3');a.addColorStop(.28,'#384063')
    a.addColorStop(.45,'#281565');a.addColorStop(.57,'#0c182f');a.addColorStop(1,'#482453')
    g.fillStyle=a;g.fillRect(0,0,1024,512)
    for(let i=0;i<8;i++){
      const x=i*128,w=i%2?34:87
      g.fillStyle=['#7abaff','#ff568b','#ffcae5','#504fff'][i%4]
      g.fillRect(x+14,171,w,69)
      g.fillStyle='#f8eeff';g.fillRect(x,80,113,30)
      g.fillStyle='#827cff';g.fillRect(x,343,94,14)
    }
  })
  env.mapping=T.EquirectangularReflectionMapping
  return env
}

export class Finishes {
  readonly roles:Roles
  readonly atlas:T.Texture
  readonly noise=detailMap(39,true)
  readonly normal=detailMap(187)
  readonly env=studio()
  readonly facade=cityBlocks()
  readonly lotus=flowerMask()
  readonly paperSheet=paperAndTile()
  readonly gold=uniform(0)
  readonly route:RouteLighting
  readonly left=uniform(new T.Vector3(0,-20,0))
  readonly right=uniform(new T.Vector3(0,-20,0))
  readonly root=uniform(new T.Vector3(0,-20,0))
  /** Seconds since the winning contact. Negative while the latch is open. */
  readonly sealAge=uniform(-1)
  readonly buzzer=uniform(new T.Vector2())
  private constructor(public optics:Optics,image:HTMLImageElement,logo:HTMLImageElement) {
    const {flow,now,scene}=optics
    this.atlas=paintGraphics(image,logo)
    this.noise.anisotropy=2;this.normal.anisotropy=4
    scene.environment=this.env
    scene.environmentIntensity=.58
    const metal=new T.MeshStandardNodeMaterial({vertexColors:true,metalness:.71,roughness:.265})
    const paint=new T.MeshStandardNodeMaterial({vertexColors:true,metalness:.16,roughness:.39})
    const cloth=new T.MeshStandardNodeMaterial({vertexColors:true,metalness:.065,roughness:.62})
    const ink=new T.MeshBasicMaterial({vertexColors:true})
    const light=new T.MeshBasicNodeMaterial({vertexColors:true})
    light.colorNode=vec3(float(1).add(flow.mul(.17)))
    this.route=new RouteLighting(optics)
    const signals=this.route.material
    const glass=new T.MeshBasicNodeMaterial({transparent:true,opacity:.32,side:T.DoubleSide,depthWrite:false})
    const view=normalize(cameraPosition.sub(positionWorld))
    const rim=pow(max(float(.0001),float(1).sub(dot(view,normalWorld).abs())),2)
    glass.colorNode=mix(color(0x324ede),color(0x74ebff),rim)
    glass.opacityNode=rim.mul(.28).add(.18)
    const decals=new T.MeshBasicNodeMaterial({map:this.atlas,vertexColors:true,alphaTest:.47,polygonOffset:true,
      polygonOffsetFactor:-.65,polygonOffsetUnits:-1})
    const facades=new T.MeshBasicNodeMaterial({map:this.facade,vertexColors:true})
    // Broad moving billboard reflections in the glass. The mullions and
    // office details remain in their own texture space as the view turns.
    const reflect=normalWorld.mul(dot(normalWorld,view).mul(2)).sub(view)
    const glint=pow(max(float(.00001),sin(reflect.x.mul(4.5).add(reflect.z.mul(7.7)).add(.34))),8)
    const hue=mix(color(0xff4196),color(0x33b8ff),sin(positionWorld.z.mul(.083)).mul(.5).add(.5))
    const factor=glint.mul(.197).add(rim.mul(.19)).add(.021)
    facades.colorNode=texture(this.facade).rgb.add(hue.mul(factor).mul(view.y.abs().mul(.48).add(.29)))
    // Break up the long wet lanes with rubber granulation and shallow pools of sheen.
    const wp=positionWorld.xz.add(vec2(positionWorld.y.mul(.18),positionWorld.y.mul(.63)))
    const grain=texture(this.noise,wp.mul(.077)).r
    paint.roughnessNode=grain.mul(.27).add(.195)
    paint.normalMap=this.normal;paint.normalScale.set(.27,.27)
    this.normal.repeat.set(3.2,3.2)
    cloth.bumpMap=this.noise;cloth.bumpScale=.022
    // The matte rubber, shallow films of rain and metallic trim break the
    // stadium lights differently. Water gathers in low points in world
    // space, so highlights continue across adjacent precast panels.
    const runway=new T.MeshStandardNodeMaterial({vertexColors:true,metalness:.176})
    runway.normalMap=this.normal;runway.normalScale.set(.23,.27)
    const small=texture(this.noise,wp.mul(vec2(1.86,3.68))).x
    const track=texture(this.noise,wp.mul(vec2(.343,.701))).r
    const film=smoothstep(.456,.672,track.mul(.68).add(small.mul(.075)).add(grain.mul(.245)))
    const laneRoughness=mix(float(.477),float(.154),film).add(small.mul(.114))
    runway.roughnessNode=laneRoughness
    const wear=small.mul(.28).add(.84)
    const rain=mix(vec3(1),vec3(.62,.67,.806),film)
    runway.colorNode=rain.mul(wear)
    const wall=mix(color(0x20ddff),color(0xfa007c),smoothstep(-2,2,positionWorld.x))
    const bank=smoothstep(.61,2.95,positionWorld.x.abs())
    const shimmer=sin(wp.y.mul(.681).add(reflect.z.mul(21.54)).add(track.mul(1.98))).mul(.37).add(.628)
    const fresnel=pow(max(float(.002),view.y.abs().oneMinus()),2)
    const laneLight=wall.mul(bank).mul(film.mul(.133).add(.016)).mul(shimmer)
      .add(vec3(.07,.08,.189).mul(fresnel).mul(track))
    runway.emissiveNode=laneLight
    // The buzzer sends a circular wave through the finish deck. The
    // proximity masks below darken the pattern under both boots.
    const summit=runway.clone()
    const delta=positionWorld.xz.sub(this.buzzer)
    const radial=delta.length()
    const age=this.sealAge
    const head=age.mul(4.32).sub(radial)
    const on=smoothstep(-.17,.034,head)
    const wave=smoothstep(.018,.103,head.abs()).oneMinus().mul(1.94)
      .add(smoothstep(.002,.25,head.sub(.24).abs()).oneMinus().mul(.48))
    const halo=smoothstep(.012,.049,radial.sub(.502).abs()).oneMinus()
    const motif=texture(this.lotus,delta.mul(.212).add(.5)).rgb
    const inked=motif.r.mul(vec3(1.41,.63,.064)).add(motif.g.mul(vec3(2.42,1.52,.38)))
      .add(motif.b.mul(vec3(.63,.268,.044)))
    const pulse=sin(age.mul(5.32).sub(radial.mul(4.24))).mul(.114).add(.65)
    const gleam=halo.mul(.32).add(on.mul(halo).mul(1.65)).add(wave)
    const glow=vec3(1,.51,.051).mul(gleam).add(inked.mul(on.mul(pulse).add(.023)))
    summit.emissiveNode=laneLight.mul(.67).add(glow)
    summit.colorNode=rain.mul(wear).mul(on.mul(.57).oneMinus())
    summit.roughnessNode=laneRoughness.add(.108)
    const paper=new T.MeshBasicNodeMaterial({map:this.paperSheet,vertexColors:true})
    // Each drum has a distinct axle, phase and angular speed. Rotate the
    // actual striped shells in one vertex batch on both rendering backends.
    const rotor=new T.MeshStandardNodeMaterial({vertexColors:true,metalness:.18,roughness:.36})
    const axle=attribute('axle','vec4')
    const angle=now.mul(axle.z).add(axle.w),c=cos(angle),s=sin(angle)
    const spin=(p:typeof normalLocal)=>vec3(p.x,p.y.mul(c).sub(p.z.mul(s)),p.z.mul(c).add(p.y.mul(s)))
    const pivot=vec3(0,axle.xy)
    rotor.positionNode=spin(positionLocal.sub(pivot)).add(pivot)
    rotor.normalNode=normalize(modelNormalMatrix.mul(spin(normalLocal)))
    // Contact darkening reads the solved soles and the support point,
    // including moving and inclined obstacles, even without shadow maps.
    const foot=(v:typeof this.left)=>{
      const local=positionWorld.sub(v).mul(vec3(4.44,4.35,3.02))
      const d=local.dot(local)
      const core=d.oneMinus().saturate()
      return core.mul(core).mul(.61).add(d.mul(.426).oneMinus().saturate().mul(.192))
    }
    const ground=positionWorld.sub(this.root).mul(vec3(1.49,2.21,1.15))
    const heel=max(foot(this.left),foot(this.right))
    const weight=ground.dot(ground).oneMinus().saturate()
    const ao=heel.oneMinus().mul(weight.mul(weight).mul(.294).oneMinus())
    for(const material of [runway,summit,paint,cloth,decals,rotor,metal])
      material.outputNode=vec4(output.rgb.mul(ao),output.a)
    this.roles={metal,paint,ink,light,cloth,signals,glass,decals,facades,paper,rotor,runway,summit}
    for(const [name,mat] of Object.entries(this.roles))mat.name=name
    metal.colorNode=vertexColor().rgb
    metal.vertexColors=false
  }
  static async load(optics:Optics){
    const [image,logo]=await Promise.all([
      picture('art/stadium.webp'),picture('art/mark.webp'),
      document.fonts.load('italic 800 24px Sprint'),document.fonts.load('32px Hangul','루미')
    ])
    return new Finishes(optics,image,logo)
  }
  dispose() {
    for(const t of [this.atlas,this.noise,this.normal,this.env,this.facade,this.lotus,this.paperSheet])t.dispose()
    for(const m of Object.values(this.roles))m.dispose()
  }
}
