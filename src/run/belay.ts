import { clamp, smooth, type Point } from './courses'

export type Belay = Point & { speed:number, slack:number, engage:number, clear:number }
const g=17.6
export const RESET_AFTER=.414
// The bright centre of the carriage has two sliding sleeves. After
// the hands have unwrapped, they retract before the belay passes through.
export const barOpening=(elapsed:number)=>.559*smooth((elapsed-.039)/.189)

/** Stage harness. A small allowance of loose line gives way to a loaded
 * spring. The analytical solution matches both position and velocity at
 * the handover, including a slip while moving up the wall. */
export function slip(at:Point,vy:number,rope:boolean):Belay {
  const speed=clamp(-vy,-1.7,6.52)
  const slack=.218
  const engage=(Math.sqrt(speed*speed+2*g*slack)-speed)/g
  return {...at,speed,slack,engage,clear:rope?.385:.257}
}
export function catchPath(b:Belay,age:number) {
  const t=age-b.engage
  let drop=age*(b.speed+.5*g*age)
  let velocity=b.speed+g*age
  if(t>0){
    const damping=9.11,omega=17.16
    const natural=Math.sqrt(omega*omega-damping*damping)
    const rest=g/(omega*omega),a=-rest
    const v=b.speed+g*b.engage
    const sin=Math.sin(natural*t),cos=Math.cos(natural*t)
    const c=(v+damping*a)/natural,k=Math.exp(-damping*t)
    const bend=(a*cos+c*sin)*k
    drop=b.slack+rest+bend
    velocity=natural*(c*cos-a*sin)*k-damping*bend
  }
  // Release away from the support and settle underneath the moving hoist.
  // Give the thumbs time to unwrap from the far side of the rope.
  const ease=smooth((age-.053)/.252),drift=Math.max(0,t-.11)
  const retreat=b.clear*ease-.032*(1-Math.cos(10*drift))*Math.exp(-2.44*drift)
  return {x:b.x+.023*ease,y:b.y-drop,s:b.s-retreat,vy:-velocity,contact:t}
}
