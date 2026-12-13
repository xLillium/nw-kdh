/** Shared by collision, camera and the retimed Ascent clip. Units are metres.
 * The origin is the join between the flat approach and the quarter pipe.
 * Horizontal distance is positive along the course, i.e. negative world Z. */
export const CLIMB = {
  radius: 3.05,
  height: 4.25,
  start: -2.192,
  end: 4.223,
  duration: 2.84,
  lipS: 2.999,
  lipY: 4.222,
  lipR: 0.041,
} as const

// Seconds in the baked stunt, forward distance, height. Track the body mass
// without the footfall bounce, letting the hands and boots stay keyed in
// absolute ramp space. Runner subtracts this same trajectory from the pelvis.
const keys = [
  [1.10, CLIMB.start, 0], [1.42, -0.458, 0], [1.59, 0.414, 0.048],
  [1.80, 1.21, 0.30], [2.05, 1.925, 0.935], [2.21, 2.235, 1.49],
  [2.41, 2.46, 2.29], [2.69, 2.722, 2.782], [2.83, 2.760, 2.742],
  [2.97, 2.744, 2.703], [3.38, 2.58, 2.91], [3.79, 2.655, 3.26],
  [4.02, 2.765, 3.446], [4.24, 2.985, 3.91], [4.48, 3.29, 4.21],
  [4.60, 3.434, CLIMB.height], [4.81, 3.694, CLIMB.height],
  [5.02, 4.02, CLIMB.height], [5.20, CLIMB.end, CLIMB.height],
]

const tangents = keys.map((row, i) => row.map((v, k) => {
  const a = keys[i - 1], b = keys[i + 1]
  const left = a && (v - a[k]) / (row[0] - a[0])
  const right = b && (b[k] - v) / (b[0] - row[0])
  if (!a) return right
  if (!b) return left
  return left * right > 0 ? (2 * left * right) / (left + right) : 0
}))

export function climbTime(phase: number): number {
  return 1.10 + 4.10 * Math.max(0, Math.min(1, phase))
}

export function climbPath(phase: number): { s: number, y: number } {
  const t = climbTime(phase)
  let i = 0
  while (i < keys.length - 2 && keys[i + 1][0] < t) i++
  const a = keys[i], b = keys[i + 1], dt = b[0] - a[0]
  const u = (t - a[0]) / dt, w = u * u * (3 - 2 * u)
  const value = (k: number) => a[k] + (b[k] - a[k]) * w
    + dt * u * (1 - u) * ((1 - u) * tangents[i][k] - u * tangents[i + 1][k])
  return { s: value(1), y: value(2) }
}

/** The supplied stunt turns around for the celebration after a right-palm
 * strike. The baked rig now faces -Z, hence the physical cap is on +X. */
export const BUZZER = {
  x: .20,
  s: 4.935,
  y: 5.275,
  dome: .139,
  domeHeight: .058,
  hit: .35,
  duration: 3.30,
} as const

const smooth = (a: number, b: number, t: number) => {
  const u = Math.max(0, Math.min(1, (t - a) / (b - a)))
  return u * u * (3 - 2 * u)
}

/** Relative to the ramp floor. The sleeve follows the dome down by 35 mm. */
export function buzzerTop(phase: number): number {
  const t = phase * BUZZER.duration - BUZZER.hit
  return BUZZER.y - .035 * smooth(0, .05, t) * (1 - smooth(.16, .26, t))
}

export function buzzerPath(phase: number): { s: number, y: number } {
  const t = phase * BUZZER.duration
  return {
    s: CLIMB.end + .175 * smooth(-.1, .4, t) * smooth(0, .24, t)
      - .598 * smooth(.43, 2.06, t),
    y: CLIMB.height,
  }
}

/** Jump Hang uses only the contact and top-out part of the same take.
 * The reference is now the top front edge of a vertical platform. */
export function mantlePhase(phase: number) {
  return (1.52 + 2.58 * Math.min(1, Math.max(0, phase))) / 4.10
}

export function mantlePath(phase: number) {
  const { s, y } = climbPath(mantlePhase(phase))
  return { s: s - CLIMB.radius, y: y - CLIMB.height }
}

export const MANTLE = {
  start: mantlePath(0).s,
  y: mantlePath(0).y,
  end: CLIMB.end - CLIMB.radius,
  duration: 1.55,
  lipS: -.051,
  lipY: -.028,
  lipR: CLIMB.lipR,
} as const
