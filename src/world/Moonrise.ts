import { SPIDER_WIDTH } from '../hero/holds'
import { SHAFT_HEIGHT,SHAFT_STRIDE,TOWER_HEIGHT,type Course } from '../run/courses'
import { lantern,truss } from './Architecture'
import { decal,DECAL } from './Art'
import { H,Kit,P,PI,TAU,intense,type V3 } from './Kit'
import { routeLight } from './RouteLight'

/** One tower for three uninterrupted climbs. The inner rails carry the
 * grips. Four outer towers hold the lamps, the crescent and the winch.
 * There is no scenery between the athlete and the travelling lens. */
export function moonrise(k:Kit,c:Course,rich:boolean){
  const [shaft,rack,line]=c.events
  const wall=shaft.targets[0],bar=rack.targets[0],cord=line.targets[0]
  const {glass,metal,light,paint,decals}=k.mat
  const finish=TOWER_HEIGHT,rise=SHAFT_HEIGHT,X=SPIDER_WIDTH/2
  const s=bar.s,top=cord.y+cord.rise+4.36,shaftDepth=1.486
  const crown=cord.s
  // The travelling hoist links the starting gate to the crown truss.
  const railX=.561,rail=finish+3.872
  truss(k,[-4.346,top,-.62],[4.346,top,-.62],.69,0x8794b1,1.71)
  for(const dir of [-1,1]){
    const x=4.346*dir
    truss(k,[x,-1.62,-.62],[x,top,-.62],.617,0x6a789a,1.75)
    k.rail([x,top-4.39,-.62],[x-3.66*dir,top,-.62],.183,P.steel)
    k.rail([x,top-4.39,-.62],[x,top,2.65],.203,P.steel)
    k.rail([x,top,-.62],[x,top,crown],.168,0x576387)
    k.box(x,.381,-.62,1.386,3.54,1.38,P.ink,metal)
  }
  truss(k,[railX,top+.036,-.62],[railX,top+.036,25.51],.433,0x65749c,1.7)
  k.box(railX,rail,12.445,.061,.099,26.15,P.silver,metal)
  k.box(railX,rail+.146,12.445,.027,.275,26.15,P.steel,metal)
  k.rod([railX,top+.144,25.47],[5.36,top,cord.s],.096,P.steel)
  k.rod([railX,top+.144,25.47],[-5.36,top,cord.s],.096,P.steel)
  for(const d of [-1,1]){
    const x=d*X,tint=d<0?c.hue:c.accent
    const twin=d<0?c.accent:c.hue
    const hot=intense(tint,2.1)

    // Two 8 m, hand-polished panes. The grip face is exactly the plane
    // tested by the athlete's palms and boots. All bolts are outboard.
    k.box(x+.039*d,4.521,wall.s,.078,9.72,shaftDepth,P.ice,glass)
    for(const dir of [-1,1]){
      const z=wall.s+dir*(shaftDepth*.5+.027)
      k.rail([x+.124*d,-.638,z],[x+.124*d,9.362,z],.086,0x34446a,metal)
      k.light(x+.112*d,4.46,z-.056,.031,9.693,.026,tint,1.3)
      k.box(x+.178*d,4.394,z,.083,9.998,.128,0x242345,paint)
    }
    for(let i=0;i<15;i++){
      const level=i*SHAFT_STRIDE
      const u=level+.473
      k.box(x+.14*d,u-.011,wall.s,.087,.064,1.522,P.ink,metal)
      k.box(x+.122*d,u,wall.s-.774,.135,.093,.092,P.white,routeLight(k,shaft,0,i))
      k.box(x+.087*d,u,wall.s,.018,.026,1.32,i%2?tint:P.silver,routeLight(k,shaft,0,i))
      const px=x+d*.291
      k.box(px,u,wall.s-.758,.22,.077,.124,i%2?P.ink:tint,paint)
      k.cylinder(px+d*.024,u,wall.s-.837,.028,.052,P.silver,metal,8,H)
    }
    for(const y of [-.173,2.127,4.411,6.689,9.22]){
      k.box(x+.211*d,y,wall.s,.208,.212,1.66,0x272945,metal)
      k.rod([x+.28*d,y,wall.s-.5],[2.7*d,y-.1,s-.307],.062,P.steel)
      k.rod([x+.28*d,y,wall.s+.55],[2.7*d,y-.1,s+.281],.062,P.steel)
      k.light(x+.228*d,y+.03,wall.s-.846,.126,.041,.044,y>9?P.gold:tint,2.12)
    }
    k.pad(x+d*.239,rise+1.273,wall.s,.347,.21,1.549,.038,0xd02256)
    k.light(x+.092*d,rise+1.25,wall.s-.031,.055,.05,1.47,P.gold,1.72)

    // Calibrated 1 m stage ruler and paired truss masts, flanked by
    // wider, lower outriggers. The central 3.5 m opening is kept clear.
    const mast=d*3.55,pylon=d*5.36
    truss(k,[mast,-1.62,s],[mast,top-1.6,s],.57,0x839abb,1.54)
    truss(k,[pylon,-1.59,cord.s],[pylon,top,cord.s],.744,0x98a4cc,1.38)
    truss(k,[pylon,-1.55,s-.948],[pylon,finish-3.98,s-.948],.577,0x8e9dc4,1.73)
    truss(k,[pylon,-1.53,cord.s+2.92],[pylon,finish-5.14,cord.s+2.92],.57,0x7183af,1.73)
    k.pad(mast,-.19,s,1.34,2.36,1.34,.082,0x1d1b3d)
    k.pad(pylon,-.36,cord.s,1.85,2.76,1.87,.08,P.ink)
    k.light(mast,.684,s-.681,1.14,.085,.033,tint,1.8)
    k.box(d*2.7,12.58,s,.337,25.39,.24,0x171632,metal)
    k.light(d*2.538,12.56,s-.137,.037,25.38,.048,tint,1.71)
    for(let i=0;i<=25;i++){
      const line=i%5===0,cx=d*(line?2.645:2.705)
      k.box(cx,i+.083,s-.143,line?.28:.146,.031,.047,line?intense(P.gold,2.38):P.white,light)
      if(rich)for(let j=1;j<=3&&i!==25;j++)
        k.box(d*2.739,i+.083+j*.25,s-.143,.076,.017,.043,P.steel,light)
      if(i<24&&i%2===0){
        k.rail([mast,1.3+i,s],[d*2.69,1.25+i,s],.092,P.steel)
        k.cylinder(mast,1.3+i,s-.392,.153,.391,0x172039,metal,10,H)
        k.cylinder(mast,1.3+i,s-.595,.112,.026,intense(i%4?twin:P.ice,2.4),light,10,H)
      }
    }
    for(let i=0;i<=6;i++){
      const h=i*3.49
      k.box(pylon,h,cord.s,.985,.227,1.096,P.ink,metal)
      k.light(pylon,h+.023,cord.s-.562,.83,.092,.057,tint,2.5)
      k.rail([pylon,h,cord.s],[pylon,h,s-.948],.182,P.steel)
      k.rail([mast,h,s],[pylon,h,cord.s],.147,P.steel)
      if(i<6){
        k.rod([mast,h,s],[pylon,h+3.49,cord.s],.071,P.silver)
        k.rod([pylon,h,cord.s],[mast,h+3.49,s],.068,P.steel)
        k.rod([pylon,h,s-.948],[pylon,h+3.49,cord.s],.071,P.steel)
        if(i<5)k.rail([pylon,h,cord.s+2.92],[pylon,h,cord.s],.168,0x5c6381)
      }
    }
    for(let i=0;i<3;i++){
      const h=[3.78,12.07,19.273][i]
      const face=d*(i===2?4.477:4.617),span=i===2?6.86:5.964
      k.pad(face,h,s-1.26,1.567,span,.17,.061,0x20234c)
      k.card(face,h,s-1.358,span-.118,1.429,intense(P.white,1.12),decals,
        decal([d<0?DECAL.huntr:DECAL.rumi,d<0?DECAL.cheer:DECAL.seoul,DECAL.rush][i]),0,0,d*H)
      k.light(face,h-span*.5,s-1.314,1.526,.065,.127,tint,2.479)
      k.light(face,h+span*.5,s-1.314,1.526,.065,.127,i===2?P.gold:twin,2.263)
    }

    // Cantilevered wings echo the flare of the tiled roofs below.
    for(let i=0;i<3;i++){
      const h=[7.76,15.92,23.12][i]
      const wing:V3[]=[],brace:V3[]=[]
      const reach=4.2-i*.78
      for(let j=0;j<=12;j++){
        const t=j/12,x=d*(4.78+t*reach),y=h+t**3*.963
        wing.push([x,y,s-.16]);brace.push([x,y-.295,s-.148])
        if(j===0||j===6||j===12)k.rod([x,y,s-.16],[x,y-.295,s-.15],.056,P.gold)
        if(j===11)lantern(k,x,y-.25,s-.16,.284,i===2?0xffbe71:0xff916e)
      }
      k.strand(wing,.118,0x10556b,metal,16)
      k.strand(brace,.035,hot,light,16)
      k.rail([pylon,h-2.27,cord.s],[d*(4.71+reach),h+.684,s-.166],.176,0x32516c)
      k.rod([pylon,h+1.449,cord.s],[d*(4.71+reach),h+.684,s-.166],.032,P.silver)
      k.bulb(d*(4.78+reach),h+.963,s-.16,.114,.187,.119,intense(P.gold,1.64),light)
    }
  }

  // The winch carries the rope load into the outer uprights. Keep the
  // final jump underneath the crossbeam and forward of every cable.
  truss(k,[-5.36,top,crown],[5.36,top,crown],.641,P.silver,1.2)
  k.light(0,top-.369,crown-.247,9.94,.062,.047,P.gold,1.85)
  k.cylinder(0,top-.267,crown,.197,.67,P.ink,metal,14)
  k.cylinder(0,top-.527,crown,.208,.062,0xff3e58,paint,14)
  k.cylinder(0,top-.27,crown,.266,.553,P.steel,metal,12,0,H)
  for(const d of [-1,1]){
    k.cylinder(.258*d,top-.27,crown,.301,.073,P.ink,metal,14,0,H)
    k.cylinder(.301*d,top-.27,crown,.178,.033,P.gold,light,14,0,H)
  }
  for(const h of [3.18,7.19,15.42,22.94]){
    const r=8.46-h*.067
    k.ring(0,h,s,r,.104,0x555c81,metal,H,0,56)
    k.ring(0,h+.157,s,r,.032,intense(h>20?P.gold:h<10?c.hue:c.accent,1.89),light,H,0,56)
  }
  // An eight-point halo is visible around the top deck from far below.
  for(const [r,h] of [[6.37,top+.338],[5.76,top+.02],[5.346,top+.59]]){
    k.ring(0,h,crown,r,.112,0xb47c37,metal,H,0,64)
    k.ring(0,h-.136,crown,r,.048,intense(P.gold,2.49),light,H,0,64)
  }
  for(let i=0;i<16;i++){
    const a=TAU*i/16,cs=Math.cos(a),sn=Math.sin(a),high=i%2===0
    const point=(r:number,y:number):V3=>[r*cs,top+y,crown+r*sn]
    const end=point(6.84,high?2.48:1.04)
    k.rod(point(5.35,.59),end,.089,0x815e46)
    k.rod(point(6.37,.338),end,.041,intense(high?P.gold:c.accent,2.44),light)
    if(high){
      k.bulb(...end,.137,.262,.137,intense(P.gold,2.01),light)
      if(rich)for(const d of [-1,1]){
        const theta=a+PI/16*d
        k.rod([5.76*Math.cos(theta),top+.02,crown+5.76*Math.sin(theta)],end,.029,0xe6a765)
      }
    }
  }
}
