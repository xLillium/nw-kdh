import { boot, depth, fingers, foot, roll, swingArm } from './anatomy'
import { bell, clamp, mix, poseQ, q, type Rig, rx, ry, rz, type Side, step, v } from './rig'
import type { RunnerPose } from './types'
import { BALL } from '../run/bridge'

const TAU = Math.PI * 2

// The contacts follow distance while the free foot follows these knots.
// Time, pitch relative to the deck, ankle travel and free sole clearance.
const sweep = [
  [0, 46, -.363, 0],
  [.093, 82, -.545, .212],
  [.225, 105, -.461, .492],
  [.364, 101, -.253, .474],
  [.545, 82, -.019, .336],
  [.665, 54, .194, .209],
  [.814, 21, .386, .126],
  [.921, 8, .355, .043],
  [1, 4, .236, 0],
]

function hermite(t: number, col: number) {
  let i = 0
  while (i < sweep.length - 2 && sweep[i + 1][0] < t) i++
  const prev = sweep[Math.max(i - 1, 0)]
  const a = sweep[i], b = sweep[i + 1]
  const next = sweep[Math.min(i + 2, sweep.length - 1)]
  const dt = b[0] - a[0], u = (t - a[0]) / dt
  const p = (b[col] - prev[col]) / (b[0] - prev[0])
  const n = (next[col] - a[col]) / (next[0] - a[0])
  return mix(a[col], b[col], u * u * (3 - 2 * u)) + dt * u * (1 - u) * ((1 - u) * p - u * n)
}

function stridePitch(d: number) {
  return 4 - 3.2 * step(-.293, -.126, d)
    + 1.3 * step(-.126, .07, d)
    + 43.9 * Math.pow(clamp((d - .019) / .42), 1.45)
}

export function runningStride(speed: number) {
  return 2 * Math.max(1.45, 1.3 + speed * .066)
}

export function runningLeg(s: Side, gait: number, stride: number, floor: ReturnType<typeof q>,
  energy: number, width: number, compress: number, pelvisFrame = floor) {
  const offset = gait + (s.sign > 0 ? 0 : .5)
  const dist = (offset - Math.floor(offset + .293 / stride)) * stride
  const x = s.sign * width
  if (dist < .439) {
    boot(s, x, -.078 - dist, stridePitch(dist), 0, floor)
    return
  }
  const u = clamp((dist - .439) / (stride - .732))
  const pitch = mix(hermite(u, 1), 7, (1 - energy) * bell(0, .28, .71, 1, u) * .63)
  // Carry the unloaded ankle down with the pelvis as the plant absorbs
  // impact. Otherwise a tucked heel passes almost through the hip socket.
  const extra = Math.max(0, hermite(u, 3)) * (.44 + .56 * energy) * (1 - .338 * compress)
  const relative = hermite(u, 2)
  const z = relative * (1 - .146 * (1 - energy) * bell(0, .16, .87, 1, u))
  const lateral = s.sign * (.062 + .024 * compress) * Math.sin(Math.PI * u)
  const support = q().slerpQuaternions(floor, pelvisFrame, bell(0, .102, .83, 1, u))
  const ankle = v(x + lateral, depth(s, pitch) + extra, z).applyQuaternion(support)
  // Measure the knee's bend in the running plane. A world-space aim pole
  // becomes parallel to the trailing leg on the downslope of Rolling Hill.
  const pole = v(.08 * s.sign, .08, 1).applyQuaternion(support)
  foot(s, ankle, support.multiply(rx(pitch)).multiply(ry(-6 * s.sign)), pole)
}

export function sprint(b: Rig, p: RunnerPose, gait: number, clock: number, surface = q(), pelvisFrame = surface) {
  const speed = Math.abs(p.speed), energy = step(1.3, 10.9, speed)
  const a = TAU * gait
  const landing = p.action === 'land' ? bell(-.06, .30, .32, 1, p.phase) : 0
  const balance = p.action === 'balance'
  const lean = 6.7 * p.steer
  const recovery = (balance ? 5 : 20) * landing
  const lateral = balance ? Math.sin(clock * 5.3) * .034 : 0
  const x = .014 * Math.cos(a - .45) + lateral - .0024 * lean
  const y = .901 - .034 * Math.cos(a * 2 - .22) - .123 * landing
  const yaw = -14 * Math.sin(a - .24) * (.44 + .56 * energy)
  const tilt = -4.7 * Math.sin(a + .17) + lean
  const pitch = 11 + 12.5 * energy - 2.1 * Math.cos(2 * a - .38) + recovery
  const hip = poseQ(8.5 + .52 * recovery - 1.6 * Math.cos(2 * a), 8 * Math.sin(a + .28),
    4.4 * Math.sin(a - .12) + .34 * lean)
  const chest = poseQ(pitch, yaw, tilt)
  const head = poseQ((balance ? 12 : 4.5) + 1.35 * Math.sin(2 * a - .76) + 8 * landing,
    2 * Math.sin(a - .45) - 7 * p.steer, tilt * .21)
  b.torso(v(x, y, -.022 * landing).applyQuaternion(pelvisFrame), hip, chest, head, 3 + Math.cos(2 * a))
  const stride = p.bridge!==undefined ? 2*BALL.pitch : p.rollers === undefined ? runningStride(speed) : 4.4
  for (const s of b.sides) {
    const sign = s.sign, swing = sign * Math.sin(a - .65)
    const handWave = sign * Math.sin(a - .29)
    runningLeg(s, gait, stride, surface, energy, balance ? .027 : .056, landing, pelvisFrame)
    if (balance) {
      const sphere=p.bridge!==undefined
      const sway = Math.sin(7 * clock - 1.3 * sign) * 9 + (lean + lateral * 121) * sign
      swingArm(s, yaw, -3 + (sphere?46:22) * swing, (sphere?29:15) + 11 * handWave, (sphere?52:77) + sway, .06, -8, 3, -9)
    } else {
      swingArm(s, yaw, -11.5 + (23 + 26 * energy) * swing - recovery * .63,
        78 + 14 * handWave - recovery, 18 - 7 * swing + landing * 16,
        .54 + energy * .25, 6 + 5 * swing, 12 + 3 * swing)
    }
  }
}

export function ready(b: Rig, clock: number, p: RunnerPose, surface = q()) {
  const breathe = Math.sin(clock * 2.81), shift = Math.sin(clock * 1.32)
  const focus = bell(0, .55, 1.25, 2, (clock + 4.1) % 7.3)
  const settle = Math.sin(clock * 1.08 + 1.55)
  const yaw = -13 + 3.2 * shift
  b.torso(v(-.032 + shift * .019, .857 + .007 * breathe - .015 * settle, -.035 + settle * .026)
    .applyQuaternion(surface),
    poseQ(8.8 + .73 * breathe, 12 + shift, -2 + shift),
    poseQ(18.9 + 1.2 * breathe + 2.1 * settle, yaw, 2.2 * shift),
    poseQ(2.4 + 1.1 * breathe - focus * 3, 3.4 * shift - 13 * focus - 11 * p.steer, -3 + shift),
    4 + 1.1 * breathe)
  for (const s of b.sides) {
    const sign = s.sign
    const left = sign > 0
    boot(s, .136 * sign, left ? -.326 : .142, left ? 14 + 4 * settle : 1,
      0, q().copy(surface).multiply(ry(sign * 7)))
    swingArm(s, yaw, (left ? 7 : -42) + breathe * 1.4 + sign * settle * 3,
      (left ? 78 : 39) + shift * 3, (left ? 17 : 24) + 1.1 * sign * breathe,
      .43 + .06 * shift + .09 * focus, left ? 7 : 12, left ? 9 : 22)
  }
}

/** A one-foot catch on a narrow post. The planted boot stays in its
 * footprint as the pelvis drops. Use the other leg as a counterweight,
 * then drive its knee forward to set up the next leap. */
export function poise(b:Rig,p:RunnerPose,clock:number) {
  const u=p.phase,plant=p.side||1
  const compress=bell(0,.27,.3,1,u)
  const gather=step(.16,1,u)
  const breath=Math.sin(clock*4.82)*gather
  const sway=Math.sin(clock*6.09+.63)*gather
  const turn=plant*(8.4-16.7*gather+1.9*sway)
  const pitch=14.2+16.8*compress+3.1*gather+1.36*breath
  const tilt=plant*(-6.1+8.3*compress-2.7*sway)
  b.torso(v(plant*(.011+.028*compress+.014*sway),
    .892-.139*compress-.039*gather+.009*breath,-.026-.043*compress-.019*gather),
    poseQ(8.7+6.6*compress,-turn*.71,-tilt*.53),
    poseQ(pitch,turn,tilt),poseQ(11.9+5.4*compress-7.6*gather,5*plant-2.7*sway,tilt*.25),
    2.8+3.1*compress,1.3+1.9*compress)
  for(const s of b.sides){
    const footDown=s.sign===plant,sign=s.sign
    if(footDown)boot(s,sign*.028,-.067,3.8,0,q(),v(sign*.115,.047,1))
    else {
      const xyz=v(sign*(.176+.072*compress+.017*sway),
        .334+.069*compress+.083*gather+.014*breath,
        -.359+.44*gather-.042*compress)
      foot(s,xyz,rx(63+20*compress-11*gather).multiply(ry(-sign*11)),v(.124*sign,.051,1))
    }
    const swing=footDown?1:-1
    swingArm(s,turn,swing*(55*gather-24-11*compress)-11+4*breath,
      21+11*compress+(footDown?32:15)*gather,66+sign*7.2*sway+10*compress-(footDown?32:13)*gather,
      .105+.128*gather,-5+7*gather,7+swing*5,1.5-2*compress)
  }
}

export const airTime = (p: RunnerPose) => p.action === 'fall' ? .54 + p.phase * .46
  : p.action === 'kick' ? p.phase * .65 : p.phase * .54

export function flight(b: Rig, p: RunnerPose, lead: number, clock: number) {
  const kick = p.action === 'kick', dash = p.action === 'dash'
  const u = airTime(p)
  const push = dash ? bell(-.1, .34, .51, .975, p.phase) : 0
  const launch = kick ? 1 - step(.17, 1.04, p.phase) : 0
  const spring = bell(-.07, .27, .33, .71, u)
  const fold = bell(.09, .43, .47, .77, u)
  const extend = bell(.31, .62, .68, 1, u)
  const down = step(.45, .90, u)
  const wall = -Math.sign(p.side || 1)
  const tilt = (-3 - 6 * fold + 6 * extend) * lead + 20 * launch * wall + p.steer * 7
  const yaw = -lead * (7 + 14 * spring - 8 * extend + 9 * push) - wall * 26 * launch
  const pitch = 14 + 5 * spring + 13 * fold - 7 * extend + 23 * push
  b.torso(v(-.035 * wall * launch, .933 - .061 * fold - push * .079, -.017 * extend),
    poseQ(6 + 9 * fold + 13 * push, lead * (12 + 5 * spring - 7 * extend) - wall * 16 * launch, tilt * .52),
    poseQ(pitch, yaw, tilt), poseQ(-8 + 24 * down + 6 * push, -wall * launch * 28, .35 * tilt),
    5 + 7 * fold, 1 + 6 * push)
  for (const s of b.sides) {
    const sign = s.sign
    const front = sign === lead
    const touch = sign === wall ? launch : 0
    const x = sign * (.10 + fold * .036 + down * .055 + .256 * touch)
    const y = (front ? .313 + .238 * spring + .081 * fold - .13 * down
      : .318 + .204 * fold + .11 * extend - .095 * down)
      + .162 * touch + .116 * push
    const z = front ? .217 + .086 * spring + .173 * extend + .041 * push
      : -.427 + .157 * fold - .075 * extend + .13 * down - .084 * push
    const pitchFoot = (front ? 18 + 22 * spring - 18 * extend : 66 + 34 * fold - 31 * down) + 8 * push
    const goal = v(x, y, z - .054 * touch)
    foot(s, goal, rz(71 * s.sign * touch).multiply(rx(pitchFoot)).multiply(ry(-s.sign * 6)),
      v(sign * (.25 + touch), .47, 1))
    const jitter = Math.sin(clock * 8.3 + sign) * 2.2 * down
    const shoulder = (front ? -43 - 21 * spring + 35 * extend : 28 + 39 * spring + 22 * fold - 25 * down)
      + 18 * push + jitter
    swingArm(s, yaw, shoulder, (front ? 32 : 69) - 17 * fold - 23 * push,
      24 + 24 * extend + 11 * fold + jitter + 16 * launch, .42 - .23 * fold - .17 * down,
      front ? 8 : 13, front ? 21 : 12)
  }
}

/** A lost grip has a distinct silhouette. Open both hands, twist away
 * from the slipped support, then pull the knees in before water entry. */
export function miss(b: Rig, p: RunnerPose, lead: number) {
  const u = clamp(p.time * 2.2)
  const flail = bell(-.1, .32, .44, .98, u)
  const brace = step(.5, 1, u)
  const twist = lead * (7 + 22 * flail)
  b.torso(v(.04 * lead * flail, .849 - .121 * brace, 0),
    poseQ(-4, -twist * .51, lead * 9), poseQ(-18 + 31 * brace, twist, lead * 12),
    poseQ(14 + 23 * brace, -twist * .45, lead * 4), 8 * flail)
  for (const s of b.sides) {
    const front = s.sign === lead
    const y = .28 + .11 * flail + (front ? .081 : 0)
    foot(s, v(s.sign * (.12 + .085 * flail), y, (front ? .325 : -.19) + .11 * brace),
      rx((front ? 3 : 55) + 16 * brace).multiply(ry(s.sign * 5)), v(.36 * s.sign, .36, 1))
    swingArm(s, twist, (front ? 80 : -23) + flail * (front ? 69 : 94),
      24 + 38 * brace, 38 + 32 * flail, .076, 15, 9)
  }
}

/** Catch on the overhead line. Let the upper body give on loading,
 * swing the knees forward and instinctively bring the hands in. Keep
 * elbows and boots inside the tower, even in the narrowest shaft. */
export function harness(b:Rig,t:number){
  const load=bell(-.064,.079,.114,.332,t)
  const curl=step(-.072,.164,t),loose=1-step(-.154,.124,t)
  const settle=step(.127,.45,t)
  const drift=4.2*Math.sin(16*(t+.03))*settle
  const angle=-(5+14*curl+drift)
  b.torso(v(0,.866-.068*load,.024*curl),
    poseQ(angle,3*curl,-3*load),poseQ(-6+21*load-9*curl,7-13*load,4*load),
    poseQ(-9+32*load+9*settle,8*settle,3),17*loose+3,4+10*load)
  for(const s of b.sides){
    const d=s.sign
    const wrist=v(d*(.184+.123*loose-.021*load),1.16+.277*loose-.095*load+d*.047,.231+.024*d+.038*curl)
    s.arm.solve(wrist,v(d*.82,-.79,-.56),rx(-37-27*loose).multiply(ry(-d*(72+11*curl))))
    fingers(s,.081+.523*curl)
    const front=d>0
    const ankle=v(d*(.117+.06*loose),.195+.118*load+(front?.095:.043)*curl,
      -.061+(front?.28:.123)*curl+.043*load)
    foot(s,ankle,rx((front?16:37)+24*loose-5*load).multiply(ry(-d*7)),v(.264*d,.62,1))
  }
}

/** Feet reach for the mat while the torso is still dropping. A staggered
 * stance absorbs the landing and the arms swing back for balance. */
export function wallRecovery(b:Rig,t:number){
  const bend=bell(-.021,.096,.109,.274,t)
  const land=step(-.072,.09,t)
  const extend=step(-.27,-.052,t)
  const height=.807+.06*extend-.243*bend
  b.torso(v(-.032*bend,height,-.019-.145*bend),
    poseQ(6+12*bend,8,2*bend),poseQ(5+35*bend,-11,-4*bend),
    poseQ(2+11*bend,3,-4*bend),6-3*bend,5)
  for(const s of b.sides){
    const sign=s.sign
    boot(s,.181*sign,(sign>0?-.218:.068),sign>0?4+7*bend:1,.056*(1-extend))
    swingArm(s,-11,48+12*sign-96*land,26+7*bend,56-22*land,.155,8,11)
  }
}

/** Drop into the slide through a bent knee and planted heel. The same
 * support geometry drives the return, with a forward roll over the knee. */
export const GLIDE={down:.211,up:.249,release:.296} as const
export function slide(b: Rig, p: RunnerPose, clock: number, surface: ReturnType<typeof q>, time: number, rise = false) {
  const u = rise ? 1 - step(.015, GLIDE.up, time) : step(.012, GLIDE.down, time)
  const tuck = Math.sin(Math.PI * u)
  const anticipate = rise ? 17 : 0
  const bank = p.steer * 7 + Math.sin(clock * 6.2) * 1.9
  const yaw = mix(-7, -22 + bank, u)
  const y = mix(.793, .129, u)
  b.torso(v(.014, y, -.012 + (rise ? .049 : -.057) * tuck).applyQuaternion(surface),
    q().copy(surface).multiply(poseQ(9 - 14 * u, 6, 8 * u)),
    q().copy(surface).multiply(poseQ(mix(21 + anticipate, -23, u) + (9 + anticipate) * tuck, yaw, (21 + bank) * u)),
    q().slerp(surface, .47).multiply(poseQ(8 + 4 * tuck, 2, (5 + bank * .26) * u)), 3 - 7 * u)
  boot(b.left, .097 + .044 * u, .252 + .452 * u, 5 - 22 * u, -.004 * u,
    surface, v(.25 + .07 * u, .08 + .92 * u, 1 - .9 * u))
  boot(b.right, -.104 - .129 * u, -.118 + .495 * u, 26 - 27 * u, -.0024 * u,
    surface, v(-.31 - .37 * u, .07 + .93 * u, 1 - .68 * u))
  // Rear hand skims the deck, leading arm steers towards the next pad.
  const release = rise ? step(.065, .227, time) : 1 - u
  const pad = v(-.33 - .09 * tuck, .053 + .846 * release, -.277 + .146 * release).applyQuaternion(surface)
  b.right.arm.solve(pad, v(-1, .28, -.24), q().copy(surface).multiply(ry(-64)), .004)
  fingers(b.right, 0)
  swingArm(b.left, yaw, 16 + 41 * u, 55 - 21 * u, 22 + 13 * u, .25, 7, 17)
}

export function hurdle(b: Rig, p: RunnerPose, lead: number) {
  // The collision root clears the whole pad. Keep the centre of mass lower
  // than that arc by extending the leading leg and turning the trail knee out.
  const u = clamp(p.phase), brace = bell(.02, .38, .53, .99, u)
  const lift = Math.sin(Math.PI * u)
  const y = .904 - .478 * lift
  const yaw = lead * (12 + 19 * brace)
  b.torso(v(-lead * .022 * brace, y, -.011 * brace),
    poseQ(12 + 7 * brace, -lead * (8 + 6 * brace), -3 * lead * brace),
    poseQ(22 + 24 * brace, yaw, -9 * lead * brace),
    poseQ(1 + 11 * brace, 3 * lead * brace, -4 * lead * brace), 4, 8)
  for (const s of b.sides) {
    const front = s.sign === lead
    if (front) {
      const z = .191 + .437 * step(0, .45, u) - .393 * step(.5, 1, u)
      const rise = .44 * step(0, .245, u) - .549 * step(.55, 1, u)
      const goal = v(.109 * lead, y - .633 + rise, z)
      foot(s, goal, rx(17 - 31 * brace - 10 * step(.6, 1, u)), v(.125 * lead, .67 * brace, 1))
      swingArm(s, yaw, -37 - 21 * brace + 34 * u, 55 - 26 * brace, 26 + 19 * brace, .24)
    } else {
      const wing = bell(.075, .38, .51, .915, u)
      const z = -.366 - .089 * step(0, .241, u) + .28 * step(.29, .889, u)
      const rise = .373 * step(0, .318, u) - .33 * step(.697, 1, u)
      const goal = v(-lead * (.111 + .138 * wing), y - .626 + rise, z)
      foot(s, goal, rz(-lead * 41 * wing).multiply(rx(54 + 16 * wing - 25 * u)),
        v(-lead * (.192 + 1.74 * wing), .25 * wing, 1))
      swingArm(s, yaw, 17 + 41 * brace - 30 * u, 74 - 56 * brace, 19 + 4 * brace,
        .18, 19, 51, 2)
    }
  }
}

export function wallRun(b: Rig, p: RunnerPose, gait: number) {
  const wall = -Math.sign(p.side || 1), a = gait * TAU
  const nearStep = gait + (wall > 0 ? 0 : .5)
  const phase = nearStep - Math.floor(nearStep + .5)
  const tap = bell(-.235, -.036, .036, .235, phase)
  const yaw = -wall * (9 + 7 * Math.sin(a))
  b.torso(v(wall * (.077 + .083 * tap), .9 + .034 * Math.cos(2 * a), 0),
    poseQ(12, -wall * 6 + 7 * Math.sin(a), wall * 31),
    poseQ(23, yaw, wall * (21 - 12 * tap)), poseQ(1, -wall * 3, wall * (9 - 5 * tap)), 5, 2)
  for (const s of b.sides) {
    const offset = gait + (s.sign > 0 ? 0 : .5)
    const t = offset - Math.floor(offset + .067)
    const u = clamp((t - .089) / .844)
    const lift = Math.sin(Math.PI * u)
    const near = s.sign === wall
    const y = (near ? .525 : .396) + (near ? .098 : .051) * lift
    const pitch = t < .089 ? stridePitch((t + .067) / .156 * .732 - .293) : hermite(u, 1)
    const wallFrame = rz(wall * (90 - (near ? 42 : 29) * lift))
    const z = t < .089 ? -.074 - t * 3.2 + roll(s, pitch)
      : .76 * hermite(u, 2) + .071 - .098 * u
    const x = wall * (.62 - depth(s, pitch) - (near ? .127 : .189) * lift)
    foot(s, v(x, y, z), wallFrame.multiply(rx(pitch)).multiply(ry(-s.sign * 6)),
      v(wall * (near ? .95 : .04), near ? .51 : -.15, 1))
    const pump = s.sign * Math.sin(a - .52)
    if (near) {
      const trail = Math.sin(phase * TAU)
      const wrist = v(wall * (.403 + .166 * tap), 1.271 + .046 * trail, .073 - .179 * trail)
      s.arm.solve(wrist, v(wall * .59, -.51, -.58),
        rx(-10).multiply(rz(wall * (75 + 15 * tap))), .004)
      fingers(s, .12 * (1 - tap))
    } else {
      swingArm(s, yaw, -12 + 48 * pump, 43 + 10 * pump, 55 + 21 * Math.sin(a + .82), .18)
    }
  }
}
