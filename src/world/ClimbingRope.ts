import * as T from 'three/webgpu'
import { color, cos, float, fwidth, mix, sin, smoothstep, uniform, uv, vec3 } from 'three/tsl'
import type { Course } from '../run/courses'
import type { Run } from '../run/Run'
import { ROPE_LINKS, ROPE_RADIUS, SummitLine } from '../run/rope'
import { TAU } from './Kit'

/** One continuous rope, including its gold band. The coloured wraps sit
 * flush with the fibre, so a hand sliding between them never clips a
 * protruding cylinder. Rebuild only the moved rings, after a push-off. */
export function climbingRope(course:Course,parent:T.Object3D) {
  const section=course.events.find(e=>e.kind==='rope')
  if(!section)return
  const mark=section.targets[0]
  const line=new SummitLine(mark)
  const n=14,height=ROPE_LINKS*line.link
  const geo=new T.CylinderGeometry(ROPE_RADIUS,ROPE_RADIUS,height,n,ROPE_LINKS,true)
  geo.boundingSphere=new T.Sphere(new T.Vector3(mark.x,line.top-height/2,0),height/2+.92)
  const pos=geo.getAttribute('position') as T.BufferAttribute
  const normal=geo.getAttribute('normal') as T.BufferAttribute
  pos.setUsage(T.DynamicDrawUsage);normal.setUsage(T.DynamicDrawUsage)
  const meshMat=new T.MeshStandardNodeMaterial({roughness:.56,metalness:.023})
  meshMat.name='Silk • signal band'
  const finish=uniform(0)
  const level=uv().y.mul(height).add(.18)
  const twist=uv().x.mul(TAU*3).add(level.mul(TAU/.106))
  const fibre=cos(twist).mul(.172).mul(smoothstep(.72,3.8,fwidth(twist)).oneMinus()).add(.867)
  const tags=smoothstep(.916,.951,sin(level.sub(.3425).mul(TAU/.55)))
  const band=smoothstep(.161,.185,level.sub(mark.rise+1.416).abs()).oneMinus()
  const tape=smoothstep(.351,.381,level).oneMinus().max(tags)
  const cotton=mix(color(0xffdfae),color(0xc43250),tape)
  meshMat.colorNode=mix(cotton,color(0xffc954),band).mul(fibre)
  meshMat.emissiveNode=vec3(1,.49,.038).mul(band).mul(finish.mul(2.27).add(.91))
    .add(cotton.mul(float(.126)))
  const mesh=new T.Mesh(geo,meshMat)
  mesh.position.z=-mark.s
  mesh.name='Summit • climbing rope'
  mesh.castShadow=mesh.receiveShadow=true
  parent.add(mesh)
  const spans=Array.from({length:n+1},(_,i)=>[Math.sin(i*TAU/n),Math.cos(i*TAU/n)])
  function shape(){
    const {x,y}=line
    for(let i=0;i<=ROPE_LINKS;i++){
      const lo=Math.max(0,i-1),hi=Math.min(ROPE_LINKS,i+1)
      const dx=x[hi]-x[lo],dy=y[hi]-y[lo],inv=1/Math.hypot(dx,dy)
      for(let j=0;j<=n;j++){
        const [s,c]=spans[j],k=i*(n+1)+j,nx=-s*dy*inv,ny=s*dx*inv
        pos.setXYZ(k,x[i]+nx*ROPE_RADIUS,y[i]+ny*ROPE_RADIUS,c*ROPE_RADIUS)
        normal.setXYZ(k,nx,ny,c)
      }
    }
    pos.needsUpdate=normal.needsUpdate=true
  }
  shape()
  let moving=false
  return {
    update(r:Run){
      mesh.visible=r.s>section.start-76
      const push=r.releases.get(mark)
      if(!mesh.visible)return
      finish.value=push||r.e===section&&r.raised>=mark.rise-.68?1:0
      if(!push&&!moving)return
      line.update(r.clock,push)
      moving=!!push
      shape()
    },
    dispose(){meshMat.dispose()}
  }
}
