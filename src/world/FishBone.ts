import type { Course, Event, Mark } from '../run/courses'
import type { Run } from '../run/Run'
import { wheelAngle, wheelPlane, WHEEL } from '../run/wheels'
import { gantry } from './Architecture'
import { DECAL, decal } from './Art'
import { H, Kit, P, intense, TAU } from './Kit'
import { routeLight } from './RouteLight'

const vermilion=0xf0314a,vinyl=0x9b1134,enamel=0x076079,brass=0xd99c45

/** A tapered drum-like foot post with laced edges and a replaceable
 * rubber top. The timing ring and the corresponding baton share a channel. */
function post(k:Kit,e:Event,m:Mark,i:number){
  const {paint,metal,cloth,light,ink,decals}=k.mat
  const {x,y,s}=m,r=m.span*.5,way=routeLight(k,e,i)
  const base=e.y-1.66
  k.cylinder(x,(base+y-.47)/2,s,r*.36,y-.47-base,P.navy,metal,12)
  k.cone(x,y-.89,s,r*.76,r*.47,.88,enamel,paint,16)
  k.cylinder(x,y-.644,s,r*.755,.221,0x211739,paint,20)
  k.cylinder(x,y-.757,s,r*.753,.031,brass,metal,20)
  k.cylinder(x,y-1.198,s,r*.563,.061,intense(P.cyan,1.25),light,16)
  k.cone(x,y-.424,s,r*.989,r*.839,.276,vinyl,paint,24)
  for(let n=0;n<12;n++){
    const a=TAU*n/12,b=a+TAU/24
    k.rod([x+Math.cos(a)*r*.971,y-.317,s+Math.sin(a)*r*.971],
      [x+Math.cos(b)*r*.87,y-.521,s+Math.sin(b)*r*.87],.012,brass,metal,5)
    k.rod([x+Math.cos(a)*r*.971,y-.317,s+Math.sin(a)*r*.971],
      [x+Math.cos(a-TAU/24)*r*.87,y-.521,s+Math.sin(a-TAU/24)*r*.87],.012,brass,metal,5)
  }
  k.cylinder(x,y-.283,s,r,.076,brass,metal,32)
  k.cylinder(x,y-.213,s,r*.999,.073,intense(P.cyan,1.76),way,32)
  k.cylinder(x,y-.106,s,r,.142,0x1c2041,cloth,32)
  k.cone(x,y-.018,s,r*.95,r,.036,0x475179,cloth,32)
  k.cylinder(x,y+.0001,s,r*.712,.001,intense(0x282e4d,.62),ink,32)
  k.ring(x,y-.006,s,r*.884,.022,intense(P.ice,1.14),way,H,0,40)
  k.card(x,y+.002,s,.57,.27,0xd3c5fc,decals,decal(DECAL.num+i),-H)
}

function arms(k:Kit,e:Event,m:Mark,i:number,plane:number,y:number){
  const w=new Kit(k.mat,'Fish Bone / rotor '+(i+1),k.group)
  const way=routeLight(w,e,i)
  const {paint,metal,light}=w.mat
  const R=WHEEL.radius,L=WHEEL.length
  const body=m.rise>0?vermilion:0xe32a77
  w.cylinder(0,0,0,.313,.361,0x202542,metal,12,H)
  w.cylinder(0,0,0,.283,.38,brass,metal,12,H)
  w.cylinder(0,0,0,.237,.392,enamel,paint,12,H)
  for(const d of [-1,1]){
    w.ring(0,0,.201*d,.186,.014,intense(P.gold,2.1),light,0,0,18)
    w.cylinder(0,d*.449,0,.112,.522,P.silver,metal,12)
    w.cylinder(0,d*.413,0,.15,.187,vinyl,paint,16)
    w.cylinder(0,d*.51,0,.145,.045,intense(P.gold,2.07),way,16)
    // Seamed foam baton with a soft contrasting cap. The capsule used
    // for the sport collision ends at the centre of the padded tip.
    w.cylinder(0,d*((L+.557)*.5),0,R,L-.557,body,paint,16)
    w.cylinder(0,d*(L-.308),0,R+.001,.618,0xdce6ff,paint,16)
    w.bulb(0,d*L,0,R,R,R,0xdce6ff,paint,16)
    for(const a of [.646,.726,1.996,L-.587,L-.12]){
      w.cylinder(0,a*d,0,R+.004,a<2?.031:.044,a<2?brass:vinyl,paint,16)
    }
    w.cylinder(0,(L-.461)*d,0,R+.006,.131,0x391833,paint,16)
    w.cylinder(0,(L-.461)*d,0,R+.007,.067,intense(P.gold,1.93),way,16)
    w.cylinder(0,(L-.234)*d,0,R+.006,.046,intense(P.red,2.45),light,16)
    for(const dir of [-1,1]){
      w.box(dir*R,d*1.353,0,.006,1.136,.056,intense(0xff664e,1.39),way)
      w.box(0,d*1.353,dir*R,.039,.962,.005,intense(0xffb7a4,1.24),way)
    }
  }
  const rotor=w.bake()
  rotor.position.set(0,y,-plane)
  return (r:Run)=>{rotor.rotation.z=wheelAngle(m,r.clock)}
}

/** The two banks turn in opposite directions. A single exposed axle
 * provides a clean negative space between the posts and the paddles. */
export function fishBone(k:Kit,e:Event,c:Course){
  const {metal,light}=k.mat
  const y=e.y+WHEEL.axis
  const posts=e.targets.slice(0,-1)
  const planes=posts.map((m,i)=>wheelPlane(m,e.targets[i+1]))
  const first=planes[0]-1.327,last=planes.at(-1)!+1.26
  for(const s of [first,last]){
    gantry(k,s,e.y,WHEEL.axis,c.hue,6.12)
    k.cylinder(0,y,s,.391,.61,P.navy,metal,16,H)
    k.cylinder(0,y,s,.297,.652,brass,metal,16,H)
    k.cylinder(0,y,s,.222,.671,enamel,metal,16,H)
    for(const d of [-1,1])k.ring(0,y,s+d*.328,.276,.016,intense(P.gold,2),light)
  }
  k.cylinder(0,y,(first+last)/2,.138,last-first,0x576a99,metal,16,H)
  for(const d of [-1,1])k.rod([d*.133,y,first],[d*.133,y,last],.013,intense(P.cyan,1.64),light)
  const rotors=posts.map((m,i)=>{
    post(k,e,m,i)
    return arms(k,e,m,i,planes[i],y)
  })
  return (r:Run)=>{for(const spin of rotors)spin(r)}
}
