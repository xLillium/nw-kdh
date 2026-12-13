import { clamp, smooth, type Mark } from './courses'

export const PERFECT=.795
export type Zone=[number,number]
export const jumpQuality=(dist:number,wide:number)=>clamp(1-Math.abs(dist-.24*wide)/(.88*wide),.16,1)
export const swingQuality=(u:number)=>clamp(1-Math.abs(u-.422)*3.58,.22,1)
export const glideQuality=(u:number)=>clamp(1-Math.abs(u-.777)*3.42,.12,1)
export const wheelQuality=(u:number)=>clamp(1-Math.abs(u-.5)*3.22,.13,1)
export const wallQuality=(u:number)=>clamp(1-Math.abs(u-.8)/.7)
export const crossingQuality=(u:number)=>clamp(.46+(u-.72)*2.4,.46,1)
export const slideQuality=(u:number)=>clamp(1-Math.abs(u-.65)*1.76,.36,1)
export const onApproach=(dist:number,wide:number)=>clamp(1-(dist+.65)/(wide+3.65))
export const onSlide=(dist:number)=>clamp(1-dist/8)
export const SLIDE_CUE=6.86
// Clearance in front of the lightstick housing plus the distance covered
// while the athlete lowers her shoulders. Measured on the skinned mesh.
export const slideRoom=(speed:number)=>.55+Math.max(4,speed)*.126
export const onTime=(q:number)=>q>PERFECT
export const zones={
  swing:[.422-(1-PERFECT)/3.58,.422+(1-PERFECT)/3.58] as Zone,
  glider:[.777-(1-PERFECT)/3.42,.777+(1-PERFECT)/3.42] as Zone,
  wheel:[.5-(1-PERFECT)/3.22,.5+(1-PERFECT)/3.22] as Zone,
  side:[.8-(1-PERFECT)*.7,.8+(1-PERFECT)*.7] as Zone,
  slide:[.65-(1-PERFECT)/1.76,.65+(1-PERFECT)/1.76] as Zone,
  transfer:[.72+(PERFECT-.46)/2.4,1] as Zone,
  takeoff(wide:number):Zone{
    const radius=(1-PERFECT)*.88
    return [onApproach(wide*(.24+radius),wide),onApproach(wide*(.24-radius),wide)]
  },
}

/** Extend the jump rather than modifying the official clock. Early, long
 * reaches need a higher arc and a deeper landing. A clean plant redirects
 * more horizontal speed into the next stride. */
export const reachCost=(quality:number)=>1-smooth((quality-.2)/.67)

export function jumpTime(dist:number,quality:number,pads:boolean,spring:boolean,boost:boolean,from?:Mark){
  const reach=reachCost(quality)
  const crossing=from?.hold==='ledge'||from?.hold==='spider'
  const travel=.24+dist/(pads?13.75:14.5)+(spring?.092:0)-(boost?.048:0)
  return clamp(clamp(travel,.39,.855)+reach*(crossing?.36:.285)-.046*smooth((quality-.76)/.22),.384,.993)
}

export function lift(duration:number,delta:number,spring:boolean,short:boolean){
  // y(u) = lerp(start,end,u) + 4*h*u*(1-u). The second derivative
  // is -8*h/T². For the same jump style it should not explode as T drops.
  const g=spring?18.4:15.72
  const h=g*duration*duration/8
  const margin=short?.323:.368
  return clamp(Math.max(h,margin,Math.abs(delta)*.36),0,1.58)
}
