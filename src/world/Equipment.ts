import type * as T from 'three/webgpu'
import { H, Kit, P, intense, PI, TAU, type V3 } from './Kit'
import { truss, gantry, pier, railPocket, weldWheel } from './Architecture'
import { decal, DECAL } from './Art'
import { LAMP } from './Paper'
import { SPIDER_WIDTH } from '../hero/holds'
import { LADDER_STEP, LOG_RADIUS, SIDE_OFFSET, SPRING_LENGTH, hasCable, hillAt, isPad, isRun, isSpring, isSwing,
  freeSwing, logAngle, padAt, swingAt, type Mark, type Event, type Course } from '../run/courses'
import type { Run } from '../run/Run'
import { deck, launchStrip, podium, warpedWall, lightstickRun } from './Lane'
import type { Finishes } from './Finishes'
import { routeLight } from './RouteLight'
import { dragonGlider } from './DragonGlider'
import { fishBone } from './FishBone'
import { cliffDimension } from './CliffDimension'
import { spinningBridge } from './SpinningBridge'
import { MEGA } from '../run/mega'
import { moonrise } from './Moonrise'
import { barOpening } from '../run/belay'
import { riverEquipment } from './ExpressEquipment'

type Animate=(run:Run)=>void
const whiteHot=intense(P.white,1.45)
const polished=0x9eaeca
function buildStep(k:Kit,m:Mark,e:Event,i:number,course:Course):Animate {
  const b=new Kit(k.mat,'Footplate • '+(i+1),k.group)
  const {metal,paint,light,ink,decals}=k.mat
  const side=m.seed||1,c=course.hue
  const active=routeLight(b,e,i)
  if(m.hold==='step') {
    // Suspended vinyl pads on a triangular outrigger. Actual tilt matches the
    // change in foot height used to score a lateral landing.
    const d=side
    b.pad(0,-.196,0,2.77,.385,m.span,.115,0xe52152)
    b.pad(0,-.406,0,2.92,.17,m.span+.105,.058,0x211c46,metal)
    b.pad(0,-.038,0,2.66,.08,m.span-.145,.031,0xf22450)
    b.box(d*1.204,.008,0,.15,.014,m.span-.24,P.crimson,paint)
    b.box(d*-1.195,.012,0,.126,.018,m.span-.28,0xff9293,paint)
    for(const z of [-1,1]){
      b.box(0,-.164,z*m.span*.5,2.25,.134,.021,P.ink,ink)
      b.box(0,-.164,z*(m.span*.5+.011),2.19,.041,.016,intense(c,1.51),active)
      b.box(0,.01,z*(m.span*.5-.16),2.63,.023,.082,z===1?P.gold:P.white,active)
      b.light(d*1.39,-.226,z*.88,.04,.063,1.38,P.pink,2.66)
      const s=m.s+z*1.32
      k.rail([m.x+d*.994,m.y-.26,s],[m.x+d*1.39,e.y-1.65,s],.186,P.steel)
      k.rail([m.x-d*.93,m.y-.645,s],[m.x+d*1.38,e.y-1.52,s],.144,P.steel)
      k.box(m.x+d*1.51,e.y-1.31,s,.41,.42,.49,P.ink,metal)
    }
    b.card(0,.021,-.45,3.8,1.04,whiteHot,decals,decal(DECAL.num+i),-H)
    b.card(0,.023,.732,1.48,.63,whiteHot,decals,decal(DECAL.arrows),-H,0,.57*d)
    b.group.rotation.z=d*Math.atan(.246)
  } else if(m.hold==='drum') {
    const r=m.span*.5
    b.cone(0,-.395,0,r-.09,.675,.67,0x7f1840,paint,24)
    b.cone(0,-.982,0,.672,r-.056,.62,0x7f1744,paint,24)
    b.cylinder(0,-.072,0,r,.134,0xfcce77,paint,32)
    b.cylinder(0,-.691,0,.712,.156,0x145985,paint,25)
    for(const y of [-.055,-.171,-1.23]){
      b.ring(0,y,0,r-.014,.045,0xf08d29,metal,H,0,32)
    }
    for(let n=0;n<16;n++){
      const a=n*TAU/16,theta=a+PI/16
      const st:V3=[r*Math.sin(a),-.154,r*Math.cos(a)],end:V3=[r*Math.sin(a+.393),-1.22,r*Math.cos(a+.393)]
      const node:V3=[1.11*Math.sin(theta),-.692,1.11*Math.cos(theta)]
      b.rod(st,node,.023,P.gold,paint,5)
      b.rod(node,end,.023,P.gold,paint,5)
      b.bulb(...node,.058,.097,.058,P.cyan,light,6)
    }
    b.ring(0,.008,0,1.26,.034,0xc83541,paint,H,0,34)
    b.ring(0,.016,0,1.14,.031,intense(P.gold,1.2),active,H,0,34)
    b.card(0,.026,0,2.13,.685,0x9f2141,decals,decal(DECAL.seal),-H)
    b.cylinder(0,-1.9,0,.28,1.76,0x252447,metal)
  } else {
    // Radially fractured prism with a regular landing face and faceted keel.
    b.cylinder(0,-.168,0,1.673,.328,0x5347b5,paint,7)
    b.cylinder(0,-.41,0,1.69,.13,P.ink,metal,7)
    b.cylinder(0,-.034,0,1.701,.059,intense(c,1.49),active,7)
    b.cylinder(0,-.022,0,1.55,.064,0x6949cc,paint,7)
    b.cone(0,-1.06,0,1.54,.21,1.19,0x47377f,metal,7)
    b.card(0,.04,0,2.28,.813,intense(P.white,1.4),decals,decal(DECAL.arrows),-H)
    for(let j=0;j<7;j++){
      const a=j*TAU/7
      b.rod([1.66*Math.sin(a),-.472,1.66*Math.cos(a)],[.25*Math.sin(a),-1.54,.25*Math.cos(a)],
        .031,intense(j%2?P.cyan:P.pink,2.6),light,4)
    }
    for(const d of [-1,1]){
      k.rod([-4,e.y-1,m.s+d*.54],[4,e.y-1,m.s+d*.54],.07,P.ink)
    }
  }
  const pad=b.bake(true)
  pad.position.set(m.x,m.y,-m.s)
  return r=>{
    if(m.hold==='step')return
    const t=e===r.e&&r.target===i?r.weight:e.index<r.at||(r.e===e&&r.target>i)?1:0
    const loc=padAt(m,r.clock,t)
    pad.position.set(loc.x,loc.y,-loc.s)
    if(m.hold==='prism')pad.rotation.y=Math.sin(r.clock*.71+m.seed)*.103
  }
}

function logRunner(k:Kit,e:Event,c:Course):Animate {
  const a=e.edge,y=e.y-LOG_RADIUS,len=e.end-e.edge,mid=(a+e.end)/2
  const t=new Kit(k.mat,'Long roll • weighted sleeve',k.group)
  const {paint,metal,light,decals}=k.mat
  t.cylinder(0,0,0,LOG_RADIUS,len-.14,0xd41b48,paint,34,H)
  for(let i=0;i<8;i++){
    const a=TAU*i/8,r=LOG_RADIUS+.003
    t.box(r*Math.sin(a),r*Math.cos(a),0,.072,.012,len-.21,i%2?P.crimson:P.white,i%2?paint:light,0,-a)
    for(let j=0;j<4;j++){
      const b=a+.3927,center=len*(j-1.5)/4
      const face:[V3,V3][]=[]
      for(let v=0;v<=6;v++){
        const theta=b+(v/6-.5)*.62,rx=(r+.008)*Math.sin(theta),ry=(r+.008)*Math.cos(theta)
        face.push([[rx,ry,center-.121],[rx,ry,center+.121]])
      }
      t.strip(face,whiteHot,decals,true,decal(DECAL.arrows))
    }
  }
  for(const z of [-.467,-.316,-.159,0,.159,.316,.467]){
    t.cylinder(0,0,z*len,LOG_RADIUS+.009,.069,0x351e45,metal,34,H)
    t.cylinder(0,0,z*len+.046,LOG_RADIUS+.012,.023,intense(c.hue,1.94),light,34,H)
  }
  t.bake(true)
  t.group.position.set(0,y,-mid)
  for(const d of [-1,1]){
    k.box(d*1.64,e.y-1.18,mid,.235,.259,len,P.black,metal)
    k.light(d*1.64,e.y-1.041,mid,.072,.032,len,c.hue,1.47)
    for(let j=0;j<6;j++){
      k.box(d*1.64,e.y-1.24,a+(j+.5)*len/6,.56,.47,.77,P.ink,metal)
    }
  }
  k.box(0,e.y+.019,mid,.135,.007,len-.15,0x211432,paint)
  k.box(0,e.y+.024,mid,.067,.006,len-.164,intense(P.white,1.56),light)
  for(let n=0;n<12;n++){
    const z=a+.672+1.465*n
    for(const d of [-1,1])k.rail([0,e.y+.027,z],[d*.167,e.y+.012,z-.133],.031,intense(P.white,1.15),light,.024)
  }
  return r=>{t.group.rotation.z=logAngle(r.clock)}
}

function rollingHill(k:Kit,e:Event,c:Course) {
  const {rotor,metal,light}=k.mat
  for(let j=0;j<16;j++){
    const p=(j+.5)*1.1,y=e.y+hillAt(p)-.55,s=e.edge+p
    k.mark(rotor,'axle',y,-s,(j%2?1:-1)*2.8,j*.76)
    k.cylinder(0,y,s,.548,4.78,j%2?0xf24155:0xd01c48,rotor,24,0,H)
    for(const d of [-1,1]){
      k.cylinder(d*2.29,y,s,.557,.14,P.black,metal,24,0,H)
      k.cylinder(d*2.14,y,s,.558,.057,intense(j%2?c.hue:c.accent,2.16),light,24,0,H)
      k.box(2.51*d,y,s,.192,.294,1.19,0x1e2244,k.mat.metal,Math.atan(hillAt(p+.5)-hillAt(p-.5)))
      k.cylinder(d*2.62,y,s,.147,.152,P.silver,k.mat.metal,9,0,H)
    }
    for(let n=0;n<3;n++){
      const a=TAU*n/3
      k.box(0,y+Math.cos(a)*.546,s+Math.sin(a)*.546,4.44,.012,.062,P.white,rotor,-a)
    }
  }
}

function swings(k:Kit,e:Event,m:Mark,index:number,c:Course):Animate {
  const t=swingAt(m,0),x=m.x,y=m.y,s=m.s,anchor=t.gripY+t.length*Math.cos(.76)
  const {light,metal,paint,paper,ink}=k.mat
  const cable=hasCable(m),wing=m.hold==='wing'
  const top=cable?anchor+.31:y+4.71
  // A full-width bay leaves the lateral broadcast rail inside the towers.
  gantry(k,t.pivot,e.y,top-e.y,c.hue,6.12)
  const p=new Kit(k.mat,'Grip • '+m.hold+' '+index,k.group)
  let link:T.Group|undefined
  if(cable){
    const active=routeLight(p,e,index)
    // Pivot and radii match the simulated pendulum instead of moving a
    // freestanding ring up and down along a prerecorded curve.
    for(const d of [-1,1]){
      const px=d*.265,sy=-t.length
      k.box(x+px,anchor+.082,t.pivot,.176,.268,.255,0x372f56,metal)
      weldWheel(k,x+px,anchor,t.pivot,.131,c.accent)
      p.cylinder(px,sy/2+.18,0,.023,t.length-.36,0xfbe5c2,paint,8)
      for(let j=0;j<7;j++){
        p.cylinder(px,-.23-j*.31,0,.029,.105,j%2?P.gold:P.red,paint,7)
      }
      // D-shaped drop rings have a straight lower grip. On a continuous
      // torus the two outer fingers come through the rising profile.
      p.ring(px,sy+.199,0,.199,.024,0xfc4057,paint,0,0,24,PI)
      for(const sign of [-1,1]){
        p.cylinder(px+sign*.199,sy+.1365,0,.024,.125,0xfc4057,paint,10)
        p.ring(px+sign*.125,sy+.074,0,.074,.024,0xfc4057,paint,0,0,9,H,sign>0?-H:PI)
        p.cylinder(px+sign*.111,sy,0,.026,.016,P.black,metal,12,0,H)
      }
      p.cylinder(px,sy,0,.024,.25,intense(P.gold,1.65),active,16,0,H)
      p.box(px,sy+.427,0,.088,.142,.073,P.black,metal)
      if(m.hold==='lamp'){
        const c=sy+.873
        p.bulb(px,c,0,.228,.321,.228,intense(0xffcf96,2.87),paper,20,LAMP)
        for(const pole of [-1,1]){
          p.cylinder(px,c+pole*.306,0,.104,.074,0x54233d,metal,14)
          p.cylinder(px,c+pole*.284,0,.114,.014,intense(0xfaa140,1.31),light,16)
          p.cylinder(px,c+pole*.337,0,.109,.019,0xcca368,metal,14)
          p.cylinder(px,c+pole*.357,0,.046,.048,0x6d2633,metal,12)
        }
        p.cylinder(px,sy+.509,0,.055,.022,intense(0xffbc47,1.36),light,12)
      }
    }
  } else if(wing) {
    // Pivoting wing and bolted T-plate. A two-pin link telescopes with
    // the side throw, leaving an open pocket above each handhold.
    const axle=t.gripY+1.02
    k.cylinder(x,(top+axle)/2,s,.063,top-axle,P.steel,metal)
    k.cylinder(x,axle,s,.117,.232,P.ink,metal,16,H)
    const tie=new Kit(k.mat,'Wing • pivot link',k.group)
    tie.cylinder(0,-.5,0,.064,1,P.silver,metal,10)
    tie.cylinder(0,-.47,0,.077,.53,P.black,metal,10)
    link=tie.bake(false)
    link.position.set(x,axle,-s)
    const active=routeLight(p,e,index)
    p.cylinder(0,0,0,.024,1.33,intense(P.gold,1.6),active,16,0,H)
    p.pad(0,.405,0,.285,.363,.156,.051,0xeb1747,paint)
    p.cylinder(0,.493,0,.079,.236,P.ink,metal,14,H)
    p.cylinder(0,.493,0,.043,.249,P.silver,metal,14,H)
    p.pad(0,.305,0,1.28,.153,.154,.055,0xe90d3a,paint)
    for(const d of [-1,1]){
      p.pad(d*.637,.139,0,.237,.374,.193,.054,P.red,paint,0,d*-.106)
      p.pad(d*.824,.113,0,.322,.17,.171,.035,0xe02964,paint,0,d*.264)
      p.box(d*.611,.34,0,.145,.05,.181,P.ink,metal)
      p.box(d*.779,.098,-.101,.246,.034,.022,c.hue,active,0,d*.252)
      p.cylinder(d*.641,.018,0,.069,.226,P.black,metal,16,H)
      p.cylinder(d*.641,.018,0,.034,.237,P.silver,metal,10,H)
      p.cylinder(d*.412,0,0,.029,.068,0x151935,metal,12,0,H)
    }
  } else {
    // The cradles are open above the bar. Their uprights clear its end
    // collars during a transfer, even at the lateral tolerance limit.
    const active=routeLight(k,e,index)
    for(const d of [-1,1]){
      const outside=x+d*1.41,seat=x+d*.738,h=t.gripY
      k.cylinder(outside,(top+h)/2-.092,s,.071,top-h+.186,P.steel,metal,9)
      k.box(outside,h+.34,s,.179,1.124,.206,P.red,paint)
      k.light(outside,h+.49,s-.114,.087,.67,.026,c.accent,2)
      k.rail([outside,h-.159,s],[seat,h-.159,s],.113,P.steel)
      k.box(seat,h-.118,s,.195,.162,.443,P.red,paint)
      k.box(seat,h-.044,s,.201,.039,.398,0x151434,ink)
      for(const dir of [-1,1]){
        k.box(seat,h-.016,s+dir*.176,.201,.078,.164,P.red,paint,-dir*.69)
        k.cylinder(seat,h+.035,s+dir*.224,.035,.203,intense(c.hue,1.4),active,10,0,H)
      }
    }
    return ()=>{}
  }
  const item=p.bake(false)
  const set=(u:number)=>{
    const g=swingAt(m,u)
    if(cable){
      item.position.set(x,anchor,-t.pivot);item.rotation.x=g.a
    } else item.position.set(g.gripX,g.gripY,-g.gripS)
  }
  set(0)
  return r=>{
    if(cable||wing){
      const held=r.e===e&&r.target===index&&r.status==='hold'
      const off=r.releases.get(m)
        if(!off)set(held?r.swingTime:0)
      else {
        const free=freeSwing(m,r.clock,off)
        if(cable)item.rotation.x=free.a
        else item.position.x=free.gripX
      }
      if(link){
        const dx=item.position.x-x
        link.rotation.z=Math.atan2(dx,.527)
        link.scale.y=Math.hypot(dx,.527)
      }
    }
  }
}
function spider(k:Kit,m:Mark,e:Event,c:Course) {
  const {metal,glass,decals}=k.mat
  const w=SPIDER_WIDTH/2,y=m.y,s=m.s+m.span/2,len=m.span+1.4
  for(const d of [-1,1]) {
    const x=d*w
    k.box(x+.047*d,y+.93,s,.09,3.98,len,d===-1?P.violet:P.ice,glass)
    for(const dy of [-1.12,2.971]){
      k.box(x+.157*d,y+dy,s,.32,.184,len+.2,P.ink,metal)
      k.light(x+.148*d,y+dy+.096,s,.315,.026,len,c.hue,2.41)
    }
    for(let i=0;i<5;i++){
      const dz=s+len*(i/4-.5)
      k.box(x+.196*d,y+.916,dz,.146,4.15,.137,0x293152,metal)
      for(const h of [.18,1.51]){
        k.card(x-.006*d,y+h,dz-.11,.465,.126,whiteHot,decals,decal(DECAL.line),0,-d*H)
      }
      k.light(x+.186*d,y+.92,dz-.07,.118,4.01,.035,i===4?P.gold:c.hue,1.68)
      if(i%2===0) {
        k.rail([x+.275*d,y-.46,dz],[x+1.64*d,e.y-1.6,dz],.126,P.steel)
        k.box(x+.19*d,e.y-1.01,dz,.407,1.11,.47,P.black,metal)
      }
    }
    k.box(x+.145*d,y+.682,s+len*.5-.125,.127,2.6,.231,P.gold,routeLight(k,e,e.targets.indexOf(m)))
  }
}

function ledge(k:Kit,e:Event,m:Mark,c:Course,index:number){
  const x=m.x+.25,y=m.y+1.72,s=m.s+m.span/2,w=m.span+1.06
  const {paint,metal,ink,light,decals}=k.mat
  const guide=routeLight(k,e,index)
  k.pad(x+.175,y-.81,s,.341,2.75,w,.068,0x121a38)
  k.box(x+.076,y+.142,s,.093,.284,w,0x18223a,metal)
  k.box(x-.0475,y-.022,s,.095,.044,w,0xf12a53,paint)
  k.box(x-.0475,y-.005,s,.095,.009,w,intense(P.gold,1.28),light)
  k.box(x-.094,y-.029,s,.0022,.021,w,c.accent,guide)
  // Visually quiet padding behind the athlete. Only the last quarter of
  // the rail is striped, matching the timing window of a transfer.
  const last=.72*m.span
  const hotLength=m.span-last+.29
  k.box(x-.094,y-.022,m.s+last+hotLength*.5,.0024,.043,hotLength,P.gold,guide)
  for(let i=0;i<6;i++)k.box(x-.094,y-.022,m.s+last+hotLength*(i+.54)/6,
    .0026,.036,.021,P.black,ink,.32)
  for(const d of [-1,1]){
    const z=s+d*(w*.5-.132)
    k.rail([x+.18,e.y-1.53,z],[x+.18,y+.548,z],.168,P.steel)
    k.rail([x+.26,y-.49,z],[x+1.8,e.y-1.5,z],.094,polished)
    k.box(x-.002,y-.861,z,.031,2.39,.106,0x303856,metal)
    k.box(x-.024,y+.146,z,.019,.296,.106,c.hue,light)
    k.box(x-.025,y-1.80,z,.024,.424,.04,c.hue,light)
    for(const dy of [.451,.241,-.32,-1.7,-2.015]){
      k.cylinder(x-.028,y+dy,z,.033,.02,P.silver,metal,6,0,H)
      k.cylinder(x-.04,y+dy,z,.018,.006,P.black,ink,6,0,H)
    }
  }
  for(let i=0;i<4;i++)k.box(x-.003,y-1.82+i*.041,s,.024,.014,w-.47,0x303e64,metal)
  k.card(x-.011,y-.593,m.s,1.12,.326,0x8791b2,decals,decal(DECAL.num+index),0,-H)
  k.card(x-.009,y-.529,s+w*.5-.568,.433,.537,0xfcc85b,decals,decal(DECAL.arrows),0,-H,H)
  k.card(x-.006,y-1.21,s,w-.51,.57,0x414870,decals,decal(DECAL.stepIcon),0,-H)
  k.box(x-.009,y-.26,s,.022,.042,w-.39,0x383e67,metal)
  for(let i=0;i<18;i++){
    const z=s+(i-8.5)*(w-.49)/18
    k.box(x-.024,y-.26,z,.013,.022,.038,i>=13?P.gold:P.steel,i>=13?guide:metal)
  }
}

function ladder(k:Kit,e:Event,m:Mark,i:number,c:Course) {
  const x=m.x,y=m.y+1.76,s=m.s,h=LADDER_STEP*m.rise
  const {paint,metal,ink}=k.mat
  const top=y+h+1.16
  const open=e.targets[i+1]?.hold==='ladder'
  if(!c.vertical)gantry(k,s,e.y,top-e.y,c.hue,3.55)
  for(const d of [-1,1]){
    const px=x+d*.69
    const trim=open?1.26:0,mid=y+(h-trim)/2
    k.pad(px,mid+.32,s+.141,.139,h+1.68-trim,.18,.03,0xdd2351)
    k.box(px,mid+.361,s+.256,.163,h+1.48-trim,.084,P.ink,metal)
    k.light(px,mid+.32,s+.043,.055,h+1.31-trim,.026,c.accent,1.51)
    for(let rung=0;rung<=m.rise;rung++){
      const gy=y+LADDER_STEP*rung
      k.box(px,gy-.054,s,.14,.071,.213,0xf73759,paint)
      k.box(px,gy-.002,s-.13,.14,.076,.163,P.red,paint,.69)
      k.cylinder(px,gy-.051,s+.037,.026,.153,P.silver,metal,8,0,H)
      k.box(px,gy+.027,s-.167,.13,.052,.077,rung===m.rise?P.gold:P.ice,routeLight(k,e,i,rung))
      k.box(px+d*.126,gy+.035,s+.173,.098,.039,.096,P.white,ink)
    }
    k.rail([px,top-.14-trim,s+.156],[d*3.55,top-.21-trim,s],.11,P.steel)
    k.rail([px,y-.19,s+.172],[d*3.55,y-.011,s],.126,P.steel)
  }
}

/** Drive the shared prop from the same world-space sockets as hand IK.
 * The bar rests in the first seat until caught, then follows the hands
 * across every rack. A dismount leaves it in the final pair of cradles. */
function freeBar(k:Kit,e:Event,c:Course):Animate {
  const {metal,light}=k.mat
  const moving=new Kit(k.mat,e.name+' • travelling bar',k.group)
  const sleeves:T.Group[]=[]
  if(c.vertical){
    for(const d of [-1,1]){
      moving.cylinder(.772*d,0,0,.024,.302,P.silver,metal,16,0,H)
      moving.cylinder(.615*d,0,0,.027,.039,P.ink,metal,16,0,H)
      const sliding=new Kit(k.mat,'Tower • top release',moving.group)
      sliding.cylinder(-.31*d,0,0,.0245,.62,intense(P.gold,2.32),light,16,0,H)
      sliding.cylinder(-.617*d,0,0,.025,.006,P.white,light,16,0,H)
      const part=sliding.bake()
      part.position.x=.62*d
      sleeves.push(part)
    }
  }else{
    moving.cylinder(0,0,0,.024,1.846,P.silver,metal,16,0,H)
    moving.cylinder(0,0,0,.0245,1.12,intense(P.gold,2.32),light,16,0,H)
  }
  for(const d of [-1,1]){
    moving.cylinder(d*.856,0,0,.049,.097,P.black,metal,14,0,H)
    moving.cylinder(d*.888,0,0,.051,.035,c.hue,light,12,0,H)
  }
  const bar=moving.bake(true),rack=e.targets.filter(m=>m.hold==='bar'||m.hold==='ladder')
  return r=> {
    const active=e===r.e
    const g=active?r.pose.grips:undefined
    if(c.vertical){
      const release=r.at>e.index?1:active&&r.status==='air'?r.flight?.time||0:0
      const scale=1-barOpening(release)/.62
      for(const part of sleeves)part.scale.x=scale
    }
    if(g?.left&&g?.right&&(r.status==='hold'||r.flight?.carry&&!r.fallState)){
      bar.position.set((g.left.x+g.right.x)*.5,g.left.y,g.left.z)
      return
    }
    const index=r.at<e.index?0:r.at>e.index?rack.length-1:Math.max(0,Math.min(r.target,rack.length-1))
    const m=rack[index]
    const rise=r.at>e.index?m.rise*LADDER_STEP:active?r.barLift:0
    bar.position.set(m.x,m.y+(m.hold==='bar'?1.77:1.76+rise),-m.s)
  }
}

function sidePanel(k:Kit,e:Event,m:Mark,c:Course) {
  const d=m.seed,x=m.x+SIDE_OFFSET*d,s=m.s+m.span/2,y=m.y+.98,w=m.span+1.51,h=3.78
  const {metal,decals}=k.mat
  k.pad(x+d*.191,y,s,.381,h,w,.075,0x343367)
  k.box(x+d*.203,y,s,.454,h-.22,w-.22,P.ink,metal)
  k.card(x-.047*d,y+.37,s,w-.44,1.82,intense(P.white,1.31),decals,
    decal(d<0?DECAL.photo:DECAL.banner,2,3),0,-d*H)
  for(const sign of [-1,1]){
    const l=s+sign*(w/2-.121)
    k.light(x-.041*d,y+sign*(h/2-.084),s,.094,.069,w,c.hue,2.45)
    k.light(x-.05*d,y,l,.094,h,.091,c.accent,2.75)
    truss(k,[x+d*.392,e.y-1.42,l],[x+d*.392,y+1.81,l],.27,P.steel,1.5)
  }
  k.box(x-.05*d,m.y+.21,s,.08,.056,w-.23,P.cyan,routeLight(k,e,e.targets.indexOf(m)))
  for(let i=0;i<3;i++){
    k.box(x-.061*d,m.y+.299,s+w*.166+i*.29,.064,1.18,.135,P.gold,k.mat.light,-d*.23)
  }
}

function summit(k:Kit,e:Event,m:Mark,c:Course){
  const {metal,light}=k.mat
  const x=m.x,s=m.s,y=m.y+m.rise+4.36,radius=5.28
  for(const d of [-1,1]){
    pier(k,d*radius,e.y,s,y-e.y,c.hue)
    for(let j=0;j<7;j++){
      const h=y-2.03*j
      k.box(d*radius,h,s,.694,.203,.676,P.ink,metal)
      k.light(d*radius,h+.015,s-.354,.61,.077,.055,c.hue,2.68)
      k.rod([d*radius,h-.14,s+.31],[d*radius,h-1.8,s+2],.062,P.steel)
    }
  }
  truss(k,[-radius,y,s],[radius,y,s],.57)
  k.cylinder(x,y-.344,s,.127,.4,P.steel,metal,12)
  k.light(0,y-.307,s,5.97,.047,.096,P.gold,2.61)
  for(let i=0;i<4;i++){
    // Keep the top ring beneath the platform, clear of the press and camera.
    const span=7.41+i*.55,cy=e.y+3.99+i*1.72
    k.ring(0,cy,s,span,.097,0x4c446a,metal,H,0,48)
    k.ring(0,cy+.12,s,span,.036,intense(i===3?P.gold:c.hue,2.01),light,H,0,48)
  }
}

/** Both wall heights share an open approach. The qualifier has a real
 * second podium, including its own working cap and overhead screen. */
function doubleWall(k:Kit,f:Finishes,c:Course,e:Event,start:number):Animate {
  const approach=new Kit(k.mat,'Gangnam • split runway',k.group)
  deck(approach,start,e.edge,e.y,c,false,false,5.84-MEGA.x)
  approach.bake(false).position.x=MEGA.x*.5
  const high=new Kit(k.mat,'Gangnam • Mega Wall',k.group)
  const lane={...c,hue:P.gold,accent:P.pink}
  launchStrip(high,e,lane,-2)
  warpedWall(high,e,lane,true)
  const tick=podium(high,e,lane,f,true)
  const mid=MEGA.x*.5
  const approachLength=e.edge-start
  const {paint,light,metal,decals}=k.mat
  k.box(mid,e.y+.011,e.edge-5.548,.09,.009,11.06,P.white,light)
  k.box(mid,e.y+.016,e.edge-.43,.22,.038,1.05,P.ink,paint)
  for(let i=0;i<7;i++){
    const u=i/6,x=MEGA.x*(.192+.698*u)
    const d=start+approachLength*(.177+u*.284)
    k.box(x,e.y+.018,d,.089,.009,.54,P.gold,light,0,0,.523)
  }
  high.card(0,e.y+.023,e.edge-8.55,3.64,1.039,intense(P.gold,2.38),decals,decal(DECAL.mega),-H)
  high.card(0,e.y+.021,e.edge-9.339,2.37,.602,intense(P.white,1.6),decals,decal(DECAL.high),-H)
  k.card(0,e.y+.02,e.edge-8.82,2.69,.794,intense(P.ice,1.23),decals,decal(DECAL.wall),-H)
  // An unqualified lane has its own illuminated barrier across the mat.
  const gate=new Kit(k.mat,'Mega • entry closed',high.group)
  gate.pad(0,.61,e.edge-7.85,4.089,.254,.266,.069,0x561934,paint)
  for(const d of [-1,1]){
    gate.pad(d*1.912,.43,e.edge-7.85,.261,.847,.347,.031,P.black,metal)
    gate.light(d*1.912,.85,e.edge-7.85,.263,.047,.353,P.red,2.691)
    gate.light(0,.611,e.edge-7.85+.139*d,3.465,.041,.018,P.red,2.195)
  }
  for(let i=0;i<12;i++){
    gate.box(-1.6+i*.291,.61,e.edge-7.995,.089,.211,.026,P.white,light,0,-.498)
  }
  const lock=gate.bake(false)
  high.bake(false).position.x=MEGA.x
  return r=>{
    lock.visible=r.e===e&&!r.megaOpen&&!r.mega
    tick(r)
  }
}

function eventArt(f:Finishes,c:Course,e:Event,root:T.Group,metro?:T.Material) {
  const k=new Kit(f.roles,e.name,root)
  const updates:Animate[]=[]
  const a=e.start+(c.events[e.index-1]?.kind==='jumpHang'?.071:0)
  if(c.id===0&&e.kind==='wall')updates.push(doubleWall(k,f,c,e,a))
  else if(!c.vertical||!e.index)deck(k,a,e.kind==='rush'||e.kind==='turnstiles'||e.kind==='shutters'?e.end:e.edge,e.y,c,e.index===0,false,5.84,isSpring(e)?SPRING_LENGTH:0)
  if(metro){
    const update=riverEquipment(k,c,e,metro)
    if(update)updates.push(update)
  }
  if(c.vertical&&e.index===0)moonrise(k,c,!f.optics.hardware.low&&!f.optics.hardware.mobile)
  if(!isRun(e)&&(!c.vertical||!e.index)){
    const pad=launchStrip(k,e,c)
    if(pad)updates.push(pad)
  }else if(!c.vertical)k.card(0,e.y+.01,e.edge-1.87,2.36,.74,intense(P.white,1.2),k.mat.decals,decal(DECAL.arrows),-H)
  if(e.kind==='rush')lightstickRun(k,e)
  if(e.kind==='log')updates.push(logRunner(k,e,c))
  if(e.kind==='bridge')updates.push(spinningBridge(k,e,c))
  if(e.kind==='fishbone')updates.push(fishBone(k,e,c))
  if(e.kind==='dimension')updates.push(cliffDimension(k,e,c))
  if(e.kind==='hill')rollingHill(k,e,c)
  if(e.kind==='jumpHang'){
    railPocket(k,e.end,e.top,5.87,c.hue)
    for(const d of [-1,1]) {
      k.box(d*2.87,e.top-1.66,e.end+.06,.106,3.2,.119,P.steel,k.mat.metal)
      k.light(d*2.87,e.top-1.66,e.end-.026,.055,2.91,.068,c.hue,1.65)
    }
    for(let i=0;i<=26;i++)k.rod([-2.81+i*.216,e.top-.173,e.end-.004],[-2.81+i*.216,e.y-1.27,e.end-.006],.017,0x647688,k.mat.paint,5)
    for(let i=0;i<15;i++)k.rod([-2.83,e.top-.233-i*.223,e.end-.016],[2.83,e.top-.233-i*.223,e.end-.016],.018,0xa9bbd3,k.mat.paint,5)
  }
  if(e.kind==='wall')warpedWall(k,e,c)
  if(e.index===c.events.length-1)updates.push(podium(k,e,c,f))
  e.targets.forEach((m,i)=>{
    if(c.vertical&&i>0)return
    if(isPad(m)&&m.hold!=='fan')updates.push(buildStep(k,m,e,i,c))
    if(isSwing(m))updates.push(swings(k,e,m,i,c))
    if(m.hold==='glider')updates.push(dragonGlider(k,e,m,i,c))
    if(m.hold==='spider')spider(k,m,e,c)
    if(m.hold==='ladder')ladder(k,e,m,i,c)
    if(m.hold==='ledge'&&e.kind!=='dimension')ledge(k,e,m,c,i)
    if(m.hold==='side')sidePanel(k,e,m,c)
    if(m.hold==='rope'&&!c.vertical)summit(k,e,m,c)
  })
  if(e.kind==='bars'||e.kind==='ladder'||e.kind==='double')updates.push(freeBar(k,e,c))
  k.bake(false)
  const range=f.optics.hardware.mobile?53:83
  return (run:Run)=>{
    k.group.visible=run.s<e.end+18&&run.s>e.start-range
    if(k.group.visible)for(const tick of updates)tick(run)
  }
}
export function equipment(f:Finishes,c:Course,root:T.Group,metro?:T.Material){
  const ticks=c.events.map(e=>eventArt(f,c,e,root,metro))
  return (r:Run)=>{for(const tick of ticks)tick(r)}
}
