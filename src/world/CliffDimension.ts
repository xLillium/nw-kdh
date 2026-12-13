import type { Course, Event } from '../run/courses'
import type { Run } from '../run/Run'
import { ledgeLevel, ledgeSide } from '../run/cliff'
import { gantry, truss } from './Architecture'
import { decal, DECAL } from './Art'
import { H, Kit, P, intense } from './Kit'
import { routeLight } from './RouteLight'

const gold=0xf5b457,black=0x191834,shell=0x3c4776

/** Unlike the wall in the semi-final, these fingertip ledges hang free.
 * The two suspended carriages slide on pairs of polished piston rods. */
export function cliffDimension(k:Kit,e:Event,c:Course){
  const anchors=e.targets.slice(0,-1)
  const {metal,light,paint,decals,ink}=k.mat
  const crest=e.y+5.807
  const near=anchors[0].s-.28,far=anchors.at(-1)!.s+anchors.at(-1)!.span+.28
  for(const s of [near,far])gantry(k,s,e.y,crest-e.y,c.hue,6.12)
  for(const d of [-1,1]){
    const x=1.36*d
    truss(k,[x,crest,near],[x,crest,far],.402)
    k.rod([x+.211*d,crest-.212,near],[x+.211*d,crest-.212,far],.024,intense(P.ice,1.63),light)
    k.rod([x-.212*d,crest-.21,near],[x-.212*d,crest-.21,far],.024,intense(P.red,2.1),light)
  }
  const moving=anchors.map((m,i)=>{
    const axis=ledgeSide(m)
    const s=m.s+m.span*.5,len=m.span+1.06
    const a=new Kit(k.mat,'Cliff Dimension / rail '+(i+1),k.group)
    const cue=routeLight(a,e,i)
    const lip=m.x+axis*.2025,center=m.x+.455*axis
    // A 44 mm load-bearing ledge with a continuous flat top. Keep the
    // emission and warning paint below that plane at every extension.
    a.box(lip,-.022,s,.095,.044,len,0xff315f,paint)
    a.box(lip-axis*.046,-.019,s,.0032,.021,len,intense(P.rose,1.91),cue)
    a.box(center,.06,s,.41,.208,len,black,paint)
    a.pad(center,.287,s,.407,.407,len,.038,i===2?0x0d525e:0x232453,paint)
    a.box(center,.108,s,.421,.084,len,gold,metal)
    a.box(center,.125,s,.425,.025,len,intense(P.ice,1.43),light)
    a.box(center,.446,s,.411,.061,len,shell,metal)
    const zone=m.s+.72*m.span,bright=m.span*.28+.325
    a.box(lip,-.023,zone+.5*bright,.0954,.042,bright,intense(P.gold,2.07),cue)
    for(let n=0;n<6;n++){
      a.box(lip,-.0215,zone+(n+.31)*bright/6,.0956,.042,.022,P.black,ink)
    }
    for(const dir of [-1,1]){
      const wall=center+dir*.211
      const yaw=dir*H
      a.card(wall,.285,m.s+.332,1.029,.251,intense(0xe4f6ff,1.13),decals,decal(DECAL.num+i),0,yaw)
      a.card(wall,.285,m.s+m.span*.56,m.span*.41,.245,0xbcb2e8,decals,decal(DECAL.stepIcon),0,yaw)
      a.card(wall,.287,m.s+m.span-.2,.265,.279,intense(P.gold,1.68),decals,decal(DECAL.arrows),0,yaw,-dir*H)
      // The outside face stays readable from the reverse dolly.
      a.box(center+dir*.208,.036,zone+bright*.5,.014,.078,bright,intense(P.gold,1.27),cue)
      for(let j=0;j<7;j++){
        const d=zone+bright*(j+.5)/7
        a.box(wall+dir*.005,.036,d,.016,.069,.021,P.navy,paint)
      }
    }
    for(const dir of [-1,1]){
      const z=s+dir*(len*.5-.217),x=1.36*axis
      const fixed=crest-1.11,lower=m.y+1.72-m.rise+.49
      k.pad(x,crest-.31,z,.591,.235,.424,.036,shell,metal)
      k.cylinder(x,(fixed+crest-.34)*.5,z,.126,crest-.34-fixed,black,paint,14)
      k.cylinder(x,fixed+.13,z,.148,.123,gold,metal,12)
      k.cylinder(x,fixed+.031,z,.139,.058,intense(m.rise?P.cyan:P.gold,1.84),light,16)
      const reach=fixed-lower+.111
      a.cylinder(x,.517+reach*.5,z,.07,reach,0xccdeff,metal,12)
      a.cylinder(x,.589,z,.117,.274,0x535f84,metal,12)
      a.cylinder(x,.674,z,.122,.042,intense(P.cyan,1.36),cue,12)
      a.box(center+axis*.033,.231,z,.455,.54,.211,gold,metal)
      a.box(center+axis*.033,.205,z,.468,.316,.172,0xa02b41,paint)
      for(const face of [-1,1]){
        a.cylinder(center+face*.24,.216,z,.074,.022,0xdedff5,metal,8,0,H)
        a.cylinder(center+face*.255,.216,z,.042,.015,shell,metal,6,0,H)
      }
      a.box(center,.205,s+dir*(len*.5-.023),.42,.454,.055,0xc11146,paint)
      a.box(center,.215,s+dir*(len*.5+.013),.321,.056,.031,intense(c.hue,1.79),light)
    }
    const display=a.bake()
    return (r:Run)=>{display.position.y=ledgeLevel(m,r.clock)+1.72}
  })
  return (r:Run)=>{for(const update of moving)update(r)}
}
