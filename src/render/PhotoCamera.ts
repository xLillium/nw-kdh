import * as T from 'three/webgpu'
import type { Arena } from '../world/Arena'
import type { Run } from '../run/Run'
import type { Shot } from './Optics'
import { clamp } from '../run/courses'
import { CameraClearance } from './CameraClearance'

export type Composition='track'|'portrait'|'side'|'wide'
const strafe=new T.Vector3(),forward=new T.Vector3(),position=new T.Vector3()
const spherical=new T.Spherical(),rollQ=new T.Quaternion(),offset=new T.Quaternion()
const axis=new T.Vector3(0,0,1),yAxis=new T.Vector3(0,1,0)
const level=new T.Matrix4(),normal=new T.Quaternion()
const zero=new T.Quaternion()
const rad=Math.PI/180

/** A paused lens uses the same scene, skin pose, reflections and lights as
 * the race. Never call Runner.update while adjusting a still. Doing so would
 * advance the hair and change a hand contact when the user turned the lens. */
export class PhotoCamera {
  preset:Composition='track'
  zoom=1
  aperture=1
  exposure=0
  roll=0
  panX=0
  panY=0
  yaw=0
  pitch=0
  private original=new T.PerspectiveCamera()
  private focalPoint=new T.Vector3()
  private defaultFocus=new T.Vector3()
  private delta=new T.Quaternion()
  private az=0
  private el=0
  private radius=3
  private fov=72
  private trace=new CameraClearance()
  private obstacles:T.Mesh[]=[]
  private initialExposure=1
  private cached={angle:NaN,tilt:NaN,dist:0}
  private current:Run
  private lens:Shot
  private flash=false
  constructor(private arena:Arena,r:Run,lens:Shot) {
    this.initialExposure=arena.gfx.renderer.toneMappingExposure
    this.current=r;this.lens=lens
    const scene=arena.gfx.scene
    for(const ev of r.course.events){
      scene.getObjectByName(ev.name)?.traverse(o=>{
        const mesh=o as T.Mesh
        if(!mesh.isMesh||Array.isArray(mesh.material))return
        const m=mesh.material
        if(!m.transparent&&m.depthWrite&&m.alphaTest<.1)this.obstacles.push(mesh)
      })
    }
    const rope=scene.getObjectByName('Summit • climbing rope')
    if(rope instanceof T.Mesh)this.obstacles.push(rope)
    this.attach(r,lens)
  }
  get range(){return this.current.frame}
  get event(){return this.current.eventName}
  get hasFocus(){return this.arena.gfx.stats().focus}
  get kind(){return this.current.course.district}
  /** Rebind the lens to the new bones after stepping through a replay. */
  attach(r:Run,lens:Shot) {
    this.current=r;this.lens=lens
    const {gfx}=this.arena
    this.original.copy(gfx.camera)
    this.defaultFocus.copy(gfx.focus.subject)
    gfx.scene.updateMatrixWorld()
    this.align()
  }
  private align(){
    this.cached.angle=NaN
    const {original:cam,arena:{hero},focalPoint:target}=this
    this.delta.identity()
    if(this.preset==='portrait'){
      hero.head.getWorldPosition(target)
      hero.gaze.getWorldPosition(forward).sub(target)
      target.y+=.003
      this.az=Math.atan2(forward.x,forward.z)+.263
      this.el=.056
      this.radius=1.46
      this.fov=30.5
    }else{
      target.copy(this.defaultFocus)
      spherical.setFromVector3(position.copy(cam.position).sub(target))
      this.az=spherical.theta;this.el=Math.PI/2-spherical.phi
      this.radius=spherical.radius;this.fov=cam.fov
      if(this.preset==='track'){
        normal.setFromRotationMatrix(level.lookAt(cam.position,target,yAxis))
        this.delta.copy(normal).invert().multiply(cam.quaternion)
      }else if(this.preset==='side'){
        this.az=(this.current.x<=.05?1:-1)*1.48+this.current.yaw
        this.el=.042
        this.radius=3.63;this.fov=42.5
        target.y-=.162
      }else{
        this.az+=.532;this.el=.335
        this.radius=6.56;this.fov=58
      }
    }
    this.trace.refit(this.obstacles,target,this.radius+.26)
    if(this.preset==='portrait')this.protectFace()
  }
  /** Keep a rope or a luminous ladder bar out of the athlete's eyes.
   * Choose the closest clear portrait when framing. Dragging afterwards
   * remains manual so the photographer can look through a narrow gap. */
  private protectFace(){
    const ray=new T.Vector3(),eye=new T.Vector3(),side=new T.Vector3()
    // The head joint on this rig sits at the top of the neck. Sample
    // the brow as well as both eyes, leaving space for the luminous rim.
    const marks=[[0,.093],[.057,.092],[-.057,.092],[0,.028],[0,.137],[0,.176]]
    const az=this.az,el=this.el
    let best=-Infinity
    for(const angle of [0,.28,-.38,.54,-.74,.94,-1.13]){
      for(const lift of [0,-.138,.18,-.235,.34,-.353]){
        const penalty=Math.abs(angle)+1.4*Math.abs(lift)
        if(best>=marks.length-penalty)continue
        position.setFromSphericalCoords(this.radius,Math.PI/2-el-lift,az+angle)
        position.add(this.focalPoint)
        side.set(Math.cos(az+angle),0,-Math.sin(az+angle))
        let score=-penalty
        for(let i=0;i<marks.length;i++){
          const [x,y]=marks[i]
          eye.copy(this.focalPoint).addScaledVector(side,x)
          eye.x+=.043*Math.sin(az-.263)
          eye.z+=.043*Math.cos(az-.263)
          eye.y+=y
          const length=ray.copy(position).sub(eye).length()
          ray.normalize()
          if(this.trace.distance(eye,ray,length+.08,.032)>=length)score++
          else if(!i){score=-Infinity;break}
        }
        if(score>best){
          best=score;this.az=az+angle;this.el=el+lift
          if(best===marks.length)return
        }
      }
    }
  }
  choose(preset:Composition){
    this.yaw=this.pitch=this.panX=this.panY=this.roll=0
    this.zoom=1
    this.preset=preset
    this.align()
  }
  reset(){
    this.aperture=1;this.exposure=0
    this.choose('track')
  }
  orbit(dx:number,dy:number){
    this.yaw+=dx
    this.pitch=clamp(this.pitch+dy,-1.31-this.el,1.39-this.el)
  }
  pan(dx:number,dy:number){
    this.panX=clamp(this.panX+dx,-.39,.39)
    this.panY=clamp(this.panY+dy,-.38,.38)
  }
  private clearance(dir:T.Vector3,span:number) {
    const distance=this.trace.distance(this.focalPoint,dir,span+.094)
    const clear=distance>=span+.09399?span:distance-.114
    return clear<.42?0:clear
  }
  /** Shorten the boom in a tight gap. If a ramp or a glass frame is right
   * against the athlete, slide sideways to the closest clear angle. */
  private frame(az:number,el:number) {
    const {cached:c,radius:d}=this
    if(az===c.angle&&el===c.tilt)return
    c.angle=az;c.tilt=el
    const normal=(a:number,y:number)=>forward.setFromSphericalCoords(1,Math.PI/2-y,a)
    const corrected=this.preset!=='track'||Math.abs(this.yaw)+Math.abs(this.pitch)>.0001
    const first=normal(az,el)
    let dist=corrected?this.clearance(first,d):d
    strafe.copy(first)
    if(dist<Math.min(d*.64,1.7)){
      const pref=this.current.x>0?1:-1
      for(const k of [.31,-.31,.69,-.69,1.18,-1.18,1.79,-1.79,2.52,-2.52,Math.PI]){
        const v=normal(az+k*pref,el)
        const fit=this.clearance(v,d)
        if(fit>dist+.05){dist=fit;strafe.copy(v)}
        if(dist>=Math.min(d*.87,2.83))break
      }
    }
    if(dist<.51){
      strafe.copy(this.original.position).sub(this.focalPoint)
      dist=strafe.length()
      strafe.normalize()
    }
    this.origin.copy(this.focalPoint).addScaledVector(strafe,dist)
    c.dist=dist
  }
  private origin=new T.Vector3()
  render(capture=false){
    const {gfx}=this.arena
    const cam=gfx.camera,aspect=cam.aspect
    this.frame(this.az+this.yaw,this.el+this.pitch)
    cam.position.copy(this.origin)
    cam.up.set(0,1,0)
    cam.lookAt(this.focalPoint)
    const rotated=Math.min(1,Math.hypot(this.yaw,this.pitch)*1.47)
    offset.copy(this.delta).slerp(zero,rotated)
    cam.quaternion.multiply(offset).multiply(rollQ.setFromAxisAngle(axis,-this.roll*rad))
    const portrait=clamp((1.1-aspect)/.63)
    const base=this.fov+(this.preset==='track'?0:portrait*(this.preset==='portrait'?15:11))
    const widen=clamp(Math.pow(this.radius/this.cached.dist,.72),1,2.5)
    cam.fov=clamp(2*Math.atan(Math.tan(base*.5*rad)*widen/this.zoom)/rad,12,105)
    if(!this.panX&&!this.panY)cam.clearViewOffset()
    else cam.setViewOffset(aspect,1,this.panX*aspect,this.panY,aspect,1)
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    gfx.focus.subject.copy(this.focalPoint)
    gfx.renderer.toneMappingExposure=this.initialExposure*Math.pow(2,this.exposure)
    gfx.aperture=this.aperture
    if(capture!==this.flash){
      this.flash=capture;gfx.still(capture)
    }
    const calm={...this.lens,flash:0,kick:0,speed:0,reduced:true}
    this.arena.paint(this.current,calm,true)
  }
  restore() {
    const gfx=this.arena.gfx
    const aspect=gfx.camera.aspect
    if(this.flash)gfx.still(false)
    this.flash=false
    gfx.renderer.toneMappingExposure=this.initialExposure
    gfx.aperture=1
    gfx.camera.copy(this.original)
    gfx.camera.aspect=aspect
    gfx.camera.updateProjectionMatrix();gfx.camera.updateMatrixWorld()
    gfx.focus.subject.copy(this.defaultFocus)
  }
}
