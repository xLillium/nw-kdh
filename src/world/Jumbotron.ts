import * as T from 'three/webgpu'
import { color, cos, dot, float, fwidth, mix, normalView, positionViewDirection,
  sin, smoothstep, texture, uv, vec2, vec3, vec4 } from 'three/tsl'
import type { Runner } from '../hero/Runner'
import type { Run } from '../run/Run'
import type { Finishes } from './Finishes'
import { surface } from './Art'
import { clamp } from '../run/courses'

/** Screen-printed elements stay sharp while the portrait is updated on
 * a separate broadcast clock. The same image wraps around the whole bend. */
function lowerThird(){
  return surface(1024,384,g=>{
    g.save()
    g.translate(72,194)
    g.rotate(-.07)
    g.textBaseline='middle'
    g.fillStyle='#ff75bc'
    g.font='italic 800 214px Sprint'
    g.fillText('RUMI',6,16,463)
    g.fillStyle='#39155d'
    g.fillText('RUMI',4,7,463)
    g.fillStyle='#fff9fa'
    g.fillText('RUMI',0,0,463)
    g.fillStyle='#ffed84'
    g.font='italic 800 52px Sprint'
    g.fillText('HUNTR/X',27,-114,193)
    g.fillStyle='#ffe1fe'
    g.font='58px Hangul'
    g.fillText('루미',314,127,128)
    for(const [x,y,r] of [[443,-94,44],[476,-124,16],[381,-86,13]]){
      g.beginPath();g.moveTo(x,y-r)
      for(let i=1;i<=4;i++)g.quadraticCurveTo(x,y,x+Math.sin(i*Math.PI/2)*r,y-Math.cos(i*Math.PI/2)*r)
      g.fillStyle='#fff296';g.fill()
    }
    g.restore()
    g.fillStyle='#fff6fe'
    g.font='italic 800 43px Sprint'
    g.fillText('LIVE',914,59,86)
    g.beginPath();g.arc(891,42,11,0,Math.PI*2);g.fill()
  })
}

function broadcastPrint(actor:T.SkinnedMesh) {
  const mat=new T.MeshBasicNodeMaterial({fog:false})
  mat.name='Live portrait • soft key'
  const source=actor.material as T.MeshStandardNodeMaterial
  const base=texture(source.map!).rgb
  const n=normalView
  const key=smoothstep(-.44,.55,dot(n,vec3(-.57,.61,.55)))
  const fill=base.mul(mix(vec3(.71,.34,1.14),vec3(1.47,1.26,1.41),key))
  const edge=n.dot(positionViewDirection).abs().oneMinus().saturate()
  const rim=mix(color(0xff3d79),color(0x43f8ff),n.x.mul(.73).add(.5).saturate())
  const fringe=rim.mul(smoothstep(.55,.93,edge)).mul(.86)
  const ink=fill.add(fringe).add(vec3(.048,.014,.078))
  // Inverse matte. The transparent channel belongs to the figure, so
  // clearing the plate to opaque black gives us an inexpensive key.
  mat.outputNode=vec4(ink,0)
  return mat
}

type Panel={root:T.Group,sphere:T.Sphere}
const up=new T.Vector3(0,1,0)

/** A real second camera looking back from the leading edge of the course.
 * It uses the athlete's current bones, morphs and texture. One skin draw
 * supplies every visible curved screen, with no second simulation or rig. */
export function jumbotron(f:Finishes){
  const gfx=f.optics
  if(gfx.hardware.low)return
  const small=gfx.hardware.mobile
  const resolution=small?256:480
  const target=new T.RenderTarget(resolution,resolution,{type:T.UnsignedByteType,depthBuffer:true})
  target.texture.name='Moonlight • live portrait'
  const plate=new T.Scene()
  plate.name='Bowl • broadcast camera'
  plate.background=new T.Color(0)
  const lens=new T.PerspectiveCamera(31.3,1,.04,4.62)
  const affine=new T.Matrix4(),frustum=new T.Frustum()
  const panels:Panel[]=[]
  const head=new T.Vector3(),eye=new T.Vector3(),side=new T.Vector3()
  let subject:T.SkinnedMesh|undefined,copy:T.SkinnedMesh<T.BufferGeometry,T.MeshBasicNodeMaterial>|undefined
  let last=-Infinity,previous:Run|undefined

  const m=new T.MeshBasicNodeMaterial()
  m.name='Arena • live screen'
  const letters=lowerThird()
  const {now,gold}=gfx
  const u=uv(),y=u.y,x=u.x
  const slant=x.add(y.mul(-.17))
  const phase=slant.mul(16).sub(now.mul(1.22))
  const strokes=smoothstep(.13,.21,sin(phase)).mul(.107).add(.91)
  const silver=mix(color(0xc4079b),color(0xff2e7c),smoothstep(.0,.68,slant))
  const deep=mix(color(0x330a6a),silver,smoothstep(-.25,.78,slant))
  const jam=mix(deep,mix(color(0x942742),color(0xf88811),x),gold.mul(.72))
  const foil=smoothstep(.62,.87,cos(slant.mul(6.51).sub(now.mul(1.65))))
  const field=jam.mul(strokes).add(color(0xff66bf).mul(foil).mul(.17))
  // The screen uses bottom-up atlas UVs. Render target reads in TSL use
  // top-down coordinates on both backends.
  const coord=vec2(x.sub(.706).mul(2.19).add(.5),y.oneMinus().mul(.817).add(.0915))
  const photo=texture(target.texture,coord)
  const crop=smoothstep(.005,.126,coord.x).mul(smoothstep(.87,.994,coord.x).oneMinus())
  const mask=photo.a.oneMinus().mul(crop)
  const graphic=texture(letters,u)
  const halftone=smoothstep(.0019,.0054,fwidth(y)).oneMinus()
  const pixels=sin(y.mul(1_206.37)).mul(.132).mul(halftone).add(.99)
  const assembled=mix(field,photo.rgb,mask)
  m.colorNode=mix(assembled,graphic.rgb,graphic.a).mul(pixels).mul(float(1.32))

  return {
    reset(){last=-Infinity;previous=undefined},
    add(root:T.Group,x:number,y:number,s:number){
      panels.push({root,sphere:new T.Sphere(new T.Vector3(x,y,-s),9.78)})
      return m
    },
    draw(r:Run,hero:Runner) {
      // Only draw the camera when at least one display is inside the
      // main lens, or on first entry to give reflections a valid frame.
      if(last===r.clock&&previous===r)return
      if(r.clock>last&&r.clock-last<(small?1/24:1/36)-1e-5)return
      if(last!==-Infinity){
        const cam=gfx.camera
        affine.multiplyMatrices(cam.projectionMatrix,cam.matrixWorldInverse)
        frustum.setFromProjectionMatrix(affine,cam.coordinateSystem)
        if(!panels.some(o=>o.root.visible&&frustum.intersectsSphere(o.sphere)))return
      }
      last=r.clock;previous=r
      if(!subject||!copy){
        subject=hero.root.getObjectByProperty('isSkinnedMesh',true) as T.SkinnedMesh
        copy=new T.SkinnedMesh(subject.geometry,broadcastPrint(subject))
        copy.morphTargetInfluences=subject.morphTargetInfluences
        copy.bind(subject.skeleton,subject.bindMatrix)
        copy.matrixAutoUpdate=false;copy.frustumCulled=false
        plate.add(copy)
      }
      copy.matrix.copy(subject.matrixWorld)
      copy.matrixWorldNeedsUpdate=true
      hero.head.getWorldPosition(head)
      hero.gaze.getWorldPosition(eye).sub(head).normalize()
      eye.y=clamp(eye.y*.67,-.29,.43)
      eye.normalize()
      side.crossVectors(eye,up).normalize()
      // Preserve the line of sight while the athlete climbs or rolls.
      const offset=.143+.209*Math.sin(r.clock*.71)
      const d=1.19+.078*Math.sin(r.clock*1.301)
      head.y+=.037
      lens.position.copy(head).addScaledVector(eye,d).addScaledVector(side,offset)
      lens.position.y+=.029
      lens.lookAt(head)
      lens.rotateZ(.082*Math.sin(r.clock*.86))
      const renderer=gfx.renderer,saved=renderer.getRenderTarget()
      try{
        renderer.setRenderTarget(target)
        renderer.render(plate,lens)
      }finally{renderer.setRenderTarget(saved)}
    },
    dispose(){
      m.dispose();letters.dispose();target.dispose()
      copy?.material.dispose()
      plate.clear()
    },
  }
}
