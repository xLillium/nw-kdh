import { BALL, ballAt, seat } from '../run/bridge'
import type { Course, Event } from '../run/courses'
import type { Run } from '../run/Run'
import { H, Kit, P, intense, TAU, type V3 } from './Kit'
import { gantry, truss, weldWheel } from './Architecture'
import { routeLight } from './RouteLight'

/** Padded red vinyl sleeves on hubs. The red paneling and racing stripes
 * turn with the ball while the bearing housing swings with the cables. */
function sleeve(k:Kit,e:Event,i:number){
  const r=BALL.radius
  const {paint,metal,light}=k.mat
  k.bulb(0,0,0,r,r,r,0xf3204c,paint,48)
  const lit=routeLight(k,e,i<2?0:-1)
  for(const d of [-1,1]){
    const cap=Math.sqrt(r*r-.24*.24)
    k.cylinder(d*cap,0,0,.248,.085,P.black,metal,32,0,H)
    k.cylinder(d*(cap+.031),0,0,.21,.062,P.steel,metal,24,0,H)
    k.ring(d*(cap+.049),0,0,.206,.014,P.silver,metal,0,H,28)
    k.ring(d*(cap+.069),0,0,.161,.019,intense(P.ice,1.26),lit,0,H,28)
    for(let n=0;n<6;n++){
      const a=TAU*n/6
      k.cylinder((cap+.053)*d,.206*Math.cos(a),.206*Math.sin(a),.025,.036,P.ink,metal,7,0,H)
    }
    const panel=(a:number,w:number,c:number,material=paint)=>{
      const rows:[V3,V3][]=[]
      for(let j=0;j<=56;j++){
        const theta=TAU*j/56
        const pt=(t:number):V3=>[d*Math.sin(t)*(r+.004),Math.cos(theta)*Math.cos(t)*(r+.004),
          Math.sin(theta)*Math.cos(t)*(r+.004)]
        rows.push([pt(a),pt(a+w)])
      }
      k.strip(rows,c,material,d<0)
    }
    panel(.914,.184,0x62143e)
    panel(.857,.032,P.rose)
    panel(.972,.05,P.white,light)
    panel(.454,.047,P.ice,lit)
  }
  // Stitched transverse grooves. A white chevron turns away underfoot.
  for(let n=0;n<6;n++){
    const theta=TAU*n/6
    const stripe=(a:number,w:number,tint:number,arrow:boolean)=>{
      const rows:[V3,V3][]=[]
      for(let j=0;j<=28;j++){
        const phi=(j/14-1)*(arrow?.347:.854)
        const point=(angle:number):V3=>{
          const u=angle+(arrow?.227*(1-Math.abs(j/14-1)):0)
          const b=(r+.0025)*Math.cos(phi)
          return [(r+.0025)*Math.sin(phi),b*Math.cos(u),b*Math.sin(u)]
        }
        rows.push([point(a),point(a+w)])
      }
      k.strip(rows,tint,arrow?lit:paint,true)
    }
    stripe(theta-.51,.034,0xb70c35,false)
    if(n%2===0)stripe(theta-.088,.082,P.white,true)
  }
}

export function spinningBridge(k:Kit,e:Event,c:Course){
  const anchor=e.y+BALL.length-BALL.radius
  const {metal,light}=k.mat
  const start=e.edge+.304,end=e.end-.304
  for(const z of [start,end])gantry(k,z,e.y,anchor-e.y+.35,c.hue,4.27)
  for(const d of [-1,1]){
    truss(k,[d*1.65,anchor+.341,start],[d*1.65,anchor+.341,end],.355)
    k.light(d*1.836,anchor+.162,(start+end)*.5,.043,.041,end-start,c.accent,2.1)
    k.rail([d*4.29,e.y+1.052,start],[d*4.29,e.y+1.052,end],.095,P.black,metal)
    k.light(d*4.237,e.y+1.052,(start+end)*.5,.03,.046,end-start,P.gold,2.2)
  }
  const motion=Array.from({length:BALL.count},(_,i)=>{
    const pole=e.edge+seat(i)
    const sling=new Kit(k.mat,'Bridge • axle '+(i+1),k.group)
    sling.group.position.set(0,anchor,-pole)
    const ball=new Kit(k.mat,'Bridge • globe '+(i+1),sling.group)
    sleeve(ball,e,i)
    ball.bake(true)
    ball.group.position.y=-BALL.length
    const y=-BALL.length
    sling.cylinder(0,y,0,.087,BALL.axle*2+.124,P.steel,metal,14,0,H)
    for(const d of [-1,1]){
      const x=d*1.65,h=d*BALL.axle
      k.box(x,anchor+.108,pole,.39,.255,.327,P.ink,metal)
      weldWheel(k,x,anchor,pole,.126,P.gold)
      const cord=(u:number):V3=>[x+(h-x)*u,u*y,0]
      sling.rod(cord(.018),cord(.976),.025,P.silver,metal,8)
      sling.rod(cord(.032),cord(.093),.048,P.black,metal,10)
      sling.rod(cord(.875),cord(.984),.053,P.ink,metal,10)
      for(const q of [.1,.831,.857,.907,.96]){
        sling.rod(cord(q),cord(q+.009),q>.86?.056:.032,intense(c.hue,1.98),light)
      }
      weldWheel(sling,h,y,0,.139,P.gold)
    }
    sling.bake(false)
    return (r:Run)=>{
      const a=ballAt(i,r.clock,r.bridge.hits[i])
      sling.group.rotation.x=a.angle
      ball.group.rotation.x=a.spin-a.angle
    }
  })
  return (r:Run)=>{for(const update of motion)update(r)}
}
