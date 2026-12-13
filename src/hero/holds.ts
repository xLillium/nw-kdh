/** Contact dimensions are measured from the supplied 1.65 m athlete. */
export const SPIDER_WIDTH = 1.075
export const ROPE_STRIDE = .714
export const ROPE_SUPPORT = .563
export const LEDGE_STRIDE = .44
export const SPIDER_STRIDE = .82

/** Hold the support fixed in space for ~two thirds of a cycle, then reach.
 * Distance, rather than a timer, keeps the hands planted if the player stops.
 * The hands transfer half a cycle apart, giving a real double-support phase. */
export function transfer(phase: number, support = .66): number {
  const x = phase - Math.floor(phase)
  const u = Math.max(0, (x - support) / (1 - support))
  return u * u * (3 - 2 * u)
}

function planted(phase: number, stride: number) {
  const q = phase - Math.floor(phase)
  return stride * (transfer(q, stride === ROPE_STRIDE ? ROPE_SUPPORT : .66) - q)
}

export function ropeGrips(rise: number) {
  const q = rise / ROPE_STRIDE
  return {
    left: 1.735 + planted(q, ROPE_STRIDE),
    right: 1.735 + planted(q + .5, ROPE_STRIDE),
  }
}

export function ledgeGrips(distance: number, facing=1) {
  const q = distance / LEDGE_STRIDE
  const front=.34+planted(q,LEDGE_STRIDE)
  const rear=-.05+planted(q+.5,LEDGE_STRIDE)
  return facing<0?{left:rear,right:front}:{left:front,right:rear}
}
