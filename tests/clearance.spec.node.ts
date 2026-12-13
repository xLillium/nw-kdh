import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  BackSide, BoxGeometry, CylinderGeometry, DoubleSide, FrontSide, Group,
  Mesh, MeshBasicMaterial, Raycaster, TorusGeometry, Vector3,
} from 'three/webgpu'
import { CameraClearance } from '../src/render/CameraClearance'

test('photo orbits agree with triangle raycasts through moving, scaled assemblies',()=>{
  const rig=new Group(),trace=new CameraClearance(),list:Mesh[]=[]
  const surfaces=[new BoxGeometry(1,1,1),new CylinderGeometry(.3,.2,2,24,16),new TorusGeometry(.9,.26,16,24).toNonIndexed()]
  for(let i=0;i<9;i++){
    const mesh=new Mesh(surfaces[i%3],new MeshBasicMaterial({side:[FrontSide,DoubleSide,BackSide][Math.floor(i/3)]}))
    const a=2*Math.PI*i/9
    mesh.position.set(Math.sin(a)*1.6,.01,Math.cos(a)*1.6)
    mesh.scale.set(.73+(i%3)*.21,1.22,.78)
    mesh.rotation.set(.62*a,.24,.131*a)
    list.push(mesh)
    rig.add(mesh)
  }
  const centre=new Vector3(3.1,-.74,-32.95),dir=new Vector3()
  rig.position.copy(centre);rig.scale.set(1.09,.92,.78)
  const ray=new Raycaster(),range=4.8
  ray.near=.045;ray.far=range
  let hits=0
  for(let i=0;i<3;i++){
    rig.rotation.set(.07*i,.287*i,-.118*i)
    rig.updateMatrixWorld()
    trace.refit(list,centre,range+.093)
    for(let n=0;n<672;n++){
      dir.setFromSphericalCoords(1,Math.PI*.5+Math.sin(n*.58)*.697,n*.013)
      ray.set(centre,dir)
      const reference=ray.intersectObjects(list,false)[0]?.distance??range
      if(reference<range)hits++
      const actual=trace.distance(centre,dir,range)
      assert.ok(Math.abs(reference-actual)<1e-6,`${i}/${n} expected ${reference}, actual ${actual}`)
    }
  }
  assert.ok(hits>650)
  rig.visible=false
  trace.refit(list,centre,range)
  assert.equal(trace.distance(centre,dir,range),range)
})

test('camera refits displaced geometry without mutating draw ranges or indices',()=>{
  const trace=new CameraClearance(),centre=new Vector3(),forward=new Vector3(0,0,-1)
  const geo=new BoxGeometry(3,.8,.25,6,6,6)
  const mesh=new Mesh(geo,new MeshBasicMaterial())
  mesh.position.z=-1.24
  mesh.updateMatrixWorld()
  const ref=geo.index!.array.slice()
  trace.refit([mesh],centre,3)
  assert.ok(Math.abs(trace.distance(centre,forward,3)-1.115)<1e-5)
  geo.translate(0,0,-.394)
  trace.refit([mesh],centre,3)
  assert.ok(Math.abs(trace.distance(centre,forward,3)-1.509)<1e-5)
  assert.equal(geo.drawRange.start,0)
  assert.equal(geo.drawRange.count,Infinity)
  assert.deepEqual(geo.index!.array,ref)
})
