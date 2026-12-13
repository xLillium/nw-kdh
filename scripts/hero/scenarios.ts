import type { RunnerAction, RunnerPose } from '../../src/hero/types'
import { BUZZER, buzzerPath, climbPath, mantlePath } from '../../src/hero/climb'
import { ledgeGrips, LEDGE_STRIDE, ropeGrips, ROPE_STRIDE, SPIDER_STRIDE } from '../../src/hero/holds'

export function sample(action: RunnerAction, u: number, mirror = 1) {
  const phi = u * 2 * Math.PI
  const p: RunnerPose = {
    action, time: u, phase: u, speed: 0, vy: 0, steer: 0,
    flow: .39, grounded: false, slope: 0, side: mirror,
  }
  let x = 0, y = 0, s = 0, yaw = 0
  let barX = 0, barY = 0, barS = 0
  if (action === 'idle') {
    p.time = u * 3.2
    p.grounded = true
  }
  if (action === 'finish') {
    const path = buzzerPath(1)
    s = path.s
    y = path.y
    p.time = u * 12.2
    p.phase = 1
    p.flow = 1
  }
  if (action === 'run' || action === 'balance') {
    p.speed = action === 'run' ? 11.2 : 5.3
    s = u * 2 * Math.max(1.45, 1.3 + .066 * p.speed)
    p.time = s / p.speed
    p.phase = (u * 2) % 1
    p.grounded = true
  }
  if (action === 'jump' || action === 'kick' || action === 'dash' || action === 'fall') {
    p.time = u * .36
    p.vy = action === 'fall' ? -10 * u : 9 * (1 - u)
    p.speed = 10
    s = u * 3.6
    y = 1.34 * (action === 'fall' ? 1 - u * u : (2 - u) * u)
  }
  if (action === 'land') {
    p.time = u * .165
    p.speed = 9.4
    s = p.speed * p.time
    p.grounded = true
  }
  if (action === 'slide') {
    p.time = u * .71
    s = u * 8
    p.speed = 11.26
    p.grounded = true
  }
  if (action === 'vault') {
    s = -2.18 + u * 4.36
    y = .965 * Math.sin(u * Math.PI)
    p.speed = 11.2
    p.time = u * 4.36 / p.speed
  }
  if (action === 'wall') {
    p.time = u * 3.2 / 9
    p.speed = 9
    s = 3.2 * u
  }
  if (action === 'climb' || action === 'buzzer' || action === 'mantle') {
    const path = action === 'mantle' ? mantlePath(u) : action === 'climb' ? climbPath(u) : buzzerPath(u)
    s = path.s
    y = path.y
    p.time = u * (action === 'mantle' ? 1.55 : action === 'climb' ? 2.84 : BUZZER.duration)
  }
  if (action === 'hang' || action === 'salmon' || action === 'grapple') {
    p.time = u * (action === 'hang' ? 1.82 : action === 'grapple' ? 2.36 : .44)
    const salmon = action === 'salmon', grapple = action === 'grapple'
    const w = salmon ? .205 : grapple ? .265 : .195
    const a = salmon ? 0 : -(grapple ? .58 : .72) * Math.cos(phi + .11)
    const pull = salmon ? Math.sin(u * Math.PI) : 0
    p.swing = a
    barY = 1.76
    barS = -.069 * pull
    y = barY - 1.76 * Math.cos(a) + .21 * pull
    s = 1.76 * Math.sin(a) - .07 - .076 * pull
    p.grips = { left: {x: -w, y: barY, z: -barS}, right: {x: w, y: barY, z: -barS} }
  }
  if (action === 'rope') {
    y = ROPE_STRIDE * u
    s = -.205
    const h = ropeGrips(y)
    p.time = y / 1.14
    p.grips = { left: {x: 0, y: y+h.left, z: 0}, right: {x: 0, y: y+h.right, z: 0} }
  }
  if (action === 'ledge') {
    yaw = -Math.PI * .5
    s = LEDGE_STRIDE * u
    const h = ledgeGrips(s)
    p.time = s / 1.26
    p.grips = {
      left: {x: .205, y: 1.72, z: -s-h.left},
      right: {x: .205, y: 1.72, z: -s-h.right},
    }
  }
  if (action === 'spider') {
    s = SPIDER_STRIDE * u
    p.time = s / 2.28
  }
  return { p, x, y, s, yaw, barX, barY, barS }
}
