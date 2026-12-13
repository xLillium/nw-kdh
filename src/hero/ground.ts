import type { SkinnedMesh, Vector3 } from 'three/webgpu'
import { hillAt } from '../run/courses'
import { TANK } from '../run/rail'
import { q, type Rig, v } from './rig'

// Each spinning drum is 0.548 m to the shell and 0.552 m at its stripe.
const spacing = 1.1
const drums = Array.from({ length: 16 }, (_, i) => hillAt((i + .5) * spacing) - .55)

/** In a crossfade, interpolating local rotations alone can lower a toe
 * through the surface even when both endpoint poses are valid. Reproject
 * each sole independently, leaving the pelvis and upper body in motion. */
export class GroundSupport {
  private readonly shoes: Float32Array[]

  constructor(skin: SkinnedMesh, rig: Rig) {
    const attr = skin.geometry.getAttribute('position')
    this.shoes = rig.sides.map(s => {
      const ankle = s.leg.end.position
      const points: number[] = []
      for (let i = 0; i < attr.count; i++) {
        const x = attr.getX(i), y = attr.getY(i)
        if (x * s.sign <= 0 || y > ankle.y) continue
        points.push(x - ankle.x, y - ankle.y, attr.getZ(i) - ankle.z)
      }
      return new Float32Array(points)
    })
  }

  correct(b: Rig, plane: Vector3, rollers: number | undefined, yaw: number,barrel?:number) {
    b.hips.read()
    for (let i = 0; i < 2; i++) {
      const leg = b.sides[i].leg
      leg.start.read()
      leg.mid.read()
      leg.end.read()
      const ankle = leg.end.position
      const base = ankle.dot(plane)
      if (base > (rollers === undefined&&barrel===undefined ? .27 : .52)) continue
      const local = q().copy(leg.end.delta).invert()
      const pts = this.shoes[i]
      if(barrel!==undefined){
        const radius=TANK.radius
        const horizontal=v(0,0,1).applyQuaternion(local)
        const up=v(0,1,0).applyQuaternion(local)
        const level=Math.sqrt(radius*radius-barrel*barrel)+ankle.y
        let low=Infinity
        for(let j=0;j<pts.length;j+=3){
          const x=pts[j],y=pts[j+1],z=pts[j+2]
          const d=barrel+ankle.z+x*horizontal.x+y*horizontal.y+z*horizontal.z
          const surface=Math.sqrt(Math.max(0,radius*radius-d*d))
          low=Math.min(low,level+x*up.x+y*up.y+z*up.z-surface)
        }
        if(low<.0025)leg.lift(.0025-low)
        continue
      }
      if (rollers !== undefined) {
        // Check the swept drum profile, including the painted stripes.
        // The envelope can sit above the platform tangent on a steep bank.
        const ahead = v(-Math.sin(yaw), 0, Math.cos(yaw))
        const height = hillAt(rollers) + ankle.y
        const center = rollers + ahead.dot(ankle)
        const vertical = v(0, 1, 0).applyQuaternion(local)
        ahead.applyQuaternion(local)
        let low = Infinity
        for (let j = 0; j < pts.length; j += 3) {
          const x = pts[j], y = pts[j + 1], z = pts[j + 2]
          const d = center + x * ahead.x + y * ahead.y + z * ahead.z
          const k = Math.floor(d / spacing)
          const offset = d - (k + .5) * spacing
          const top = k < 0 || k >= drums.length ? 0
            : drums[k] + Math.sqrt(.553 * .553 - offset * offset)
          low = Math.min(low, height + x * vertical.x + y * vertical.y + z * vertical.z - top)
        }
        if (low < .0025) leg.lift(.0025 - low)
        continue
      }
      const normal = v().copy(plane).applyQuaternion(local)
      let low = Infinity
      for (let j = 0; j < pts.length; j += 3) {
        low = Math.min(low, pts[j] * normal.x + pts[j + 1] * normal.y + pts[j + 2] * normal.z)
      }
      const lift = .0025 - (base + low)
      if (lift > 0) leg.lift(lift)
    }
  }
}
