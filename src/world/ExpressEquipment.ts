import * as T from 'three/webgpu'
import { H, Kit, P, intense, TAU, type V3 } from './Kit'
import { gantry, truss } from './Architecture'
import { type Course, type Event, type Mark, padAt, smooth } from '../run/courses'
import type { Run } from '../run/Run'
import { routeLight } from './RouteLight'
import { decal,DECAL } from './Art'
import { STAMP } from './MetroArt'
import { GATE, TURNSTILES, turnAngle } from '../run/station'
import { GRIP_HEIGHT, STAIR_SEGMENTS, TANK, anchor, boardHalfWidth, boardPoint, stillDeck } from '../run/rail'

type Update=(run:Run)=>void
const pale=0xc6f3eb, plum=0x451240, lacquer=0xb91842
const white=intense(P.white,1.56)
const brass=0xe59639

function fan(parent:Kit,m:Mark,e:Event,i:number,print:T.Material):Update{
  const side=m.seed
  const base=m.x+side*1.632
  const k=new Kit(parent.mat,'Peony • '+i,parent.group)
  const {paint,metal,light}=parent.mat
  const radius=2.76,a=.789,N=24
  const edge=(j:number,r:number,y:number):V3=>{
    const angle=(j/N*2-1)*a
    return [Math.cos(angle)*r,y,Math.sin(angle)*r]
  }
  const alert=routeLight(k,e,i)
  const ring=(r:number,h:number,R:number,y:number)=>{
    const rows:[V3,V3][]=[]
    for(let j=0;j<=N;j++)rows.push([edge(j,r,h),edge(j,R,y)])
    return rows
  }
  k.strip(ring(.121,-.018,radius,0),0xffffff,print,false,STAMP.fan)
  k.strip(ring(.14,-.262,radius,-.192),plum,paint,true)
  k.strip(ring(radius,-.193,radius,0),0xd63567,paint)
  k.strip(ring(radius+.003,-.109,radius+.003,-.055),P.rose,alert)
  for(const d of [0,N]){
    const lower=edge(d,radius,-.21),upper=edge(d,radius,.009)
    k.strip([[edge(d,.135,-.258),edge(d,.135,.009)],[lower,upper]],plum,paint,d===N)
    k.rod(edge(d,.16,.017),upper,.028,brass,metal,7)
    k.rod(edge(d,.19,-.057),edge(d,radius,-.062),.033,P.ice,alert,7)
    k.rod(edge(d,.19,-.169),edge(d,radius,-.158),.026,brass,metal,7)
  }
  for(let n=0;n<N;n++){
    if(n%2===0)k.rod(edge(n,.172,-.152),edge(n,radius-.296,-.189),.084,plum,paint,5)
    k.bulb(...edge(n+.5,radius,-.034),.044,.05,.052,intense(P.rose,1.81),light,6)
    const r=radius+.081+.092*Math.cos(n*27.4)
    const v=edge(n+.39,r,-.031)
    k.strip([[edge(n,radius,-.03),edge(n+.96,radius,-.03)],[v,edge(n+.62,r+.077,-.026)]],
      n%2?P.rose:0xff1477,paint,true)
  }
  // One draw per material. The fan ribs share a hinge and preserve their
  // radial lengths as the opening angle changes. There are no scale tweens.
  const node=k.bake(false)
  node.rotation.y=side>0?Math.PI:0
  const moving=node.children.map(o=>{
    const mesh=o as T.Mesh,geo=mesh.geometry
    geo.computeBoundingSphere()
    const attr=geo.getAttribute('position') as T.BufferAttribute
    const radius=new Float32Array(attr.count),angle=new Float32Array(attr.count)
    for(let j=0;j<attr.count;j++){
      const x=attr.getX(j),z=attr.getZ(j)
      radius[j]=Math.hypot(x,z);angle[j]=Math.atan2(z,x)
    }
    attr.setUsage(T.DynamicDrawUsage)
    return {attr,radius,angle}
  })
  const pin=new Kit(parent.mat,'Brass pin',parent.group)
  pin.cylinder(0,-.55,0,.183,1.63,plum,metal)
  pin.cylinder(0,-.11,0,.28,.272,0x141832,paint,24)
  pin.cylinder(0,.068,0,.18,.114,brass,metal,20)
  pin.ring(0,.09,0,.188,.021,intense(P.gold,2.1),light,H)
  const hinge=pin.bake()
  parent.cylinder(base,(m.y-2.41)*.5,m.s,.279,m.y+1.79,P.ink,metal,10)
  parent.cylinder(base,m.y-.354,m.s,.297,.118,brass,metal,12)
  let last=-1
  return r=>{
    const arrival=r.fanLandings.get(m)
    const age=arrival===undefined?0:Math.max(0,r.clock-arrival)
    const opening=smooth(1-(m.s-r.s-5.22)/6.7)
    const closed=smooth((age-.466)/.362)
    const f=.071+.929*opening*(1-closed)
    const y=padAt(m,r.clock,age).y
    node.position.set(base,y,-m.s)
    hinge.position.copy(node.position)
    if(f===last)return
    last=f
    for(const {attr,radius:rs,angle} of moving){
      for(let j=0;j<attr.count;j++){
        const a=angle[j]*f
        attr.setX(j,rs[j]*Math.cos(a));attr.setZ(j,rs[j]*Math.sin(a))
      }
      attr.needsUpdate=true
    }
  }
}

function balanceTank(k:Kit,e:Event,c:Course):Update {
  const m=e.targets[0],{paint,metal,light}=k.mat
  const drum=new Kit(k.mat,'Balance Tank • revolving shell',k.group)
  const R=TANK.radius
  const point=(x:number,r:number,a:number):V3=>[x,r*Math.cos(a),r*Math.sin(a)]
  drum.cylinder(0,0,0,R-.007,TANK.width,0x07a8bd,paint,52,0,H)
  drum.cylinder(0,0,0,.138,3.456,0x394780,metal,12,0,H)
  drum.cylinder(0,0,0,R,.198,pale,paint,52,0,H)
  const rails=routeLight(k,e,0)
  for(const side of [-1,1]){
    for(const x of [.168,.92,1.057])drum.cylinder(side*x,0,0,R,.027,P.white,paint,52,0,H)
    drum.cylinder(1.13*side,0,0,R+.006,.135,plum,paint,52,0,H)
    drum.cylinder(1.215*side,0,0,R,.135,0x233555,metal,52,0,H)
    drum.ring(1.294*side,0,0,R-.118,.028,intense(c.accent,2.4),light,0,H)
    drum.ring(1.294*side,0,0,.32,.052,P.silver,metal,0,H)
    drum.cylinder(1.34*side,0,0,.216,.11,brass,metal,16,0,H)
    for(let i=0;i<16;i++){
      const a=i/16*TAU
      drum.rod(point(1.304*side,.362,a),point(1.302*side,.678,a+.281),.047,i%2?0x405277:P.steel,metal,6)
      const mark=i%4===0
      drum.rod(point(.226*side,R-.004,a),point(.819*side,R-.004,a+.064),mark?.021:.009,mark?P.white:0x5cccda,paint,4)
      drum.rod(point(1.292*side,.702,a),point(1.292*side,.853,a),.022,brass,metal,5)
    }
    const x=1.5*side
    const path=(p:number,dy=0):V3=>[x,m.y+m.rise*p-R-.174+dy,m.s+p*m.span]
    k.rail(path(-.072),path(1.072),.213,0x334264,metal,.27)
    k.rod(path(-.071,.079),path(1.072,.079),.078,P.silver,metal,9)
    k.rod(path(.014,-.091),path(TANK.open,-.091),.044,intense(c.hue,1.72),light,5)
    k.rod(path(TANK.open,-.091),path(1,-.091),.077,P.gold,rails,5)
    for(let j=0;j<=8;j++){
      const [x,y,s]=path(j/8)
      k.box(x,y-.054,s,.334,.138,.237,0x5e7590,metal)
      k.rod([x,-1.92,s],[x,y-.09,s],.077,P.steel,metal)
      if(j!==8)k.rod([x,-1.91,s],[x,y-.27,s+.94],.036,0x445586,metal)
      if(j<6)continue
      k.light(x,y+.164,s,.113,.202,.093,P.gold,1.76)
    }
    const [ex,ey,es]=path(1.026)
    k.box(ex,ey+.279,es,.37,.802,.213,P.red,paint)
    k.box(ex,ey+.237,es-.132,.344,.371,.12,P.ink,paint)
  }
  const shell=drum.bake(true)
  return r=>{
    const frame=r.rides.get(m)?.barrel(r.clock)
    shell.position.set(m.x,(frame?.y??m.y)-R,-(frame?.s??m.s))
    shell.rotation.x=frame?.turn??0
  }
}

function devilSteps(k:Kit,e:Event,c:Course){
  const {paint,metal,light}=k.mat
  const sections=e.targets.slice(0,2)
  const a=sections[0].s-.49,b=sections[1].s+sections[1].span+.49,h=e.y+4.998
  for(const s of [a,b])gantry(k,s,e.y,h-e.y,c.hue,3.7)
  for(const side of [-1,1])truss(k,[side*.816,h,a],[side*.816,h,b],.32,P.steel,1.85)
  sections.forEach((m,i)=>{
    const rise=m.rise>0
    const color=i?0xa6469b:0x0b8494
    for(let j=0;j<=STAIR_SEGMENTS;j++){
      const p=anchor(m,j/STAIR_SEGMENTS)
      const sign=routeLight(k,e,i,j)
      const bar=p.y
      for(const d of [-1,1]){
        const ledge=bar+.347
        k.pad(d*.345,ledge,p.s,.253,.114,.366,.028,0x142141,paint)
        k.box(d*.345,ledge+.061,p.s,.256,.029,.358,color,paint)
        if(!j||j===STAIR_SEGMENTS||d===(j%2?m.seed:-m.seed)){
          k.cylinder(d*.327,bar,p.s,.023,.286,P.silver,metal,14,0,H)
          k.cylinder(d*.297,bar,p.s,.024,.221,0x39416c,paint,14,0,H)
          k.cylinder(d*.184,bar,p.s,.026,.014,P.gold,light,12,0,H)
          k.box(d*.447,bar+.146,p.s,.047,.373,.083,brass,metal)
        }
        k.box(d*.497,ledge,p.s,.103,.188,.362,0x34304f,metal)
        k.bulb(d*.559,ledge,p.s,.046,.054,.054,P.silver,metal,8)
        k.box(d*.739,ledge,p.s,.461,.102,.136,0x6a87a5,metal)
        k.rod([d*.816,ledge,p.s],[d*.816,h,p.s],.034,P.silver,metal)
        k.cylinder(d*.816,h-.227,p.s,.073,.23,0x2a3050,metal)
        k.light(d*.826,bar+.48,p.s,.045,.434,.049,c.accent,1.25)
      }
      for(const d of [-1,1]){
        k.box(d*.345,bar+.347,p.s-.185,.24,.067,.017,rise?P.ice:P.rose,sign)
        k.box(d*.356,bar+.284,p.s,.143,.016,.105,P.white,sign)
      }
    }
  })
}

function plank(k:Kit,m:Mark,i:number,e:Event):Update{
  const {metal,paint,light}=k.mat
  const beam=new Kit(k.mat,'Unstable Bridge • '+(i+1),k.group)
  const mLen=m.span+.475,span=boardHalfWidth
  const color=i?0xf35391:0x2faeb9
  const sign=routeLight(beam,e,i)
  beam.pad(0,.391,0,.612,.145,mLen,.028,0x213a5f,metal)
  beam.box(0,.466,0,.628,.043,mLen,color,paint)
  for(const d of [-1,1]){
    beam.rod([d*span,0,-mLen/2],[d*span,0,mLen/2],.024,P.silver,metal,14,true)
    beam.rod([d*.297,.456,-mLen/2],[d*.297,.456,mLen/2],.033,d<0?P.rose:P.cyan,sign)
    for(const z of [-1,1]){
      const at=z*(mLen*.5-.027)
      beam.box(d*.307,.205,at,.056,.439,.052,brass,metal)
      beam.cylinder(d*span,0,at,.045,.102,0x262749,metal,10,H)
    }
    for(let j=0;j<8;j++){
      const at=((j+.5)/8-.5)*mLen
      beam.rod([d*.309,.351,at-.084],[d*.309,.351,at+.084],.011,white,light,4)
    }
  }
  const plates=beam.bake(true)
  const chains:{group:T.Group,x:number,d:number,head:T.Vector3}[]=[]
  const up=new T.Vector3(0,1,0),delta=new T.Vector3()
  for(const z of [-1,1]){
    const d=m.span*.5+z*(mLen/2-.133)
    for(const side of i?[0]:[-1,1]){
      const x=side*.216
      const cable=new Kit(k.mat,'Chain • '+side,k.group)
      cable.cylinder(0,.5,0,.014,1,0x647590,metal,6)
      for(let j=0;j<19;j++)cable.ring(0,(j+.51)/19,0,.031,.011,j%2?P.silver:0x516688,metal,0,j%2?H:0,7)
      const head=new T.Vector3(x,e.y+5.23,-(m.s+d))
      k.box(0,head.y,m.s+d,1.836,.131,.118,0x526985,metal)
      k.cylinder(x,head.y-.041,m.s+d,.092,.146,P.gold,metal,10)
      chains.push({x,d,group:cable.bake(false),head})
    }
  }
  return r=>{
    const pose=r.rides.get(m)?.board(r.clock)??stillDeck
    plates.position.set(m.x+pose.sway,m.y+GRIP_HEIGHT+pose.drop,-m.s-m.span*.5)
    plates.rotation.set(pose.pitch,0,pose.roll,'ZXY')
    for(const {x,d,group,head} of chains){
      const p=boardPoint(m,pose,x,.485,d)
      group.position.set(p.x,p.y,-p.s)
      delta.subVectors(head,group.position)
      group.scale.y=delta.length()
      group.quaternion.setFromUnitVectors(up,delta.normalize())
    }
  }
}
function bridge(k:Kit,e:Event,c:Course):Update{
  const a=e.targets[0].s-.51,b=e.targets[1].s+e.targets[1].span+.51,h=e.y+5.23
  for(const s of [a,b])gantry(k,s,e.y,h-e.y,c.accent,3.872)
  for(const side of [-1,1])truss(k,[side*.758,h,a],[side*.758,h,b],.35,P.steel,1.9)
  const ticks=e.targets.slice(0,2).map((m,i)=>plank(k,m,i,e))
  return r=>{for(const t of ticks)t(r)}
}

function pipeSlider(k:Kit,e:Event,c:Course):Update{
  const {paint,metal,light}=k.mat
  const m=e.targets[0],h=m.y+1.76,a=m.s,b=m.s+m.span
  const guide=routeLight(k,e,0)
  const slide=new Kit(k.mat,'Pipe Slider • travelling bar',k.group)
  for(const s of [a,b])gantry(k,s,e.y,5.226,c.hue,3.725)
  slide.cylinder(0,0,0,.0238,2.628,P.silver,metal,16,0,H)
  for(const d of [-1,1]){
    const x=d*1.083
    for(const s of [a-.19,b+.19]){
      k.box(x,h-.087,s,.217,.364,.13,0x464d73,metal)
      k.pad(x,h+.029,s+(s<a?.081:-.081),.22,.19,.076,.02,lacquer,paint)
      k.rod([x,h-.168,s],[x+d*.278,e.y+5.223,s<a?a:b],.044,P.steel,metal)
      k.cylinder(x+d*.278,e.y+5.127,s<a?a:b,.108,.216,brass,metal)
    }
    k.rod([x,h-.135,a-.215],[x,h-.135,b+.215],.072,P.silver,metal,14)
    k.box(x,h-.284,(a+b)*.5,.179,.168,m.span+.49,0x222849,metal)
    k.light(x-d*.098,h-.27,(a+b)*.5,.023,.055,m.span+.33,c.hue,1.9)
    k.box(x,h-.378,b-.536,.193,.034,1.08,P.gold,guide)
    k.card(x-d*.098,h-.28,(a+b)*.5,4.981,.133,0xffffff,k.mat.decals,decal(DECAL.pattern),0,-d*H)
    slide.cylinder(d*.224,0,0,.024,.196,0x333756,paint,12,0,H)
    slide.cylinder(x,0,0,.063,.193,0x393e5e,metal,16,0,H)
    for(const z of [-.135,.135])slide.cylinder(x+z,0,0,.114,.048,brass,metal,14,0,H)
    slide.cylinder(x+d*.154,0,0,.081,.047,intense(c.accent,1.477),light,12,0,H)
  }
  const node=slide.bake(true)
  return r=>{const distance=r.rides.get(m)?.pipe(r.clock)??0
    node.position.set(0,h,-m.s-distance);node.rotation.x=-distance/.063}
}

function turnstiles(k:Kit,e:Event,c:Course):Update{
  const {paint,metal,light}=k.mat
  const arms=TURNSTILES.map(({side,s,high},i)=>{
    const x=side*3.243,at=e.edge+s,y=e.y+(high?1.294:.234)
    const signal=routeLight(k,e,i)
    const tint=high?P.pink:P.gold
    const arm=new Kit(k.mat,'Turnstile • '+(high?'slide':'jump'),k.group)
    arm.cylinder(-x,0,0,.104,6.37,high?0xb51d53:0xdb7321,paint,12,0,H)
    for(let j=0;j<12;j++){
      const mid=-x+(j-5.5)*.505
      arm.cylinder(mid,0,0,.105,.23,j%3===0?P.white:tint,paint,12,0,H)
      arm.cylinder(mid+.166,0,0,.109,.037,intense(tint,1.988),light,12,0,H)
    }
    k.cylinder(x,e.y+.669,at,.283,2.032,P.ink,metal,10)
    k.cylinder(x,y,at,.319,.466,tint,paint,14)
    k.cylinder(x,e.y+1.681,at,.252,.148,intense(tint,1.794),light,12)
    k.card(0,e.y+.021,at-2.16,4.262,.911,intense(tint,1.44),k.mat.decals,decal(high?DECAL.pattern:DECAL.launch),-H)
    for(const d of [-1,1]){
      k.box(d*2.15,e.y+.019,at-3.056,.073,.031,3.319,tint,signal)
      k.pad(d*2.72,e.y+.516,at,.49,1.16,.677,.044,high?lacquer:0xb0551c,paint)
      k.light(d*2.72,e.y+1.065,at,.51,.041,.691,tint,1.74)
      for(let j=0;j<3;j++)k.light(d*2.72,e.y+.468+j*.171,at-.356,.32,.043,.027,c.hue,1.32)
    }
    const node=arm.bake(true);node.position.set(x,y,-at)
    return node
  })
  return r=>{for(let i=0;i<arms.length;i++)arms[i].rotation.y=-TURNSTILES[i].side*turnAngle(i,r.clock)}
}

function shutters(k:Kit,e:Event,c:Course,print:T.Material):Update {
  const {paint,metal}=k.mat
  const shutters=e.targets.slice(0,3).map((m,i)=>{
    const sign=routeLight(k,e,i)
    const hue=[0x147f9f,0x8e478f,0xb32c5a][i]
    const b=new Kit(k.mat,'Wall Lift • '+i,k.group)
    for(const d of [-1,1]){
      const x=d*2.376
      k.box(x,e.y+1.6,m.s,.354,4.72,.462,P.ink,metal)
      k.box(x-d*.145,e.y+2.01,m.s,.077,3.92,.516,0x7d90ac,metal)
      k.box(x-d*.061,e.y+1.665,m.s-.241,.066,2.936,.041,c.hue,sign)
      k.pad(x+d*.367,e.y+.672,m.s,.72,1.66,1.016,.108,0x213763,paint)
      k.light(x+d*.367,e.y+1.449,m.s,.69,.038,.977,c.accent,1.31)
      for(let j=0;j<=10;j++)k.box(x,e.y+.22+j*.244,m.s-.239,.177,.024,.028,j%2?P.white:P.gold,paint)
    }
    k.pad(0,e.y+4.032,m.s,5.213,.376,.734,.085,0x152144,metal)
    k.light(0,e.y+3.839,m.s,3.426,.036,.361,pale,2.53)
    k.card(0,e.y+4.04,m.s-.37,2.244,.312,white,print,STAMP.route)
    b.pad(0,1.196,0,4.421,2.342,.132,.066,0x1b2d4d,metal)
    for(let j=0;j<9;j++){
      const height=.187+j*.246
      b.box(0,height,0,4.312,.226,.151,hue,metal)
      b.box(0,height+.083,-.078,4.157,.016,.014,0x97a4b9,metal)
    }
    b.box(0,1.515,-.085,2.37,1.027,.023,0x12223e,paint)
    b.card(0,1.518,-.102,2.035,.614,0xd4eafa,print,STAMP.mass(i))
    b.card(0,.882,-.084,3.62,.206,P.gold,k.mat.decals,decal(DECAL.danger))
    b.box(0,2.31,-.094,4.411,.065,.039,P.gold,routeLight(b,e,i))
    b.cylinder(0,GATE.grip-.046,-GATE.handle,.0215,1.562,P.silver,metal,14,0,H)
    for(const d of [-1,1]){
      b.box(d*.716,GATE.grip-.046,-.165,.146,.114,.325,P.ink,paint)
      b.cylinder(d*.244,GATE.grip-.046,-GATE.handle,.024,.296,0x282849,paint,14,0,H)
      b.box(d*1.613,1.501,-.091,.064,.911,.051,P.ice,routeLight(b,e,i))
    }
    return b.bake(true)
  })
  return r=>{for(let i=0;i<3;i++){
    const m=e.targets[i],lift=r.shutters[i]
    shutters[i].position.set(0,e.y+(lift?.height(r.clock)??0),-m.s)
  }}
}
export function riverEquipment(k:Kit,c:Course,e:Event,sheet:T.Material):Update|undefined{
  switch(e.kind){
    case 'fans':{
      const motion=e.targets.slice(0,-1).map((m,i)=>fan(k,m,e,i,sheet))
      return r=>{for(const u of motion)u(r)}
    }
    case 'tank':return balanceTank(k,e,c)
    case 'stairs':devilSteps(k,e,c);break
    case 'turnstiles':return turnstiles(k,e,c)
    case 'boards':return bridge(k,e,c)
    case 'pipe':return pipeSlider(k,e,c)
    case 'shutters':return shutters(k,e,c,sheet)
  }
}
