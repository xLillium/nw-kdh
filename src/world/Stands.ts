import * as T from 'three/webgpu'
import { attribute, vec3, float, sin, cos, pow, max, mix, color, uv, texture,
  positionLocal, cameraWorldMatrix, cameraPosition, smoothstep, vec4, vertexColor } from 'three/tsl'
import type { Course } from '../run/courses'
import type { Finishes } from './Finishes'
import { picture, decal, DECAL } from './Art'
import { createSeededRandom } from '../utils/random'
import { H, P, TAU, Kit, intense } from './Kit'
import { Crowd } from './Crowd'
import { concertWave } from './ConcertWave'
import { jumbotron } from './Jumbotron'
import { procession } from './Procession'
import { peakHall } from './PeakHall'
import { board, curvedScreen, lantern, pavilion, stadiumLights, truss } from './Architecture'

type Bulb={x:number,y:number,s:number,r:number,c:number,ph:number}
type Cell={s:number,root:T.Group}

/** Cap the raked decks at each aisle. Their undersides and railings show
 * up clearly when the camera drops to the waterline between tiers. */
function aisle(k:Kit,d:number,x:number,y:number,s:number,span:number,depth:number,accent:number){
  const width=depth*.818,dy=depth*.575
  for(const end of [-1,1]){
    const z=s+end*(span*.5-.026)
    const a=d*x,b=d*(x+width)
    k.strip([[[a,y-.33,z],[a,y+.046,z]],[[b,y-.33,z],[b,y+dy+.08,z]]],0x111930,k.mat.ink,d===end)
    k.rod([a,y+.01,z],[b,y+dy+.031,z],.085,0x293051,k.mat.ink,5)
    k.rod([a,y+.18,z],[b,y+dy+.192,z],.031,intense(accent,.91),k.mat.light,4)
    k.rod([a,y+.681,z],[b,y+dy+.703,z],.035,0x7284a5,k.mat.metal,4)
    for(let i=0;i<4;i++){
      const u=i/3,p=a+(b-a)*u,c=y+u*dy
      k.rod([p,c,z],[p,c+.69,z],.038,0x474774,k.mat.metal,4)
    }
  }
  k.box(d*(x+width),y+dy*.5-.117,s,.098,dy+.34,span,0x0d152e,k.mat.ink)
}

function lightField(f:Finishes,points:Bulb[],root:T.Object3D) {
  const pos:number[]=[],tex:number[]=[],phase:number[]=[],colour:number[]=[],ix:number[]=[]
  const c=new T.Color()
  for(const p of points){
    const base=pos.length/3
    c.setHex(p.c)
    for(const [u,v] of [[0,0],[1,0],[0,1],[1,1]]){
      pos.push(p.x,p.y,-p.s);phase.push(p.ph,p.r)
      tex.push(u,v);colour.push(c.r,c.g,c.b)
    }
    ix.push(base,base+1,base+2,base+2,base+1,base+3)
  }
  const geo=new T.BufferGeometry()
  geo.setAttribute('position',new T.Float32BufferAttribute(pos,3))
  geo.setAttribute('uv',new T.Float32BufferAttribute(tex,2))
  geo.setAttribute('color',new T.Float32BufferAttribute(colour,3))
  geo.setAttribute('pulse',new T.Float32BufferAttribute(phase,2));geo.setIndex(ix)
  const m=new T.MeshBasicNodeMaterial({transparent:true,blending:T.AdditiveBlending,depthWrite:false,side:T.DoubleSide})
  m.name='Fans • light sticks'
  const {flow,now,gold}=f.optics
  const p=attribute('pulse','vec2'),u=uv().sub(.5),t=now.mul(p.x.mul(.4).add(3.1)).add(p.x.mul(84))
  const {accent:wave,drive}=concertWave(f,positionLocal.z,positionLocal.y)
  const blink=pow(max(float(.00001),cos(p.x.mul(125).add(now.mul(3.5)))),54).mul(f.optics.show)
  const reach=flow.mul(.14).add(.08)
  const movement=vec3(sin(t).mul(.08),wave.mul(reach).add(sin(t.mul(2)).mul(.065)),cos(t).mul(.173))
  const facing=cameraWorldMatrix.mul(vec4(u.mul(p.y).mul(blink.mul(.65).add(.89)),0,0)).xyz
  m.positionNode=positionLocal.add(facing).add(movement)
  const fade=float(1).sub(u.length().mul(2)).saturate()
  const core=pow(fade,10).mul(4.23)
  const glow=pow(fade,2.9).mul(.228)
  const star=pow(float(1).sub(u.x.mul(u.y).abs().mul(145)).saturate(),4).mul(fade).mul(blink)
  const col=mix(vertexColor().rgb,color(0xffab0c).mul(1.37),gold)
  const response=flow.mul(.53).add(.71).add(sin(t).mul(.235)).mul(drive)
  const distance=positionLocal.z.sub(cameraPosition.z).abs()
  const visibility=smoothstep(42,84,distance).oneMinus()
  m.colorNode=col.mul(response).mul(visibility).mul(core.add(glow).add(star)).mul(blink.mul(1.7).add(1))
  const mesh=new T.Mesh(geo,m)
  mesh.frustumCulled=false;mesh.name='Concert wave'
  root.add(mesh)
  return m
}

/** A dark, raked seating bowl supports several tiers of standing spectators. */
export async function makeStands(f:Finishes,course:Course,root:T.Object3D) {
  const compact=f.optics.hardware.mobile||f.optics.hardware.low
  const rnd=createSeededRandom(367+course.id)
  const [image,terraceArt]=await Promise.all([picture('art/fans.webp'),picture('art/terrace.webp')])
  const faces=new T.Texture(image);faces.colorSpace=T.SRGBColorSpace;faces.needsUpdate=true
  faces.anisotropy=4;faces.wrapS=T.MirroredRepeatWrapping
  const {now,gold}=f.optics
  const mat=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  mat.name='Grandstand • upper bowl'
  const base=texture(faces,uv()).rgb
  const lum=base.dot(vec3(.32,.44,.24))
  const wash=sin(positionLocal.z.mul(.44).add(now.mul(2.62))).mul(.17).add(.82)
  const depth=uv().y.mul(-.085).add(.186)
  mat.colorNode=mix(base,lum.mul(vec3(1.46,.68,.12)),gold.mul(.89)).mul(depth).mul(wash)
    .add(vec3(.002,.003,.01))
  const cells:Cell[]=[],bulbs:Bulb[]=[]
  const span=25.2
  const audience=new Crowd(f,terraceArt,span,course.id===1)
  const processionLights=course.id===1?procession(f,course):undefined
  const stage=course.id===1?peakHall(f,course,compact):undefined
  const screens=course.id!==1?jumbotron(f):undefined
  const shrine=new Kit(f.roles,'Dancheong hall')
  const lodge=new Kit(f.roles,'Rooftop gallery')
  pavilion(shrine,0,0,0,17.92,9.37,course,!compact)
  pavilion(lodge,0,0,0,10.42,7.2,course,false)
  for(let n=-1;n*span<=course.length+19;n++){
    const s=(n+.5)*span
    const ev=course.events.find(o=>o.end>s)??course.events.at(-1)!
    const y=course.vertical?0:ev.y+(ev.kind==='rope'?1:0)
    const k=new Kit(f.roles,'Stands • '+n,root)
    const {ink,metal,decals}=k.mat
    for(const d of [-1,1]){
      const x=d*9.34,c=d===-1?course.hue:course.accent
      const light=intense(c,1.3)
      // Varied bowl elevations leave a view through to the district on either
      // side. The near lane stays continuous and the route reads against dark trim.
      const block=(n+(d<0?1:4)+20)%6
      const packed=(block===2||block===5||course.site===2&&block===3)
      const open=block===0||block===3
      const band=course.id===1?0xf9ac4b:c
      const depth=open&&!packed?4.08:5.72
      const terrace=depth*.575
      const lip=1.04+terrace
      const topX=9.73+depth*.818
      k.box(x,y-2.23,s,1.18,5.91,span+.036,0x0c1128,ink)
      k.box(x,y-.354,s,1.31,1.62,span,0x141737,metal)
      k.box(x,y+.69,s,.98,.44,span,0x101126,ink)
      k.light(x-d*.671,y-.81,s,.063,.078,span,c,1.4)
      k.light(x-d*.671,y-.64,s,.019,.023,span,c,1.05)
      k.light(x-d*.548,y+.84,s,.042,.032,span,band,1.78)
      const labels=[DECAL.rush,DECAL.huntr,DECAL.rumi,DECAL.cheer,DECAL.city,course.id===1?DECAL.tower:DECAL.seoul]
      for(let j=0;j<4;j++){
        const bs=s-(1.5-j)*span/4
        const hasScreen=(j+block)%2===0
        if(hasScreen){
          const ad=labels[(j+n+7+(d===1?2:0))%6]
          k.box(x-d*.696,y+.121,bs,.127,1.31,5.86,0x070b1f,metal)
          k.card(x-d*.766,y+.118,bs,5.56,1.1,intense(P.white,.71),decals,decal(ad),0,-d*H)
          k.light(x-d*.775,y+.118,bs+2.848,.04,1.07,.041,c,1.77)
          k.light(x-d*.775,y+.118,bs-2.848,.04,1.07,.041,c,1.77)
        }else{
          // Diffused LED slashes on the camera side of blank rail sections.
          k.card(x-d*.683,y+.043,bs,4.76,.52,intense(c,.63),decals,decal(DECAL.pattern),0,-d*H)
          for(const j of [-1,1])k.light(x-d*.687,y+.043+j*.41,bs,.055,.028,5.99,c,1.43)
        }
        k.box(x-d*.62,y-.29,bs-3.15,.149,2.1,.128,P.ink,metal)
        k.box(x,y+1.012,bs,.096,.51,.08,P.black,metal)
      }
      k.rod([x,y+1.227,s-span/2],[x,y+1.227,s+span/2],.041,0x4a4b70)
      if(course.site===3&&d<0)continue
      const xx=d*(9.73+depth*.409)
      k.box(xx,y-.87,s,depth*.84,3.54,span+.04,0x11142f,ink)
      k.card(xx,y+1.07+terrace/2,s,span+.057,depth,intense(P.white,1),mat,
        [block%2?.052:.971,.034,block%2?.925:-.92,.892],-.955,-d*H)
      k.box(d*topX,y+lip-.18,s,.48,.64,span+.07,0x11142e,metal)
      k.light(d*(topX-.271),y+lip+.07,s,.041,.045,span,c,1.31)
      k.box(d*(topX+2),y+lip-1.11,s,4.25,2.03,span+.09,0x191733,ink)
      aisle(k,d,9.73,y+1.068,s,span,depth,band)
      audience.terrace(k,d,10.05,y+.14,s,depth,false,rnd)
      if(packed) {
        aisle(k,d,topX+.365,y+lip+.035,s,span,5.3,band)
        audience.terrace(k,d,topX+.48,y+lip-.75,s,5.3,true,rnd)
        k.card(d*(topX+2.5),y+lip+1.61,s,span+.03,5.3,0xffffff,mat,[.13,.14,.86,.75],-.93,-d*H)
        k.box(d*(topX+4.77),y+lip+3,s,.62,.65,span,0x202642,metal)
        k.light(d*(topX+4.42),y+lip+3.16,s,.027,.059,span,c,1.48)
      }
      const lights=(compact?64:148)*(packed?1.64:open?.81:1)
      for(let j=0;j<lights;j++){
        const row=rnd()*(packed?1.81:1),p=s-span/2+span*rnd()
        const ox=row<1?9.73+row*depth*.804:topX+.13+(row-1)*5.05
        const oy=row<1?1.881+row*terrace:lip+1+(row-1)*3.53
        bulbs.push({x:d*ox,y:y+oy,s:p,r:.41+rnd()*.39,c:rnd()>.46?c:rnd()>.3?P.white:P.violet,ph:rnd()*TAU})
      }
      // Floodlight clusters are deliberately staggered across the rail instead
      // of lining both sides with identical paired masts.
    // At the summit leave a break in the line of floodlights for the
    // podium camera. The roof lights frame the sides of the close-up.
    const py=y+(packed?10.33:8.51),ts=s+span*.49
    if((n+(d<0?17:18))%3!==0 && Math.abs(ts-course.length)>10.5){
        const tx=x+d*(open?2.16:.75)
        truss(k,[tx,y-.85,ts],[tx,py,ts],.57,P.steel,1.5)
        k.light(tx-.28*d,(py+y)/2,ts+.28,.048,py-y,.055,c,1.12)
        for(const l of [.64,1,.95,1.12])k.light(tx,y+(py-y)*l-.98,ts,.72,.106,.72,c,1.78)
        stadiumLights(k,d,tx-.35*d,py-.79,ts,c)
      }
      const painted=!!stage&&(block===1||n===9&&d<0)
      const hall=course.id===1&&!open||course.id===0&&block===2||painted
      if(hall){
        const floor=lip+(packed?2.43:.17)+(painted?.61:0)
        const gx=topX+(packed?6.48:3.37)
        k.box(d*gx,y+floor-2.7,s,8.74,4.84,18.3,0x171932,ink)
        k.include(painted?stage!.hall:shrine,d*gx,y+floor,s,-d*H)
        if(course.id===1&&block!==2){
          k.include(lodge,d*(gx+1.1),y+floor+(painted?5.28:4.3),s,-d*H)
        }
        for(const side of [-1,1]){
          const ls=s+side*9.97,lx=d*(topX+.46)
          k.cylinder(lx,y+lip+1.51,ls,.085,3.24,0x572a43,metal)
          k.box(lx,y+lip+3,ls,.15,.13,1.47,0x703346)
          lantern(k,lx,y+lip+2.9,ls+.49,.28)
          lantern(k,lx,y+lip+2.9,ls-.49,.28)
        }
      } else if(block===1||block===4||course.site===2&&block===2) {
        const show=block===1?DECAL.photo:block===4?DECAL.banner:DECAL.nightPhoto
        const gx=d*(topX+1.53)
        const broadcast=block===1||block===2&&d>0
        if(course.id!==1)curvedScreen(k,d,gx,y+lip+4.18,s,16.9,6.27,show,
          broadcast?screens?.add(k.group,gx,y+lip+4.18,s):undefined)
        else board(k,d,gx,y+lip+3.43,s,13.4,5.1,show,1.05)
      } else if(course.id===1){
        k.include(lodge,d*(topX+4.16),y+lip-.52,s+5.25,-d*(H-.13))
      }
      for(let j=0;j<3;j++){
        const ds=s+(j-1)*7.4
        k.rod([d*7.61,y-1.42,ds],[d*7.61,y-.99,ds],.13,P.ink,k.mat.metal,6)
        k.bulb(d*7.61,y-1,ds,.122,.043,.122,light,k.mat.light,6)
      }
    }
    processionLights?.add(k,n*span,(n+1)*span)
    audience.addCell(k.group,y,s,rnd)
    cells.push({s,root:k.bake(false,false)})
  }
  const halo=lightField(f,bulbs,root)
  return {
    screens,
    update(s:number) {
      for(const c of cells)c.root.visible=c.s>s-47&&c.s<s+(compact?68:96)
      audience.update(s)
    },
    dispose(){
      mat.dispose();audience.dispose();faces.dispose();halo.dispose()
      processionLights?.dispose();screens?.dispose();stage?.dispose()
    }
  }
}
