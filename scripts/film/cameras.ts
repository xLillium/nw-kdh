import * as T from 'three/webgpu'
import type { Run } from '../../src/run/Run'
import type { ReplayCamera } from '../../src/run/replay'
import type { Arena } from '../../src/world/Arena'
import { clamp,mix,smooth } from '../../src/run/courses'
import type { Angle } from './edit'

export function rig(angle:Angle):ReplayCamera{
  return angle==='broadcast'||angle==='profile'||angle==='director'?angle:'chase'
}
const lead=new T.Vector3(),eye=new T.Vector3()
export function camera(arena:Arena,r:Run,angle:Angle,p:number) {
  const gfx=arena.gfx,cam=gfx.camera
  const portrait=cam.aspect<1
  const a=portrait?1:0
  const aim=(x:number,y:number,s:number,tx:number,ty:number,ts:number,fov:number,dutch=0)=>{
    cam.clearViewOffset()
    cam.position.set(x,y,-s)
    cam.up.set(0,1,0);cam.lookAt(tx,ty,-ts)
    cam.rotateZ(dutch)
    cam.fov=fov
    gfx.focus.subject.set(tx,ty,-ts)
  }
  switch(angle){
    case 'opening':{
      // The leading camera backs out at takeoff. Follow some of the
      // athlete's head movement but leave the vertical stride readable.
      arena.hero.head.getWorldPosition(lead)
      arena.hero.chest.getWorldPosition(eye)
      lead.lerp(eye,.26+.36*p)
      const u=p**1.45
      const d=1.008+u*1.07
      const theta=.67-.49*p
      aim(r.x+Math.sin(theta)*d,r.y+1.6-.81*p,r.s+Math.cos(theta)*d,
        lead.x,mix(1.42-.2*p,lead.y,.56),-lead.z,35.8+9*p+11*a,-.09+.127*p)
      break
    }
    case 'sprint':{
      const s=r.s
      aim(r.x+2.69-.58*p,r.y+.074+p*.47,s+.94-.57*p,
        r.x,r.y+.67+p*.334,s+.26,46.6+10.2*p+13*a,.074-.133*p)
      break
    }
    case 'water':{
      const z=1.84-p*2.59
      aim(5.78,.42+1.08*p,r.s+z,r.x*.853,.92+r.y*.7,r.s+.419,35.5+5.9*p+14*a,.024)
      break
    }
    case 'crane':{
      const u=smooth(p)
      aim(6.76-2.61*p,4.7+u*7.7,1.52+1.2*p,0,10.64+u*1.03,18.42,
        78-15*p+3*a,.103-.132*p)
      break
    }
    case 'summit':{
      const u=smooth(clamp(p*4.12))
      // Begin exactly at the salute lens. Hold a little breathing room
      // beside the performer for the game's own wordmark.
      cam.setViewOffset(cam.aspect,1,-.233*(1-a)*u*cam.aspect,.213*a*u,cam.aspect,1)
      cam.fov+=u*(2.1+4*a)
      break
    }
  }
  cam.updateProjectionMatrix();cam.updateMatrixWorld()
}
