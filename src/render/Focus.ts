import * as T from 'three/webgpu'
import { float, mix, perspectiveDepthToViewZ, rtt, smoothstep, uniform, uv, vec2, vec3, vec4 } from 'three/tsl'
import { clamp } from '../run/courses'

/** A small, depth-isolated aperture. The second plane contains only the
 * stands, lanterns and distant course. Filter premultiplied light and
 * coverage together so a bright sleeve never bleeds into empty space.
 * Coordinates are camera-space metres, including in portrait. */
export class Focus {
  readonly subject=new T.Vector3()
  private readonly axis=uniform(3)
  private readonly pixel=uniform(new T.Vector2())
  private readonly radius=uniform(new T.Vector2())
  private readonly gain=uniform(1)
  private readonly depth=uniform(1)
  private readonly mask
  private readonly aperture
  constructor(frame:T.PassNode,private camera:T.PerspectiveCamera) {
    const hdr=frame.getTextureNode(),depth=frame.getTextureNode('depth')
    const near=float(camera.near),far=float(camera.far)
    const plane=this.axis
    const st=uv()
    const sample=(x:number,y:number)=>{
      const tap=st.add(this.pixel.mul(vec2(x,y)))
      const range=perspectiveDepthToViewZ(depth.sample(tap).r,near,far).negate().sub(plane)
      const coverage=smoothstep(1.35,5.9,range.mul(this.depth))
      return vec4(hdr.sample(tap).rgb.mul(coverage),coverage)
    }
    const half={depthBuffer:false,resolutionScale:.5}
    this.mask=rtt(sample(-.5,-.5).add(sample(.5,-.5)).add(sample(-.5,.5)).add(sample(.5,.5)).mul(.25),
      null,null,half)
    this.mask.value.name='Focus • far light'
    // Two interleaved pentagons and a denser rim keep lightsticks round.
    let gather=this.mask.mul(1.15)
    for(const [count,distance,offset] of [[5,.455,.14],[10,.88,.37]]){
      for(let i=0;i<count;i++){
        const a=i*(Math.PI*2/count)+offset
        const p=st.add(this.radius.mul(vec2(Math.cos(a)*distance,Math.sin(a)*distance)))
        gather=gather.add(this.mask.sample(p))
      }
    }
    this.aperture=rtt(gather.mul(1/16.15),null,null,half)
    this.aperture.value.name='Focus • bokeh'
  }
  blend(rgb:T.Node<'vec3'>,z:T.Node<'float'>) {
    const layer=this.aperture
    const dz=z.negate().sub(this.axis)
    const coverage=smoothstep(.011,.18,layer.a)
    const softness=smoothstep(1.23,8.48,dz.mul(this.depth)).mul(coverage).mul(this.gain)
    const colour=layer.rgb.div(layer.a.max(.009)).mul(vec3(.534,.586,.703))
    return mix(rgb,colour,softness)
  }
  setScale(ratio:number){
    this.mask.setResolutionScale(.5*ratio)
    this.aperture.setResolutionScale(.5*ratio)
  }
  update(width:number,height:number,aperture=1) {
    const eye=this.camera.matrixWorldInverse.elements
    const {x,y,z}=this.subject
    const distance=Math.max(.15,-(x*eye[2]+y*eye[6]+z*eye[10]+eye[14]))
    this.axis.value=distance
    const tele=clamp((74-this.camera.fov)/48)
    const edge=Math.min(height,width*1.1)
    // Keep at least the following landing inside a moving wide-angle
    // lens. A tight lens can still isolate a face, buzzer or high catch.
    const portrait=clamp((4.8-distance)*.57)*tele
    this.depth.value=.536+tele*.32+.21*portrait
    const radius=Math.max(1.37,edge*(.00289+tele*.00342+portrait*.00093))*Math.max(.18,aperture)
    this.pixel.value.set(1/width,1/height)
    this.radius.value.set(radius/width,radius/height)
    this.gain.value=(.762+tele*.174+portrait*.064)*clamp(aperture*1.9)
  }
  dispose(){
    this.aperture.dispose()
    this.mask.dispose()
  }
}
