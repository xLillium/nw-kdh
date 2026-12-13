import * as T from 'three/webgpu'
import { H, Kit, P, intense, type V3 } from './Kit'
import { CLIMB, BUZZER, buzzerTop } from '../hero/climb'
import { MEGA } from '../run/mega'
import { DECAL, decal } from './Art'
import { casing, railPocket, truss } from './Architecture'
import { routeLight } from './RouteLight'
import { RUSH_GATES, RUSH_PADS, SPRING_LENGTH, SPRING_WIDTH, WALL_LINE, isSpring, podiumOrigin, smooth, springReturn, springY, type Course, type Event } from '../run/courses'
import type { Finishes } from './Finishes'
import type { Run } from '../run/Run'

function border(k:Kit,x:number,y:number,a:number,b:number,c:number) {
  const d=Math.sign(x),s=(a+b)/2,len=b-a
  k.box(x,y-.223,s,.31,.405,len,0x293259,k.mat.metal)
  k.box(x,y-.025,s,.245,.092,len,0x4d5577,k.mat.metal)
  k.light(x,y+.022,s,.072,.012,len,c,3.8)
  k.light(x+d*.16,y-.284,s,.041,.046,len,c,2.4)
  k.box(x-d*.34,y+.003,s,.023,.009,len,0x99a3c8,k.mat.paint)
  const n=Math.floor(len/.61)
  for(let i=0;i<n;i++){
    const u=a+(i+.5)*(len/n)
    k.box(x-d*.212,y+.005,u,.086,.009,.31,0x0d1127,k.mat.ink)
    k.light(x-d*.213,y+.012,u,.031,.009,i%3===0?.266:.15,i%3===0?P.white:c,1.9)
    if(i%3===0){
      k.box(x+d*.185,y-.19,u,.035,.28,.18,0x2a345d,k.mat.metal)
      k.cylinder(x,y+.026,u-.235,.026,.016,P.black,k.mat.metal,6)
    }
  }
}

export function deck(k:Kit,a:number,b:number,y:number,course:Course,first=false,finish=false,w=5.84,inset=0){
  if(b-a<.08)return
  const length=b-a,s=a+length/2,h=w/2,covered=length-inset
  const {paint,metal,ink,decals}=k.mat
  k.box(0,y-1.49,s,w-.36,2.16,length-.12,0x191b36,ink)
  k.box(0,y-.368,s,w+.06,.199,length,0x2b3257,metal)
  k.box(0,y-.17,s-inset*.5,w,.32,covered,0x14182f,metal)
  const rows=Math.max(1,Math.round(covered/2.01))
  for(let i=0;i<rows;i++){
    const v=a+(i+.5)*covered/rows
    const l=covered/rows-.019
    k.pad(0,y-.063,v,w-.29,.126,l,.017,i%2===0?0x34386a:0x31365f,finish?k.mat.summit:k.mat.runway)
    for(const d of [-1,1]){
      const x=d*(h-.604)
      k.box(x,y+.002,v,.431,.008,l,0x191e42,paint)
      k.box(x-d*.2,y+.006,v,.032,.009,l,0x7d80ae,paint)
      for(let j=0;j<4;j++) k.box(x,y+.009,v+(j-1.5)*.11,.178,.008,.036,0x535f82,metal,0,0,.37*d)
      if(!finish)k.box(d*1.526,y+.002,v,.035,.009,l-.044,0x717da5,paint)
    }
  }
  for(const d of [-1,1]){
    const c=d<0?course.hue:course.accent
    border(k,d*h,y,a,b,c)
    k.box(0,y-.474,s+d*(length/2-.022),w+.025,.188,.095,P.ink,metal)
    k.light(0,y-.23,s+d*length/2,w,.064,.035,c,2.36)
    const v=a+Math.min(1.98,.25*length)
    for(let i=0;i<Math.floor(length/2.77);i++){
      k.box(d*(h+.053),y-.88,v+2.77*i,.11,1.24,.15,P.steel,metal)
      k.light(d*(h+.123),y-.923,v+2.77*i,.039,.35,.042,c)
    }
    if(!finish&&length>7) {
      // Short outer guardrails leave the launch line and landing clear.
      const railStart=a+.93,railEnd=b-2.27
      k.rod([d*(h+.028),y+.46,railStart],[d*(h+.028),y+.46,railEnd],.048,P.steel)
      k.rod([d*(h+.022),y+.508,railStart],[d*(h+.022),y+.508,railEnd],.019,intense(c,2.6),k.mat.light)
      const n=Math.max(Math.floor((railEnd-railStart)/2.12),1)
      for(let j=0;j<=n;j++){
        const s=railStart+j*(railEnd-railStart)/n
        k.rod([d*(h+.005),y-.045,s],[d*(h+.028),y+.465,s],.051,P.steel)
      }
    }
  }
  const face=first?DECAL.huntr:finish?DECAL.seoul:DECAL.door
  k.box(0,y-.816,a+.041,w-.47,.755,.131,0x151932,metal)
  k.card(0,y-.798,a-.031,2.26,.46,intense(0xbbceee,.72),decals,decal(face))
  for(const d of [-1,1]){
    const trim=d<0?course.hue:course.accent
    for(let i=0;i<3;i++){
      const x=d*(w/2-.496-.139*i)
      k.box(x,y-.82,a-.036,.069,.439,.022,intense(trim,1.36-i*.36),k.mat.light,0,-.294*d)
    }
    k.box(d*(w/2-.32),y-1.42,a+.095,.183,2.03,.185,P.ink,metal)
  }
  if(first){
    k.card(0,y+.016,3.21,4.35,1.31,intense(0xe4deff,1.09),decals,decal(DECAL.run),-H)
    k.card(0,y+.016,1.3,4.79,.31,intense(P.white,.89),decals,decal(DECAL.finish),-H)
    for(let i=0;i<3;i++)k.card(0,y+.016,5.2+i*.93,2.15,.735,intense(course.hue,1.04+i*.33),decals,decal(DECAL.arrows),-H)
  }
  if(!finish&&length>7.5&&!first) {
    k.card(0,y+.016,a+3.15,3.72,.94,intense(P.white,.63),decals,decal(DECAL.seal),-H)
  }
}

/** Recessed mini-tramp. The same contact function moves both the runner
 * and the bed. The springs relax after the athlete has left the surface. */
function trampoline(k:Kit,e:Event) {
  const len=SPRING_LENGTH,w=SPRING_WIDTH,at=e.edge-len*.5,y=e.y
  const {metal,paint,ink,cloth,decals}=k.mat
  const pad=new Kit(k.mat,'Spring bed / '+e.name,k.group)
  const band=routeLight(pad,e)
  for(const d of [-1,1]){
    const x=1.971*d
    k.box(2.29*d,y-.159,at,1.243,.308,len,P.ink,metal)
    k.pad(2.249*d,y-.04,at,1.123,.081,len-.022,.022,0x2d3466,paint)
    k.box(x,y-.185,at,.94,.068,len,0x121322,ink)
    for(let i=0;i<10;i++){
      const z=at-len/2+.189+i*(len-.378)/9
      k.cylinder(d*1.596,y-.089,z,.041,.199,P.steel,metal,8,0,H)
      for(let j=0;j<4;j++)k.cylinder(d*(1.55+j*.033),y-.089,z,.055,.014,P.silver,metal,7,0,H)
    }
    pad.pad(d*(w/2-.078),-.054,0,.159,.108,len-.036,.03,P.red,paint)
    pad.box(d*(w/2-.172),-.002,0,.017,.007,len-.071,0xff8570,band)
    pad.box(d*(w/2-.312),-.001,0,.008,.003,len-.102,P.steel,paint)
    for(let i=0;i<8;i++){
      const z=-len/2+.251+(len-.502)*i/7
      pad.box(d*(w/2-.226),-.001,z,.094,.003,.055,P.silver,paint,0,0,d*.369)
    }
  }
  pad.box(0,-.074,0,w-.111,.066,len-.028,0x1b1933,ink)
  pad.pad(0,-.031,0,w-.294,.062,len-.031,.021,0x22284b,cloth)
  pad.card(0,.0015,0,2.079,len*.477,intense(P.gold,1.52),decals,decal(DECAL.arrows),-H)
  for(let j=0;j<2;j++)pad.box(0,0,len*.5-.122-j*.129,2.38,.004,j?.033:.087,P.gold,band)
  const bed=pad.bake()
  bed.position.set(0,y,-at)
  return (r:Run)=>{
    let dy=0
    if(r.e===e){
      if(r.status==='ground')dy=springY(e.edge-r.s,r.x)
      else if(r.flight?.entry&&!r.flight.free){
        const f=r.flight
        dy=springReturn(springY(e.edge-f.from.s,f.from.x),f.time)
      }
    }
    bed.position.y=y+dy
  }
}

export function launchStrip(k:Kit,e:Event,c:Course,lane=-1) {
  const wall=e.kind==='wall',spring=isSpring(e)
  const s=e.edge+(wall?CLIMB.start:0)
  const len=wall?WALL_LINE+CLIMB.start:spring?SPRING_LENGTH:3.74
  const y=e.y
  const at=s-len/2
  const {decals}=k.mat
  const band=routeLight(k,e,lane)
  if(!spring)k.box(0,y-.019,at,4.1,.046,len,0x2e2c59,k.mat.runway)
  for(const d of [-1,1]){
    k.box(d*1.94,y+.016,at,.067,.012,len,0xffcf57,band)
    for(let i=0;i<6;i++) k.box(d*1.783,y+.016,s-.33-(len-.44)/6*i,.15,.014,.078,
      i<2?P.white:P.gold,k.mat.light,0,0,-.52*d)
    if(!wall){
      const x=d*2.83
      casing(k,x,y+.31,s-.315,.53,.85,.58,c.hue)
      k.box(x,y+.764,s-.315,.399,.051,.445,P.ice,band)
      k.card(x,y+.375,s-.616,1.02,.276,P.white,decals,decal(DECAL.num+e.index))
    }
  }
  if(spring)return trampoline(k,e)
  const top=y+.006
  k.card(0,top,at,2.17,len*.46,intense(0xffcc37,1.5),decals,decal(DECAL.arrows),-H)
  for(let j=0;j<2;j++) {
    k.box(0,top-.004,s-.12-j*.129,3.91,.009,j?.038:.105,0xffca4c,band)
  }
}

export function lightstickRun(k:Kit,e:Event) {
  const y=e.y
  for(const ds of RUSH_PADS) {
    const s=e.edge+ds
    k.pad(0,y+.345,s,5.48,.69,.455,.079,0xce2351)
    k.pad(0,y+.663,s,5.55,.134,.47,.061,0xf33b64)
    k.box(0,y+.31,s-.23,5.27,.138,.016,P.ink,k.mat.ink)
    k.light(0,y+.36,s-.24,5.24,.047,.015,P.cyan,1.92)
    k.card(0,y+.35,s-.26,1.5,.36,intense(P.white,1.15),k.mat.decals,decal(DECAL.arrows))
    for(const d of [-1,1]) {
      k.box(d*2.43,y+.367,s,.145,.74,.47,P.ink,k.mat.metal)
      k.light(d*2.43,y+.41,s-.25,.12,.43,.031,P.cyan,2.8)
    }
  }
  for(const [index,ds] of RUSH_GATES.entries()){
    const s=e.edge+ds
    const signal=routeLight(k,e,index)
    for(const d of [-1,1]){
      const x=d*2.66
      k.pad(x,y+1.05,s,.55,2.1,.76,.072,0xb01341)
      k.box(x,y+1.68,s,.58,.64,.78,0x27142f,k.mat.metal)
      k.cylinder(x,y+1.67,s-.414,.19,.085,P.silver,k.mat.metal,12,H)
      k.cylinder(x,y+1.67,s-.464,.155,.026,intense(P.pink,2.47),signal,12,H)
      k.light(x,y+.584,s-.39,.096,.91,.061,P.pink,2.7)
    }
    k.pad(0,y+1.7,s,5.24,.99,.6,.095,0x41183f)
    for(let j=0;j<3;j++)k.cylinder(0,y+1.243+j*.39,s-.255,.093,4.82,intense(P.pink,2.05),signal,14,0,H)
    k.box(0,y+1.65,s-.43,2.21,.86,.118,0x24143a)
    k.card(0,y+1.65,s-.51,1.97,.65,intense(P.white,2.35),k.mat.decals,decal(DECAL.arrows),0,0,Math.PI)
    k.card(0,y+.029,s-2.13,3.46,.78,intense(P.rose,1.27),k.mat.decals,decal(DECAL.danger),-H)
  }
}

function rampEdge(theta:number,off=0):[number,number] {
  return [CLIMB.radius-(CLIMB.radius-off)*Math.cos(theta),(CLIMB.radius-off)*Math.sin(theta)]
}

/** A continuous quarter pipe, two edge return flanges, grip pocket, summit
 * deck and accurately sized lip. The grip camera can see down either side. */
export function warpedWall(k:Kit,e:Event,c:Course,mega=false) {
  const y=e.y,s=e.edge,r=CLIMB.radius,w=4.18
  const rise=mega?MEGA.height:CLIMB.height,top=y+rise
  const {metal,paint,ink,light,decals}=k.mat
  const track=(x0:number,x1:number,off:number,colour:number,role:T.Material)=>{
    const rows:[V3,V3][]=[]
    for(let j=0;j<=40;j++){
      const [dy,ds]=rampEdge(j*H/40,off)
      rows.push([[x0,y+dy,s+ds],[x1,y+dy,s+ds]])
    }
    rows.push([[x0,top-.09,s+r-off],[x1,top-.09,s+r-off]])
    k.strip(rows,colour,role)
  }
  track(-w/2,w/2,0,mega?0x3f2044:0x34406a,paint)
  for(const d of [-1,1]){
    const x=d*w*.5
    for(const [a,b,c0,role] of [
      [0,.187,P.red,paint],[.196,.248,c.hue,light],[.255,.397,P.ink,metal],
      [.418,.44,0x99b3d5,paint],[1.16,1.2,P.gold,light],
    ] as const){
      const l=x-a*d,u=x-b*d
      track(Math.min(l,u),Math.max(l,u),.011,c0,role)
    }
    const shell=new T.Shape()
    shell.moveTo(0,-.021)
    for(let i=1;i<=38;i++){
      const [h,t]=rampEdge(i*H/38,-.019)
      shell.lineTo(t,h)
    }
    shell.lineTo(r+.01,rise-.105);shell.lineTo(8.13,rise-.105);shell.lineTo(8.13,-1.47)
    shell.lineTo(0,-1.47);shell.closePath()
    const sg=new T.ShapeGeometry(shell)
    if(d<0){
      const p=sg.getAttribute('position')
      for(let i=0;i<p.count;i++)p.setX(i,-p.getX(i))
      const ix=sg.index!
      for(let i=0;i<ix.count;i+=3) {
        const tmp=ix.getX(i);ix.setX(i,ix.getX(i+1));ix.setX(i+1,tmp)
      }
      sg.computeVertexNormals()
    }
    k.put(sg,0x242953,paint,x,y,s,0,0,d>0?H:-H)
    k.card(x+d*.036,y+rise*.475,s+5.25,4.8,1.79,intense(P.white,1.3),decals,
      decal(DECAL.banner,2,3),0,d*H)
    for(let i=0;i<27;i++){
      const [a,b]=rampEdge(i*H/27,-.054),[v,z]=rampEdge((i+1)*H/27,-.054)
      k.rod([x,a+y,b+s],[x,v+y,z+s],.064,P.steel,metal,6)
      const [a1,b1]=rampEdge(i*H/27,-.159),[v1,z1]=rampEdge((i+1)*H/27,-.159)
      k.rod([x+.043*d,a1+y,b1+s],[x+.043*d,v1+y,z1+s],.023,intense(c.accent,2.05),light,5)
    }
    k.box(x,y+(r+rise)*.5,s+r+.062,.134,rise-r-.12,.129,P.steel,metal)
    k.light(x+d*.037,y+(r+rise)*.5,s+r+.151,.089,rise-r-.13,.043,c.accent,1.94)
    for(let j=0;j<Math.floor((rise-.1)/.25);j++){
      const h=.163+j*.25
      const t=h<r?Math.sqrt(r*r-(r-h)**2):r
      k.box(x+d*.016,y+h,s+t+.43,.038,.03,j%4===0?.34:.17,P.silver,metal)
    }
    k.box(x,y-.645,s+5.3,.145,1.39,5.5,0x0f1226,ink)
  }
  k.card(0,top-.66,s+r-.025,1.76,.49,intense(P.white,1.16),decals,decal(mega?DECAL.high:DECAL.wall))
  if(mega){
    const boost=routeLight(k,e,-2)
    k.card(0,y+3.96,s+r-.022,2.77,.88,intense(P.gold,2),decals,decal(DECAL.mega))
    for(const d of [-1,1]){
      for(let j=0;j<3;j++){
        k.box(d*.518,y+3.225-j*.216,s+r-.016,1.162,.086,.016,P.gold,boost,0,-.441*d)
      }
      k.box(d*1.35,y+4.352,s+r-.022,.049,1.978,.045,P.gold,boost)
      k.light(d*1.727,top-.45,s+r-.025,.272,.047,.036,c.hue,2.73)
    }
  }
  railPocket(k,s+r,top,w,c.hue)
  deck(k,s+r+.071,s+8.13,top,c,false,true,w)
}

export function podium(k:Kit,e:Event,c:Course,f:Finishes,mega=false) {
  const {metal,paint,decals,light}=k.mat
  const rope=e.kind==='rope'||e.kind==='shutters',origin=podiumOrigin(e)
  const y=e.top+(mega?MEGA.extra:0)
  const twin=c.id===0&&e.kind==='wall'
  const nozzle=twin?1.927:2.28
  const x=BUZZER.x,s=origin.s+BUZZER.s
  if(rope){
    deck(k,e.end,e.end+5.55,e.top,c,false,true,4.68)
    for(const d of [-1,1])truss(k,[d*1.86,e.y-1.54,e.end+1.25],[d*1.86,y-.34,e.end+1.25],.57)
  }
  k.cylinder(x,y+.028,s,.48,.056,0x11112c,metal,28)
  k.cylinder(x,y+.069,s,.38,.081,0x93afdf,metal,24)
  k.cone(x,y+.328,s,.147,.283,.49,0x202442,metal,16)
  k.cylinder(x,y+.655,s,.149,.397,0xe72155,paint,20)
  for(let i=0;i<3;i++) k.cylinder(x,y+.562+i*.086,s,.154,.021,intense(P.white,1.32),light,20)
  k.cone(x,y+.793,s,.288,.147,.17,0x12162c,metal,24)
  k.cylinder(x,y+.884,s,.292,.077,P.red,paint,32)
  k.cylinder(x,y+.922,s,.273,.045,P.silver,metal,32)
  k.cylinder(x,y+.943,s,.193,.025,P.black,metal,32)
  k.cylinder(x,y+.954,s,.173,.016,intense(P.gold,2.8),light,32)
  for(let j=0;j<12;j++){
    const a=j*Math.PI/6
    k.cylinder(x+.233*Math.sin(a),y+.949,s+.233*Math.cos(a),.014,.009,P.black,metal,6)
  }
  const cap=new Kit(k.mat,'Buzzer • cap',k.group)
  cap.cylinder(0,-.051,0,.139,.081,0xc00623,paint,32)
  cap.bulb(0,0,0,BUZZER.dome,BUZZER.domeHeight,BUZZER.dome,0xff1a39,paint,32)
  cap.ring(0,0,0,.136,.0043,intense(0xff3d29,3.8),light,H,0,32)
  const top=cap.bake(true)
  const stand=new Kit(k.mat,'Summit • finish rig',k.group)
  for(const d of [-1,1]){
    const px=(twin?2.019:3.48)*d
    truss(stand,[px,y-1.23,s+3.08],[px,y+5.88,s+3.08],.39)
    stand.light(px,y+2.78,s+2.868,.053,5.61,.045,c.hue,2.14)
    stand.rod([px-d*.25,y+3.21,s+3.08],[px-d*.25,y+5.88,s+3.08],.052,P.silver)
    stand.cylinder(px,y+5.67,s+3.08,.177,.214,P.ink,metal,12,H)
    stand.ring(px,y+5.67,s+2.963,.128,.018,P.gold,light,0,0,18)
    for(let j=0;j<3;j++) {
      stand.cylinder(nozzle*d,y+.08,s-1.21+j*1.67,.128,.26,P.ink,metal,10)
      stand.cylinder(nozzle*d,y+.225,s-1.21+j*1.67,.1,.047,intense(P.gold,2.9),light,10)
    }
  }
  stand.bake(false)
  // The travelling LED header folds upstage on its upper axle. The two
  // tower guides carry both ends so the sky opens over the podium.
  const screen=new Kit(k.mat,'Summit • fly screen',k.group)
  screen.box(0,-1.047,0,6.12,1.97,.174,P.ink,metal)
  screen.card(0,-1.047,-.103,6,1.9,intense(P.white,1.17),decals,decal(DECAL.banner,2,3))
  screen.rod([-3.37,0,0],[3.37,0,0],.085,P.steel,metal,12)
  screen.light(0,-2.015,.091,6.08,.033,.036,P.gold,1.68)
  for(const d of [-1,1]){
    screen.cylinder(d*3.23,0,0,.136,.146,P.black,metal,16,0,H)
    screen.rod([d*3.04,-.136,0],[d*3.04,0,0],.047,P.silver)
  }
  const led=screen.bake(false)
  if(twin)led.scale.set(.573,.764,1)
  led.position.set(0,y+4.397,-s-3.08)
  const p={x,s,y:y-CLIMB.height}
  top.position.set(x,y+.967,-s)
  return (run:Run)=>{
    const selected=run.mega===mega
    if(selected)f.buzzer.value.set(x+run.lane,-s)
    top.position.y=p.y+buzzerTop(selected&&run.e===e&&run.pose.action==='buzzer'?run.pose.phase:0)-BUZZER.domeHeight
    const age=selected?f.sealAge.value:-1
    const lift=smooth((age-.032)/1.052)
    led.position.y=y+4.397+lift*1.34
    // Continue through the horizontal before the low-angle celebration.
    // A flat, half-open screen is visible overhead on a tall phone.
    led.rotation.x=-Math.PI*smooth((age-.052)/1.144)
  }
}
