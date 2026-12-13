import { BackSide, Box3, DoubleSide, Matrix4, Ray, Sphere, Vector3 } from 'three/webgpu'
import type { BufferAttribute, BufferGeometry, Mesh } from 'three/webgpu'

type Block={bounds:Box3,start:number,end:number}
type Atlas={blocks:Block[],version:number,first:number,last:number}
type Part={
  inverse:Matrix4,side:number,points:BufferAttribute,indices:BufferAttribute|null,
  blocks:Block[]
}
const v1=new Vector3(),v2=new Vector3(),v3=new Vector3()
const hit=new Vector3(),localEnd=new Vector3(),sphere=new Sphere()
const ray=new Ray()
const tables=new WeakMap<BufferGeometry,Atlas>()
const increment=3*36

/** The stage is batched in assembly order. A table of local bounding
 * boxes lets the lens skip entire truss sections, decks and distant rails
 * without unbatching them or changing the renderer's index order. */
function table(geometry:BufferGeometry,points:BufferAttribute){
  const first=geometry.drawRange.start
  const last=Math.min((geometry.index||points).count,first+geometry.drawRange.count)
  const cached=tables.get(geometry)
  if(cached&&cached.version===points.version&&cached.first===first&&cached.last===last)return cached.blocks
  const blocks:Block[]=[],indices=geometry.index
  for(let start=first;start<last;start+=increment){
    const bounds=new Box3(),end=Math.min(last,start+increment)
    for(let i=start;i<end;i++){
      const index=indices?indices.getX(i):i
      bounds.expandByPoint(v1.fromBufferAttribute(points,index))
    }
    blocks.push({bounds,start,end})
  }
  tables.set(geometry,{blocks,version:points.version,first,last})
  return blocks
}

/** Read-only queries against the equipment at the current instant.
 * Refit on a frame step or a pose change. Orbiting requires no refit. */
export class CameraClearance{
  private readonly parts:Part[]=[]
  refit(obstacles:readonly Mesh[],centre:Vector3,radius:number) {
    this.parts.length=0
    for(const mesh of obstacles){
      let node:typeof mesh.parent=mesh
      while(node&&node.visible)node=node.parent
      if(node||Array.isArray(mesh.material))continue
      const geometry=mesh.geometry
      if(!geometry.boundingSphere)geometry.computeBoundingSphere()
      sphere.copy(geometry.boundingSphere!).applyMatrix4(mesh.matrixWorld)
      if(sphere.distanceToPoint(centre)>radius)continue
      const points=geometry.getAttribute('position') as BufferAttribute
      const inverse=new Matrix4().copy(mesh.matrixWorld).invert()
      sphere.set(centre,radius).applyMatrix4(inverse)
      const blocks=table(geometry,points).filter(block=>block.bounds.intersectsSphere(sphere))
      if(blocks.length)this.parts.push({blocks,points,indices:geometry.index,side:mesh.material.side,inverse})
    }
  }

  /** Return the first visible surface between the pivot and the camera.
   * Endpoints instead of a normal matrix account for non-uniform scaling. */
  distance(eye:Vector3,dir:Vector3,range:number,near=.045) {
    let best=range
    for(const part of this.parts){
      const {inverse,side,indices,points}=part
      ray.origin.copy(eye).applyMatrix4(inverse)
      localEnd.copy(eye).add(dir).applyMatrix4(inverse)
      ray.direction.copy(localEnd).sub(ray.origin)
      const scale=ray.direction.length()
      if(scale<1e-8)continue
      ray.direction.multiplyScalar(1/scale)
      const minSq=(near*scale)**2
      let maxSq=(best*scale)**2
      for(const {bounds,start,end} of part.blocks){
        if(!bounds.containsPoint(ray.origin)&&
          (!ray.intersectBox(bounds,hit)||hit.distanceToSquared(ray.origin)>maxSq))continue
        for(let i=start;i<end-2;i+=3){
          v1.fromBufferAttribute(points,indices?indices.getX(i):i)
          v2.fromBufferAttribute(points,indices?indices.getX(i+1):i+1)
          v3.fromBufferAttribute(points,indices?indices.getX(i+2):i+2)
          const crossing=side===BackSide?ray.intersectTriangle(v3,v2,v1,true,hit):
            ray.intersectTriangle(v1,v2,v3,side!==DoubleSide,hit)
          if(!crossing)continue
          const d2=hit.distanceToSquared(ray.origin)
          if(d2>=minSq&&d2<maxSq)maxSq=d2
        }
      }
      best=Math.min(best,Math.sqrt(maxSq)/scale)
    }
    return best
  }
}
