import * as T from 'three/webgpu'
import { attribute, color, float, mix, sin, smoothstep, uniform, vertexColor } from 'three/tsl'
import type { Run } from '../run/Run'
import { RUSH_GATES, SHAFT_STRIDE,type Event } from '../run/courses'
import type { Optics } from '../render/Optics'
import type { Kit } from './Kit'

const id=(e:Event,index:number)=>e.index*32+index+4

/** Attach the same identifier to the two sides of a bar, the segments of
 * a launch line or the moving rim of a pad. No extra scene nodes per light. */
export function routeLight(k:Kit,e:Event,index=-1,rung=0){
  k.mark(k.mat.signals,'route',id(e,index),rung)
  return k.mat.signals
}

export class RouteLighting {
  readonly material=new T.MeshBasicNodeMaterial({side:T.DoubleSide})
  private channel=uniform(new T.Vector4(-10,-20,0,0))
  private motion=uniform(1)
  constructor(optics:Optics){
    const tag=attribute('route','vec2'),line=this.channel
    const here=smoothstep(.01,.25,tag.x.sub(line.x).abs()).oneMinus()
    const ahead=smoothstep(.01,.25,tag.x.sub(line.y).abs()).oneMinus()
    const requested=smoothstep(.01,.25,tag.y.sub(line.w).abs()).oneMinus()
    const warm=here.mul(requested).mul(line.z)
    const pulse=sin(optics.now.mul(5.1).add(tag.x)).mul(this.motion).mul(.18)
    const cold=mix(vertexColor().rgb,color(0x84f6ff),ahead.mul(.71))
    const bright=mix(cold,color(0xffc239),warm)
    const intensity=float(.61).add(ahead.mul(pulse.add(1.11))).add(here.mul(.26))
      .add(warm.mul(2.28)).add(optics.flow.mul(.146))
    this.material.colorNode=bright.mul(intensity)
  }
  update(r:Run,reduced:boolean){
    const {e,target}=r
    this.motion.value=reduced?0:1
    const riding=r.status==='ground'||r.status==='hold'||r.status==='ready'||r.wallPrompt
    if(!riding&&r.status!=='air'){this.channel.value.set(-20,-20,0,0);return}
    const h=r.timing
    let at=target,soon=r.flight?.index??target+1,rung=0
    if(e.kind==='wall'&&r.mega){at=-2;soon=-4}
    if(r.chooseLane)soon=-2
    if(e.kind==='rush'){
      const i=RUSH_GATES.findIndex(g=>g+.95>r.s-e.edge)
      if(i<0){this.channel.value.set(-20,-20,0,0);return}
      at=i;soon=-4
    }
    if(e.kind==='turnstiles'){at=r.turnstiles.next;soon=-4}
    if(e.kind==='shutters'){at=target+1;soon=-4}
    if(e.kind==='stairs'&&r.ride){
      rung=Math.min(6,Math.floor(r.ride.stroke)+1)
      if(r.ride.progress<.68)soon=-4
    }
    const bar=r.mark?.hold==='ladder'
    if(bar&&r.status==='hold'){
      rung=Math.min(r.rung+1,r.mark!.rise)
      if(r.rung<r.mark!.rise)soon=-4
    }
    if(e.kind==='chimney'&&r.status==='hold'){
      rung=Math.min(14,Math.floor(r.raised/SHAFT_STRIDE)+1)
      if(!r.climbBeat.peak)soon=-4
    }
    const ready=h.hot&&(h.key==='jump'||h.key==='slide')
    const next=r.course.vertical&&soon>0&&r.at<2?id(r.course.events[r.at+1],0):soon>-3?id(e,soon):-20
    this.channel.value.set(riding?id(e,at):-20,next,ready?1:0,rung)
  }
}
