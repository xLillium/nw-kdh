import type { Vector3 } from 'three/webgpu'
import { fingers } from './anatomy'
import { bell, poseQ, q, rx, ry, rz, step, v, type Joint, type Rig } from './rig'

/** Individual meshes have asymmetric wrist origins. Local digit angles are
 * followed by palm orientation and the wrist offset
 * (mm) from the centre of the heart. See scripts/hero/heart.py. */
const left = [
  53.1275,72.2926,31.896, 51.9401,58.4885,37.8802, 43.5213,52.5308,34.1227, 31.1925,49.0129,32.744,
  10.041,11.685,10.103, 50.6984,5.1899,-1.7414,
  67.872,9.55,13.3067, 101.7346,-59.0833,25.5921,
]
const right = [
  58.5852,72.4982,32.2123, 50.873,60.12,39.0155, 44.7127,53.4804,34.9947, 32.0193,50.0401,34.257,
  10.4967,7.6795,8.675, 49.888,5.3667,-.9423,
  64.1031,14.1455,10.977, 97.1663,-36.5047,21.214,
]

function upper(j:Joint,pitch:number,yaw:number,roll:number){
  j.read()
  j.aim(q().copy(poseQ(-pitch,yaw,-roll)).multiply(j.delta))
}

/** Continue the supplied two-foot salute without moving either shoe.
 * The hands share a moving reference frame through each breath, so both
 * pairs of fingertips stay together while the arms and shoulders move. */
export function celebrate(b:Rig,face:number[],t:number,centrePoint:Vector3){
  const settle=step(0,.82,t),show=step(.73,1.37,t)
  const focus=bell(.26,.65,.82,1.19,t)
  const beat=bell(1.13,1.53,1.77,2.38,t)
  const lift=bell(1.4,1.92,2.4,3.8,t)
  const pulse=Math.sin(t*2.7+.3)*settle
  const side=Math.sin(t*1.52-1.6)*show
  const nod=bell(2.42,2.73,2.88,3.23,t)
  b.hips.read()
  upper(b.spine[0],.44*pulse+focus,.9*side,side*.54)
  upper(b.spine[1],.43*pulse,.75*side,.36*side)
  upper(b.spine[2],.53*pulse,.4*side,.35*side)
  upper(b.neck,.54*pulse+3.1*focus,2.5*settle,1.2*lift)
  upper(b.head,.55*pulse+8.1*focus+3.21*nod+1.6*settle,3.9*settle+1.87*side,4.7*lift+2.35*side+2.87*show)
  face[1]=.83+.12*settle+.05*lift
  const eyes=(t+.25)%7.61
  face[2]=.08715-.052*show+.907*(bell(.72,.795,.821,.932,eyes)+bell(3.21,3.281,3.318,3.444,eyes)+bell(5.68,5.738,5.764,5.89,eyes))
  face[3]=.951*bell(1.29,1.396,1.65,1.79,t)
  const orientation=poseQ(-6.5+.88*pulse,182.5+.72*side,1.36*side+4.2*lift)
  const centre=v(.007*side,.388+.007*pulse+.013*beat+.009*lift,-.199-.032*beat-.014*lift)
    .add(b.hips.position)
  centrePoint.set(0,-.008,.026).applyQuaternion(orientation).add(centre)
  centrePoint.x*=-1;centrePoint.z*=-1
  for(const s of b.sides){
    const sign=s.sign,fit=sign>0?left:right
    const a=sign>0?step(.205,.984,t):step(.312,1.04,t)
    if(a<=0)continue
    const k=step(.37,.893,t)
    const {arm,shoulder}=s
    const links=[arm.start,arm.mid,arm.end,...s.digits.flat()]
    const start=a<1||k<1?links.map(j=>q().copy(j.node.quaternion)):undefined
    upper(shoulder,0,-sign*12*a,sign*(3+.7*pulse)*a)
    const wrist=v(sign*fit[21],fit[22],fit[23]).multiplyScalar(.001).applyQuaternion(orientation).add(centre)
    const pole=v(sign*.875,-.95,-.23).applyQuaternion(orientation)
    const palm=q().copy(orientation).multiply(ry(180+sign*fit[19])).multiply(rz(sign*fit[18])).multiply(rx(fit[20]))
    arm.solve(wrist,pole,palm,.004)
    fingers(s,1,fit)
    if(start){
      for(const [i,j] of links.entries())j.node.quaternion.slerp(start[i],1-(i<3?a:k))
    }
  }
  for(const [i,j] of b.braid.entries()){
    upper(j,.79*settle*Math.sin(3*t-.25*i),0,.41*side)
  }
}
