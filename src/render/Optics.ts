import * as T from 'three/webgpu'
import { pass, renderOutput, uniform, vec2, vec3, vec4, uv, float, smoothstep, length, mix } from 'three/tsl'
import { bloom } from 'three/addons/tsl/display/BloomNode.js'
import { clamp } from '../run/courses'
import { Focus } from './Focus'

export type Quality='auto'|'high'|'balanced'|'fast'
export type Hardware={ mobile:boolean, low:boolean, webgpu:boolean, maxScale:number }
export type Shot={ speed:number, flow:number, kick:number, flash:number, gold:number, reduced:boolean }
export const touchDevice=()=>matchMedia('(pointer:coarse)').matches||navigator.maxTouchPoints>0
const weakDevice=()=>navigator.hardwareConcurrency<=4 || (navigator as Navigator&{deviceMemory?:number}).deviceMemory!<=3
export const compactTextures=(q:Quality)=>q!=='high'&&(q==='fast'||touchDevice()||q==='auto'&&weakDevice())
/** Fine, distant geometry need not appear in the small rippled reflection. */
export const DETAIL_LAYER=1

/** The UI stays at native resolution. Only the linear HDR scene feed adapts. */
export class Optics {
  readonly scene=new T.Scene()
  readonly camera=new T.PerspectiveCamera(74,1,.05,480)
  readonly renderer:T.WebGPURenderer
  readonly pipe:T.RenderPipeline
  readonly frame
  readonly bloom
  readonly focus:Focus
  readonly hardware:Hardware
  readonly now=uniform(0)
  readonly beat=uniform(0)
  readonly show=uniform(1)
  readonly flow=uniform(0)
  readonly gold=uniform(0)
  readonly punch=uniform(0)
  readonly flash=uniform(0)
  private hudShade=uniform(0)
  aperture=1
  private bloomAmount=uniform(.36)
  private readonly original
  private readonly balanced
  private readonly fast
  quality:Quality='auto'
  private screenW=0
  private screenH=0
  scale=1
  private scaleCap=1
  private sceneScale=1
  private presented=false
  private surface?:CanvasRenderingContext2D
  private sum=0
  private windows=0
  private n=0
  private warm=0
  private budget=0
  private forceQuality=false
  private plain=false
  private lensed=true
  fps=0
  lost=false
  onLoss?:()=>void
  private constructor(renderer:T.WebGPURenderer,quality:Quality) {
    this.renderer=renderer
    // A device can disappear while the GLB and first venue are decoding.
    // Remember it even if the game has not attached its listener yet.
    renderer.onDeviceLost=()=>{
      if(this.lost)return
      this.lost=true
      this.onLoss?.()
    }
    this.quality=quality
    const mobile=touchDevice(), webgpu='isWebGPUBackend' in renderer.backend
    const low=quality==='fast'||(quality==='auto'&&weakDevice())
    this.hardware={mobile,webgpu,low,maxScale:mobile?1.55:1.75}
    this.scene.name='Ninja Rush'
    this.camera.layers.enable(DETAIL_LAYER)
    this.scene.background=new T.Color(0x151433)
    renderer.toneMapping=T.ACESFilmicToneMapping
    renderer.toneMappingExposure=1.02
    renderer.outputColorSpace=T.SRGBColorSpace
    renderer.shadowMap.enabled=!low
    renderer.shadowMap.type=T.PCFShadowMap
    renderer.info.autoReset=false
    const multisample=(quality==='high'||(!mobile&&!low&&quality==='auto'))?4:0
    this.frame=pass(this.scene,this.camera,{type:T.HalfFloatType,samples:multisample})
    const hdr=this.frame.getTextureNode()
    this.focus=new Focus(this.frame,this.camera)
    const st=uv(), radial=st.sub(vec2(.5,.485)), d=length(radial)
    const edge=smoothstep(.15,.83,d)
    const offset=radial.mul(edge).mul(this.punch.mul(.0095))
    const rgb=vec3(hdr.sample(st.add(offset)).r,hdr.g,hdr.sample(st.sub(offset)).b)
    this.bloom=bloom(hdr,this.bloomAmount,.286,1.06)
    this.bloom.setResolutionScale(mobile?.56:.78)
    const vignette=float(1).sub(edge.mul(.31))
    const flashColor=mix(vec3(.47,.32,.71),vec3(1,.54,.08),this.gold)
    const mask=hdr.a.saturate()
    const spill=mask.mul(.875).add(.125)
    const print=(base:T.Node<'vec3'>)=>vec4(base.add(this.bloom.rgb.mul(spill)).mul(vignette)
      .add(flashColor.mul(this.flash).mul(edge.add(.14)).mul(spill)),1)
    // Shade the edges behind the scoreboard in the existing output pass.
    // A translucent, full-screen DOM gradient over an animated GL canvas
    // can otherwise cost a second full-size composite on mobile WebKit.
    const top=st.y.div(.19).oneMinus().saturate().mul(145/255).mul(this.hudShade)
    const bottom=st.y.sub(.8).div(.2).saturate().mul(107/255).mul(this.hudShade)
    const present=(node:T.Node<'vec4'>)=>{
      const plate=renderOutput(node,T.ACESFilmicToneMapping,T.SRGBColorSpace)
      const sky=mix(plate.rgb,vec3(5/255,4/255,26/255),top)
      return vec4(mix(sky,vec3(4/255,2/255,29/255),bottom),1)
    }
    this.fast=present(vec4(hdr.rgb,1))
    this.balanced=present(print(rgb))
    this.original=present(print(this.focus.blend(rgb,this.frame.getViewZNode())))
    this.pipe=new T.RenderPipeline(renderer,this.original)
    this.pipe.outputColorTransform=false
    this.setQuality(quality)
  }
  static async create(canvas:HTMLCanvasElement,quality:Quality,fallback=false){
    const params=new URLSearchParams(location.search)
    const forceWebGL=fallback||params.get('backend')==='webgl'||params.has('webgl')
    const trackTimestamp=import.meta.env.MODE==='profile'&&params.has('timestamps')
    const renderer=new T.WebGPURenderer({canvas,antialias:false,forceWebGL,alpha:false,trackTimestamp,
      powerPreference:'high-performance',outputBufferType:T.HalfFloatType})
    await renderer.init()
    return new Optics(renderer,quality)
  }
  setQuality(quality:Quality) {
    this.quality=quality;this.warm=0;this.sum=this.n=this.budget=0
    this.forceQuality=quality!=='auto'
    const plain=quality==='fast'||(quality==='auto'&&this.hardware.low)
    const lensed=!plain&&quality!=='balanced'
    if(this.plain!==plain||this.lensed!==lensed){
      this.lensed=lensed;this.plain=plain
      this.pipe.outputNode=plain?this.fast:lensed?this.original:this.balanced
      this.pipe.needsUpdate=true
    }
    this.resize(true)
  }
  resize(force=false){
    const canvas=this.renderer.domElement as HTMLCanvasElement
    const w=canvas.clientWidth||innerWidth,h=canvas.clientHeight||innerHeight
    if(!force&&this.screenW===w&&this.screenH===h)return
    this.screenW=w;this.screenH=h
    this.camera.aspect=w/h;this.camera.updateProjectionMatrix()
    const q=this.quality
    const pixelBudget=q==='fast'?850000:q==='high'?3900000:q==='balanced'?1570000:this.hardware.mobile?1180000:2260000
    const fraction=force?1:this.scale/this.scaleCap
    this.scaleCap=Math.min(devicePixelRatio||1,q==='high'?2:q==='fast'?1.1:this.hardware.maxScale,Math.sqrt(pixelBudget/(w*h)))
    this.setOutput(this.scaleCap)
    this.applyScale(this.scaleCap*fraction)
  }
  private setOutput(ratio:number){
    const canvas=this.renderer.domElement as HTMLCanvasElement
    const w=this.screenW,h=this.screenH
    if(canvas.width===Math.floor(w*ratio)&&canvas.height===Math.floor(h*ratio)&&
      this.renderer.getPixelRatio()===ratio)return
    this.renderer.setDrawingBufferSize(w,h,ratio)
    // On older WebKit GL hosts with no OffscreenCanvas, resizing a presented
    // canvas can orphan its visible layer even though the GL context and
    // framebuffer remain valid. Only an actual resize needs a new surface.
    if(!this.presented||this.hardware.webgpu||typeof OffscreenCanvas!=='undefined')return
    if(!this.surface){
      const output=document.createElement('canvas')
      output.className='venue-display'
      output.setAttribute('aria-hidden','true')
      const copy=output.getContext('2d',{alpha:false})
      if(!copy)return
      canvas.after(output)
      this.surface=copy
    }
    this.surface.canvas.width=canvas.width
    this.surface.canvas.height=canvas.height
  }
  private applyScale(scale:number){
    this.scale=scale
    this.resolution(scale/this.scaleCap)
  }
  /** Adapt the expensive passes together. A change to the frame budget
   * must not clear, resize or discard a displayed canvas. */
  private resolution(fraction:number){
    this.sceneScale=fraction
    this.frame.setResolutionScale(fraction)
    this.focus.setScale(fraction)
    this.bloom.setResolutionScale((this.hardware.mobile||this.quality==='balanced'?.56:.78)*fraction)
  }
  /** Draw the saved still at presentation resolution, without changing
   * the live adaptive resolution or taking a screenshot of the UI. */
  still(snapshot:boolean){
    const w=this.screenW,h=this.screenH
    const limit=this.hardware.low?1350000:this.hardware.mobile?2250000:3890000
    const ratio=Math.min(3.2,1920/Math.max(w,h),Math.sqrt(limit/(w*h)))
    this.setOutput(snapshot?Math.max(this.scale,ratio):this.scaleCap)
    this.resolution(snapshot?1:this.scale/this.scaleCap)
  }
  track(dt:number) {
    if(dt>.2 || dt<.001)return
    this.sum+=dt;this.n++
    if(this.sum<.7)return
    this.fps=this.n/this.sum
    this.warm+=this.sum;this.sum=this.n=0
    if(this.forceQuality||this.warm<2.8)return
    if(this.fps<49)this.budget=Math.min(0,this.budget)-1
    else if(this.fps>58)this.budget=Math.max(0,this.budget)+1
    else this.budget=0
    this.windows++
    if(this.windows<3)return
    if(this.budget<=-2||this.budget>=7){
      const f=this.budget<0?(this.fps<33?.78:.91):1.065
      const scale=clamp(this.scale*f,this.scaleCap*.65,this.scaleCap)
      if(Math.abs(this.scale-scale)>.022)this.applyScale(scale)
      this.windows=this.budget=0
    }
  }
  draw(t:number,shot:Shot,hud=false) {
    this.hudShade.value=hud?1:0
    const {speed,flow,kick,flash,gold,reduced}=shot
    this.now.value=t;this.flow.value=flow;this.gold.value=gold
    this.punch.value=reduced?0:clamp(kick+clamp((speed-8)/7)*.32)
    this.flash.value=reduced?0:Math.min(.48,flash)
    this.bloomAmount.value=.338+flow*.073+gold*.065
    const canvas=this.renderer.domElement as HTMLCanvasElement
    if(this.lensed)this.focus.update(canvas.width*this.sceneScale,canvas.height*this.sceneScale,this.aperture)
    this.pipe.render()
    this.surface?.drawImage(canvas,0,0)
    this.presented=true
  }
  stats() {
    const info=this.renderer.info
    return {backend:this.hardware.webgpu?'WebGPU':'WebGL2',fps:Math.round(this.fps),dpr:+this.scale.toFixed(2),
      calls:info.render.drawCalls,triangles:info.render.triangles,geometries:info.memory.geometries,
      textures:info.memory.textures,screen:[this.screenW,this.screenH],width:this.renderer.domElement.width,
      height:this.renderer.domElement.height,sceneWidth:this.frame.renderTarget.width,sceneHeight:this.frame.renderTarget.height,
      presentation:this.surface?'copy':'direct',bloom:!this.plain,focus:this.lensed,quality:this.quality}
  }
  dispose(){
    this.onLoss=undefined
    this.surface?.canvas.remove()
    this.pipe.dispose();this.bloom.dispose();this.focus.dispose();this.frame.dispose();this.renderer.dispose()
  }
}
