import type { Run } from '../run/Run'
import type { Course, Event, Mark } from '../run/courses'
import { freeGlider, glideZone, gliderAt, railY, GLIDER_TRACK as track,
  GLIDER_AXLE as axle, GLIDER_WHEEL as wheel } from '../run/glider'
import { gantry, weldWheel } from './Architecture'
import { DECAL, decal } from './Art'
import { H, Kit, P, intense, type V3 } from './Kit'
import { routeLight } from './RouteLight'

const lacquer=0xb32b34,jade=0x116060,brass=0xe6a24e

/** The illustrated pair of upturned eaves are also the working rails.
 * The axles sit just above the silver running surface. The hangers sit
 * inside it, leaving the full extent of the grip unobstructed. */
export function dragonGlider(k:Kit,e:Event,m:Mark,index:number,c:Course){
  const {paint,metal,decals,ink,light}=k.mat
  const crest=railY(m,0)+axle+1.05
  const begin=gliderAt(m,glideZone(m)[0]).u
  for(const u of [.035,.954])gantry(k,m.s+m.span*u,e.y,crest-e.y,c.hue,6.45)
  const way=routeLight(k,e,index)
  const hanger=new Kit(k.mat,'Dragon Glider / bar '+(index+1),k.group)
  const moving=routeLight(hanger,e,index)
  const roller=new Kit(k.mat,'Dragon Glider / hubs '+(index+1),hanger.group)
  for(const d of [-1,1]){
    const x=m.x+d*track
    const spine=(dx:number,dy:number,a=0,b=1):V3[]=>Array.from({length:25},(_,i)=>{
      const u=a+(b-a)*i/24
      return [x+dx*d,railY(m,u)+axle+dy,m.s+u*m.span]
    })
    for(const t of [.035,.954]){
      const s=m.s+m.span*t,h=railY(m,t)+axle
      k.rail([x+.297*d,h-.25,s],[x+.297*d,crest-.11,s],.075,P.steel)
      k.rail([x+.297*d,h+.12,s],[x+.297*d,crest-.08,s+(t<.5?.7:-.7)],.048,P.silver)
      k.cylinder(x+d*.297,h+.15,s,.072,.135,brass,metal,10)
      k.rail([x+.058*d,h-.255,s],[x+.297*d,h-.255,s],.086,jade,paint)
    }
    // A broad jade fascia, stepped vermilion and gold moulding, and a
    // luminous outer edge. The hot section begins at the release mark.
    const bottom=spine(.118,-.381),top=spine(.118,-.156)
    k.strip(bottom.map((v,i)=>[v,top[i]]),jade,paint,d<0)
    k.strand(spine(0,-wheel-.061),.061,P.silver,metal,38,9)
    k.strand(spine(.124,-.17),.041,brass,metal,34)
    k.strand(spine(.124,-.358),.054,lacquer,paint,34)
    k.strand(spine(.13,-.262,0,begin),.019,intense(P.cyan,1.58),light,22)
    k.strand(spine(.13,-.262,begin),.034,intense(P.gold,1.77),way,22)
    k.strand(spine(.072,-.408,begin),.018,intense(P.white,1.21),way,15)
    for(let i=0;i<15;i++){
      const u=(i+.5)/15,s=m.s+u*m.span,y=railY(m,u)+axle
      k.cylinder(x+d*.145,y-.262,s,.069,.021,brass,metal,4,0,H)
      k.cylinder(x+d*.161,y-.262,s,.032,.024,u>=begin?P.gold:P.white,u>=begin?way:light,4,0,H)
    }
    for(const b of [0,1]){
      const s=m.s+b*m.span,y=railY(m,b)+axle,z=s+(b?.22:-.22)
      k.box(x,y-.265,z,.194,.204,.48,jade)
      k.pad(x,y,z,.265,.524,.096,.033,lacquer)
      k.cylinder(x,y,z+(b?-.061:.061),.128,.065,P.black,ink,10,H)
      k.pad(x,y+.246,z,.346,.108,.216,.041,brass,metal)
      k.box(x,y+.243,z,.363,.049,.125,intense(b?P.gold:P.cyan,1.9),b?way:light)
      k.bulb(x,y+.349,z,.071,.085,.071,brass,metal)
    }
    const a=track*d,h=a-.163*d
    weldWheel(roller,a,0,0,wheel,brass)
    hanger.rail([h,axle,0],[h,0,0],.065,P.steel)
    hanger.rail([h,axle-.085,0],[h,axle-.725,0],.106,lacquer,paint)
    hanger.box(h+d*.052,axle-.406,0,.025,.486,.066,intense(c.hue,1.85),moving)
    hanger.cylinder(h,axle,0,.091,.171,brass,metal,12,0,H)
    hanger.cylinder(h,0,0,.081,.204,brass,metal,12,0,H)
    hanger.cylinder(.476*d,0,0,.028,.311,lacquer,paint,12,0,H)
    hanger.cylinder(.404*d,0,0,.029,.065,intense(P.ice,1.91),moving,12,0,H)
    for(const y of [.34,.984])hanger.cylinder(h,y,0,.077,.082,P.gold,metal,8)
  }
  // The number is visible head-on while a runner is still on the ramp.
  k.pad(m.x,crest-.357,m.s+.035*m.span,1.47,.554,.165,.053,lacquer,paint)
  k.card(m.x,crest-.354,m.s+.035*m.span-.086,1.12,.364,intense(P.white,1.78),decals,decal(DECAL.num+index))
  hanger.cylinder(0,0,0,.024,1.688,brass,metal,14,0,H)
  const bar=hanger.bake(),hubs=roller.bake()
  hubs.position.y=axle
  return (r:Run)=>{
    const held=r.mark===m&&r.status==='hold'
    const hand=held?r.pose.grips?.left:undefined
    const g=freeGlider(m,r.clock,r.releases.get(m))
    const s=hand?-hand.z:g.gripS
    bar.position.set(m.x,hand?.y??g.gripY,-s)
    hubs.rotation.x=-(s-m.s)/wheel
  }
}
