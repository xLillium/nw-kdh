import {
  Float32BufferAttribute, MeshBasicNodeMaterial, MeshStandardMaterial, MeshStandardNodeMaterial,
  Vector4, type SkinnedMesh,
} from 'three/webgpu'
import {
  color, materialMetalness, materialRoughness, mix, normalView, normalWorld,
  attribute, positionViewDirection, positionWorld, texture, uniform, vec3, vec4, output,
} from 'three/tsl'

/** Work in bind space. A strip light along the outer silhouette looks
 * good in a close shot, but would draw a white contour inside the eyes,
 * mouth and nostrils. Fade it smoothly over the centre of the face.
 * Derive a one-eyed accent from the existing symmetric blink. */
function portrait(mesh:SkinnedMesh){
  const g=mesh.geometry
  const p=g.getAttribute('position')
  if(g.hasAttribute('facialSoftness'))return
  const weight=new Float32Array(p.count)
  const smooth=(x:number)=>{
    const u=Math.max(0,Math.min(x,1))
    return u*u*(3-2*u)
  }
  for(let i=0;i<p.count;i++){
    const x=Math.abs(p.getX(i)-.003),y=p.getY(i),z=p.getZ(i)
    if(y<1.334||y>1.543||z<.023)continue
    weight[i]=smooth((.081-x)/.035)*smooth((y-1.334)/.044)*smooth((1.543-y)/.038)*smooth((z-.023)/.044)
  }
  g.setAttribute('facialSoftness',new Float32BufferAttribute(weight,1))
  for(const list of [g.morphAttributes.position,g.morphAttributes.normal]){
    if(list?.length!==3||!g.morphTargetsRelative)continue
    const wink=list[2].clone()
    for(let i=0;i<p.count;i++){
      const k=smooth((p.getX(i)+.004)/.016)
      wink.setXYZ(i,k*wink.getX(i),k*wink.getY(i),k*wink.getZ(i))
    }
    list.push(wink)
  }
}

/** One shaded body draw. A soft two-colour grazing highlight outlines the
 * dark braid and boots without another light or a scaled silhouette pass. */
export function dress(mesh: SkinnedMesh, ghost: boolean) {
  const base = mesh.material as MeshStandardMaterial
  const flow = uniform(0)
  const star=uniform(new Vector4(0,0,0,0))
  portrait(mesh)
  if(mesh.morphTargetInfluences)mesh.morphTargetInfluences[3]=0
  const edge = normalView.dot(positionViewDirection).abs().oneMinus().saturate()
  const fill = texture(base.map!).rgb
  mesh.frustumCulled = false
  mesh.castShadow = !ghost
  mesh.receiveShadow = !ghost
  if (ghost) {
    const mat = new MeshBasicNodeMaterial()
    mat.name = 'Personal best • cyan glass'
    mat.transparent = true
    mat.depthWrite = false
    mat.colorNode = fill.mul(.42).add(color(0x3cdffd).mul(.67)).add(edge.pow(2.2).mul(.75))
    mat.opacityNode = edge.pow(2.3).mul(.41).add(.246)
    mesh.material = mat
    return { material: mat, flow, star }
  }
  const mat = new MeshStandardNodeMaterial()
  mat.name = 'Rumi • midnight stadium'
  mat.map = base.map
  mat.normalMap = base.normalMap
  mat.normalScale.copy(base.normalScale).multiplyScalar(.58)
  mat.metalnessMap = base.metalnessMap
  mat.roughnessMap = base.roughnessMap
  mat.metalness = base.metalness
  mat.roughness = base.roughness
  mat.envMapIntensity = .56
  // The source is one packed material. Restore a broad highlight on skin,
  // a tighter one on the boots, and cool violet in the hair's half-tones.
  const warm = fill.r.sub(fill.b).smoothstep(.072, .26).mul(fill.b.smoothstep(.058, .155))
  const braid = fill.b.sub(fill.g).smoothstep(.025, .103).mul(fill.b.sub(fill.r).smoothstep(.003, .05))
  const albedo = fill.mul(mix(vec3(1), vec3(.99, .933, 1.32), braid))
    .mul(mix(vec3(1),vec3(.994,1.08,1.04),warm))
  mat.colorNode = albedo
  mat.metalnessNode = materialMetalness.mul(.46)
  mat.roughnessNode = materialRoughness.mul(.78).add(.162).add(warm.mul(.17)).clamp(.36, .86)
  // Two strip lights on the stage wings form an ink-thin cool key and
  // a broader reflected edge. Keep some of the violet even at full Flow.
  const side = normalView.x.mul(.62).add(.5).saturate()
  const rim = mix(color(0x795bff), color(0x44fff8), side)
  const finish = mix(rim, color(0xffbe48), flow.smoothstep(.86, 1).mul(.8).mul(side))
  const upward=normalWorld.y.mul(.44).add(.78)
  const soft=attribute('facialSoftness','float')
  const key=edge.pow(3.13).mul(.862).add(edge.smoothstep(.53,.72).mul(.47))
    .mul(soft.mul(.955).oneMinus())
    .mul(upward).mul(flow.mul(.37).add(.7))
  const bounce=normalView.x.mul(-1).smoothstep(.15,.83).mul(edge.pow(1.2))
    .mul(mix(color(0xf74ada),color(0xff6784),warm))
  const strand=braid.mul(normalView.y.smoothstep(.31,.59))
    .mul(normalView.y.smoothstep(.72,.93).oneMinus())
  const ray=positionWorld.sub(star.xyz)
  const light=star.w.div(ray.dot(ray).mul(122).add(1))
  mat.emissiveNode = albedo.mul(braid.mul(.18).add(.17))
    .add(vec3(1,.37,.11).mul(light))
    .add(finish.mul(key)).add(bounce.mul(.229))
    .add(strand.mul(vec3(.087,.054,.21)))
  // The scene feed is opaque. Use its spare alpha for coverage so bloom
  // from a floodlight behind the runner cannot wash out her expression.
  mat.outputNode=vec4(output.rgb,0)
  mesh.material = mat
  return { material: mat, flow, star }
}
