import * as T from 'three/webgpu'
import { attribute, vec3, float, sin, cos, pow, max, mix, color, uv, texture,
  positionLocal, cameraPosition, positionWorld, normalLocal, smoothstep, vertexColor } from 'three/tsl'
import type { Finishes } from './Finishes'
import { H, Kit, P, intense, type V3 } from './Kit'
import { DETAIL_LAYER } from '../render/Optics'
import { concertWave } from './ConcertWave'

/** One shared articulated group, mirrored for the two banks of the arena.
 * The shoulder, sleeve, forearm and lamp are rigidly attached. A different
 * pair of phases drives each person and each group of four seats. */
function makeGroup(f:Finishes,m:T.Material,small:boolean,spacing:number){
  const k=new Kit(f.roles,'Lower deck')
  const sleeves=[0x252340,0x692e63,0x26255f,0x344c6d]
  const skin=[0xb87175,0x91637a,0xac6c71,0xbc8096]
  const hair=[0x181935,0x4b2340,0x211c42,0x703949]
  const light=[P.rose,P.cyan,0xb985ff,P.cyan]
  const n=small?5:7
  for(let i=0;i<4;i++){
    const s=(i-1.5)*spacing
    const h=[1.57,1.49,1.67,1.59][i]
    const shoulder=h-.265
    const arm=i%2?-1:1
    const elbow:V3=[-.146,h-.074,s+arm*.225]
    const ph=[1.21,.36,3.83,5.49][i]
    const mark=(part:number)=>k.mark(m,'joint',elbow[1],-elbow[2],ph,part)
    mark(0)
    k.cone(0,shoulder-.235,s,.186,.157,.56,sleeves[i],m,7)
    k.bulb(.006,shoulder-.021,s,.15,.111,.227,sleeves[i],m,n)
    k.cylinder(-.019,h-.17,s,.076,.147,skin[i],m,5)
    k.bulb(-.036,h,s,.112,.156,.108,skin[i],m,n)
    k.bulb(.021,h+.064,s,.131,.126,.135,hair[i],m,n)
    if(i===1||i===3){
      k.bulb(.067,h-.019,s,.086,.194,.126,hair[i],m,n)
      if(i===1)k.bulb(.125,h+.131,s,.094,.1,.09,hair[i],m,5)
    }else if(i===0){
      k.bulb(-.093,h+.097,s,.129,.026,.13,hair[i],m,n)
    }
    // A shadow just below the near cheek and a rim along the fringe stop
    // faces becoming bright featureless spheres in the side angle.
    if(!small){
      k.bulb(-.142,h-.033,s,.013,.028,.042,0x442034,m,5)
      k.bulb(-.148,h+.05,s,.013,.015,.062,hair[i],m,5)
      k.bulb(-.118,h+.097,s,.045,.044,.104,hair[i],m,5)
    }
    const rest:V3=[-.185,shoulder-.135,s-arm*.221]
    k.rod([0,shoulder,s-arm*.169],rest,.069,sleeves[i],m,5)
    k.rod(rest,[-.27,shoulder+.037,s-arm*.084],.053,sleeves[i],m,5)
    k.bulb(-.27,shoulder+.034,s-arm*.084,.054,.062,.047,skin[i],m,5)
    k.rod([0,shoulder,s+arm*.158],elbow,.068,sleeves[i],m,5)
    k.bulb(...elbow,.067,.067,.066,sleeves[i],m,5)
    mark(1)
    const wrist:V3=[-.185,h+.18,s+arm*.196]
    const handle:V3=[-.194,h+.208,s+arm*.191]
    const tip:V3=[-.216,h+.405,s+arm*.17]
    k.rod(elbow,wrist,.051,i===3?skin[i]:sleeves[i],m,5)
    k.bulb(...handle,.052,.059,.054,skin[i],m,5)
    k.rod([-.182,h+.144,s+arm*.2],tip,.021,0xb5b6df,m,5)
    mark(2)
    k.bulb(...tip,.064,.071,.064,intense(light[i],3.87),m,6)
  }
  return (k.bake(false,false).children[0] as T.Mesh).geometry
}

export class Crowd {
  private people=new T.MeshBasicNodeMaterial()
  private photo=new T.MeshBasicNodeMaterial({side:T.DoubleSide,alphaTest:.47})
  private group:T.BufferGeometry
  private strips:T.Texture
  private compact:boolean
  private groups:number
  private rows:{s:number,mesh:T.Mesh,boxes:T.Box3[]}[]=[]
  private frustum=new T.Frustum()
  private mvp=new T.Matrix4()
  private camera:T.PerspectiveCamera
  constructor(f:Finishes,art:HTMLImageElement,private span:number,lanternNight=false) {
    this.camera=f.optics.camera
    this.compact=f.optics.hardware.low||f.optics.hardware.mobile
    this.groups=this.compact?8:10
    this.strips=new T.Texture(art)
    this.strips.colorSpace=T.SRGBColorSpace
    this.strips.needsUpdate=true
    this.strips.anisotropy=4
    this.photo.name='Spectators • terrace'
    this.people.name='Spectators • front row'
    const {now,gold,flow}=f.optics
    const two=texture(this.strips,uv())
    const tint=vertexColor().rgb
    const terrace=concertWave(f,positionLocal.z,positionLocal.y)
    const wash=sin(positionWorld.z.mul(.55).add(now.mul(2.21))).mul(.12).add(.77)
    const picture=two.rgb.mul(tint)
    const lum=picture.dot(vec3(.28,.5,.22))
    const illuminated=lum.mul(vec3(2.51,1.26,.27))
    const copper=lanternNight?.29:0
    const grading=gold.mul(.93-copper).add(copper)
    this.photo.colorNode=mix(picture,illuminated,grading).mul(wash).mul(terrace.drive).add(vec3(.002,.003,.008))
    this.photo.opacityNode=two.a

    this.group=makeGroup(f,this.people,this.compact,span/(this.groups*4))
    const j=attribute('joint','vec4'),seat=attribute('seat','vec4')
    const p=positionLocal
    const phase=j.z.add(seat.w)
    const rail=concertWave(f,seat.z.negate(),seat.y)
    const wave=rail.accent
    const cheer=now.mul(sin(phase.mul(10.43)).mul(.65).add(5.14)).add(phase.mul(6.76))
    const variation=cos(phase.mul(24.39))
    const angle=sin(cheer).mul(.57).add(wave.mul(.31)).add(variation.mul(.28)).mul(j.w.min(1))
    const y=p.y.sub(j.x),z=p.z.sub(j.y),c=cos(angle),s=sin(angle)
    const sway=cos(cheer.mul(.91)).mul(.043).add(wave.mul(.029))
    const bounce=sin(cheer.mul(1.76)).mul(.052).add(wave.mul(.072)).add(flow.mul(.041))
      .add(variation.mul(.113))
    const x=p.x.add(9.772).add(sin(phase.mul(3.07)).mul(.082)).mul(seat.x)
    const wy=y.mul(c).sub(z.mul(s)).add(j.x).add(bounce).add(seat.y)
    const wz=z.mul(c).add(y.mul(s)).add(j.y).add(sway).mul(seat.x).sub(seat.z)
    this.people.positionNode=vec3(x,wy,wz)

    const view=cameraPosition.sub(positionWorld).normalize()
    const n=normalLocal.mul(vec3(seat.x,1,seat.x))
    const edge=pow(max(float(.00001),n.dot(view).abs().oneMinus()),2.8)
    const wrap=n.y.mul(.066).add(.084)
    const lit=mix(color(0xdb5987),color(0x418cff),view.x.mul(.5).add(.5))
    const shine=mix(lit,color(0xff9a41),grading)
    const body=tint.mul(wrap).mul(vec3(.81,.69,1.17)).add(shine.mul(edge).mul(.084))
      .add(shine.mul(n.y.max(0)).mul(.026)).mul(rail.drive).add(vec3(.002,.002,.009))
    const normal=mix(tint,color(lanternNight?0xff932d:0x9356ff).mul(2.33),variation.mul(.18).add(.19))
    const energy=sin(cheer.mul(.577)).mul(.275).add(variation.mul(.29)).add(.79)
    const bulb=mix(normal,color(0xffa717).mul(4.96),grading).mul(rail.drive).mul(energy)
    this.people.colorNode=mix(body,bulb,smoothstep(1.12,1.96,j.w))
  }

  /** A cell is a single instanced draw even with both sides of the track. */
  addCell(root:T.Group,y:number,s:number,rng:()=>number) {
    const seats:number[]=[]
    for(const d of [-1,1])for(let i=0;i<this.groups;i++){
      const dz=this.span*((i+.5)/this.groups-.5)
      seats.push(d,y-.055+rng()*.16,s+dz,rng()*8)
    }
    const geo=new T.InstancedBufferGeometry()
    geo.index=this.group.index
    for(const [name,attr] of Object.entries(this.group.attributes))geo.setAttribute(name,attr)
    geo.setAttribute('seat',new T.InstancedBufferAttribute(new Float32Array(seats),4))
    geo.instanceCount=seats.length/4
    const mesh=new T.Mesh(geo,this.people)
    mesh.name='Concert rail'
    mesh.layers.set(DETAIL_LAYER)
    mesh.frustumCulled=false
    root.add(mesh)
    const boxes=[-1,1].map(d=>new T.Box3().setFromCenterAndSize(
      new T.Vector3(d*9.67,y+1.54,-s),new T.Vector3(1.11,1.91,this.span+.7)))
    this.rows.push({s,mesh,boxes})
  }

  /** Upright cutout rows, front-lit from the arena and staggered in depth.
   * Each row is occluded normally by the people and steps in front of it. */
  terrace(k:Kit,d:number,x:number,y:number,s:number,depth:number,high:boolean,rng:()=>number){
    const rows=Math.max(2,Math.floor(depth/(this.compact?1.26:.896)))
    for(let i=0;i<rows;i++){
      const u=(i+.4)/rows
      const w=this.span/5
      for(let j=0;j<5;j++){
        const ds=s+(j-2)*w
        const height=1.36+rng()*.27
        const power=(high?.142:.29)*(1-u*.33)*(.87+rng()*.27)
        const xPos=x+depth*.809*u+(j%2?.052:0)
        const yPos=y+.38+depth*.575*u+height*.48
        const flip=(i+j+(rng()>.63?1:0))%2===0
        k.card(d*xPos,yPos,ds,w+.157,height,intense(P.white,power),this.photo,
          flip?[.97,0,-.96,1]:[.015,0,.967,1],0,-d*H)
      }
    }
  }
  update(s:number) {
    const camera=this.camera
    this.frustum.setFromProjectionMatrix(this.mvp.multiplyMatrices(camera.projectionMatrix,camera.matrixWorldInverse),
      camera.coordinateSystem)
    for(const {mesh,boxes,s:at} of this.rows)mesh.visible=Math.abs(s-at)<(this.compact?24:32)&&
      (this.frustum.intersectsBox(boxes[0])||this.frustum.intersectsBox(boxes[1]))
  }
  dispose(){
    this.strips.dispose();this.photo.dispose();this.people.dispose();this.group.dispose()
  }
}
