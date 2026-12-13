import type * as T from 'three/webgpu'
import { cos, float, mix, smoothstep, varying } from 'three/tsl'
import type { Finishes } from './Finishes'
import { TAU } from './Kit'

/** One four-beat light chase runs along both galleries. The upper rows
 * answer the pit half a beat later. Evaluate once at the seat, so the
 * lamp and its halo move and brighten together, even in a reflection. */
export function concertWave(f:Finishes,z:T.Node<'float'>,y:T.Node<'float'>) {
  const {beat,show,flow,gold}=f.optics
  const head=beat.mul(TAU/4).add(z.mul(.126)).sub(y.mul(.157))
  const roll=cos(head)
  const crest=smoothstep(.22,.993,roll)
  const downbeat=smoothstep(.14,.993,cos(beat.mul(TAU)))
  const level=flow.mul(.39).add(.61)
  const chase=crest.mul(.72).add(downbeat.mul(.113)).sub(.304).mul(level)
  const drive=varying(chase.mul(show).add(1))
  const accent=varying(roll.mul(show))
  // On the last hit a wave travels back along the course from the stage.
  // Already-golden seats rise to full warmth with the same wave.
  const behind=f.root.z.sub(z).abs()
  const wash=smoothstep(-3,6,f.sealAge.mul(32).sub(behind))
  const wave=mix(float(.92),float(1.42),wash)
  const curtain=varying(mix(float(1),wave,gold.mul(show)))
  return {accent,drive:drive.mul(curtain)}
}
