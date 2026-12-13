import type { Vector3 } from 'three/webgpu'
import { depth, fingers, foot, type GripShape, wristTarget } from './anatomy'
import { LEDGE_STRIDE, ledgeGrips, ROPE_STRIDE, ROPE_SUPPORT, ropeGrips, SPIDER_STRIDE, SPIDER_WIDTH, transfer } from './holds'
import { bell, clamp, DEG, poseQ, q, type Rig, rx, ry, rz, type Side, step, v } from './rig'
import type { RunnerPose } from './types'
import { SHAFT_STRIDE } from '../run/courses'

const TAU = Math.PI * 2

function reachArm(s: Side, target: Vector3, style: GripShape, angle: number, opening: number) {
  const grip = wristTarget(s, style, target, angle, opening)
  return { s, ...grip, opening }
}

/** Move the real shoulder girdle under a loaded arm before solving the elbow.
 * This handles different ring widths without stretching upper-arm bones. */
export function reachBody(b: Rig, hands: ReturnType<typeof reachArm>[], hip: Vector3,
  pelvis: ReturnType<typeof q>, chest: ReturnType<typeof q>, head: ReturnType<typeof q>,
  raise: number, forward: number) {
  b.torso(hip, pelvis, chest, head, raise, forward)
  for (let k = 0; k < 3; k++) {
    let move = false
    for (const g of hands) {
      const arm = g.s.arm
      const w = v().subVectors(g.wrist, arm.start.location())
      const d = w.length()
      const reach = arm.mid.offset.length() + arm.end.offset.length() - .017
      if (d > reach - .019) {
        const excess = d - reach + .019
        const correction = excess < .038 ? excess * excess / .076 : excess - .019
        hip.addScaledVector(w, correction / d)
        move = true
      }
    }
    if (!move) break
    b.torso(hip, pelvis, chest, head, raise, forward)
  }
}

export function swing(b: Rig, p: RunnerPose, left: Vector3 | null, right: Vector3 | null, opening = 0, peel?: Vector3) {
  const angle = clamp(p.swing ?? 0, -1.32, 1.32)
  const turn = -angle / DEG
  const rotate = rx(turn)
  const salmon = p.action === 'salmon'
  const start = salmon ? p.takeoffSwing : undefined
  // The flying bar leaves the pegs in mid swing. Carry the loaded knees
  // through the first pull, then open into the next cradle.
  const settle = start ? 1-step(0,.325,p.phase) : 0
  const pump = Math.sin(p.phase * TAU)*(1-settle)+Math.sin((start?.phase??0)*TAU)*settle
  const drive = salmon ? Math.sin(Math.PI * p.phase) : 0
  const load = salmon ? bell(.04, .36, .51, .84, p.phase) : 0
  const recoil = salmon ? bell(.59, .82, .88, 1, p.phase) : 0
  const swingForward = step(-.65, .71, angle)
  const curl = start ? start.tuck*settle : p.tuck??0
  const tuck = .11 + (salmon ? load * .89 : 0) + .16*Math.max(0,pump)*(salmon?settle:1) + .61*curl
  const lateral = .012*(Math.sin(p.time*6.8)*(1-settle)+Math.sin((start?.time??0)*6.8)*settle)
  const hip = v(lateral, .964 + .016 * pump + drive * .04, -.043 - .084 * load).applyQuaternion(rotate)
  const pelvis = q().copy(rotate).multiply(poseQ(-6 - 15 * load, 2 * pump, -.8))
  const chest = q().copy(rotate).multiply(poseQ(-3 - 8 * drive + 5 * pump, 1.7 * pump, -1.1))
  const barLook = start ? bell(0,.245,.759,1,p.phase) : salmon ? 1 : 0
  const gaze = poseQ(turn*.45 - (29-13*drive)*barLook - (10-13*swingForward)*(1-barLook), 0, 0)
  const grips = [left, right]
  const arms = b.sides.map((s, i) => {
    const width = Math.abs(angle) < .05 ? .205 : Math.abs(angle) < .62 ? .265 : .195
    const target = grips[i] ?? v(s.sign * width, 1.76, 0).applyQuaternion(rotate).add(v(0, 0, .07))
    const arm = reachArm(s, target, 'bar', 68 - turn - 17 * drive, 0)
    // Unwrap in grip space. The stationary ladder and a pendulum at its
    // backstop have different palm angles, even with identical finger curl.
    if(!peel)arm.wrist.add(v(-s.sign * .018 * opening, .06 * opening, 0).applyQuaternion(arm.hand))
    return arm
  })
  reachBody(b, arms, hip, pelvis, chest, gaze, 23 + 4 * pump - 9 * drive, 5 + 6 * drive)
  for (const a of arms) {
    const s = a.s, sign = s.sign
    const pole = v(sign * (.88 + .27 * drive), -.48, -.82).applyQuaternion(rotate)
    if(peel)a.wrist.add(v(-sign*.018*opening,.06*opening,0).applyQuaternion(a.hand)).add(peel)
    s.arm.solve(a.wrist, pole, a.hand, peel ? .002 + .055*step(0,.75,opening) : .002)
    fingers(s, 1 - opening * .91, a.fit)
    // The leg drive slightly leads the hips. The opposite knee draws up
    // first, then the feet throw through and settle as the bar reseats.
    const delta = sign * (.036 + .041 * pump)
    const z = -.204 + .374 * swingForward + .096 * pump + .37 * load - .091 * recoil + delta + .239 * curl
    const y = .239 + .06 * Math.abs(pump) + .443 * tuck + .095 * drive + sign * .052 * tuck
    const footPos = v(sign * (.105 + .046 * load), y, z).applyQuaternion(rotate)
    foot(s, footPos, rx(turn + 54 - 34 * swingForward - 19 * load - 15 * curl + 6 * sign).multiply(ry(-5 * sign)),
      v(.14 * sign, .36, 1).applyQuaternion(rotate))
  }
}

export function traverse(b: Rig, p: RunnerPose, left: Vector3 | null, right: Vector3 | null, release = 0) {
  const rope = p.action === 'rope'
  const t = p.phase, a = TAU * t
  const facing=rope||p.side>=0?1:-1
  const geometry = rope ? ropeGrips(t * ROPE_STRIDE) : ledgeGrips(t * LEDGE_STRIDE,facing)
  const supplied = [left, right]
  const hands = b.sides.map((s, i) => {
    const amount = i ? geometry.right : geometry.left
    const target = supplied[i] ?? (rope ? v(0, amount, .205) : v(facing*amount, 1.72, .205))
    const offset=facing>0?i:1-i
    const opening = Math.max(release, Math.sin(Math.PI * transfer(t + offset * .5, rope ? ROPE_SUPPORT : .66)))
    if (rope) {
      // Unwrap from a cylindrical hold before abducting the hand. Moving
      // laterally at the start of this transfer would drag a fingertip
      // through the far side of the rope.
      target.x += s.sign * opening * (.034 + .074 * opening * opening)
      target.z -= opening * (.015 + .028 * opening * opening)
    } else {
      target.z -= opening * .069
      target.y += opening * .013
    }
    return reachArm(s, target, rope ? 'rope' : 'ledge', 0, opening)
  })
  const beat = Math.sin(a + 1.08)*facing
  const load=rope?0:p.coil||0
  const breathe=rope?0:Math.sin(p.time*5.49)
  const pull = .026 * Math.cos(a * 2 - .52)+.069*load+.008*breathe
  const hip = rope
    ? v(-beat * .028, .961 + pull, -.058)
    : v(.028 * beat-.016*facing*load, .872 + pull, -.061-.058*load)
  const pelvis = poseQ(rope ? -5 : -1-8*load, 5 * beat, -2 * beat)
  const chest = poseQ(rope ? 5 : 6+1.4*breathe-6*load, (rope ? -8 : 9) * beat+facing*9*load, (rope ? 7 : 4) * beat)
  const gaze = poseQ(rope ? -21 : -13+6*load, rope ? 3 * beat : (47+7.5*load)*facing + 7 * beat, 2 * beat)
  reachBody(b, hands, hip, pelvis, chest, gaze, rope ? 22 : 15, 5)
  for (const a of hands) {
    const { s, opening } = a, sign = s.sign
    const pole = rope ? v(sign, -.49, -.41) : v(sign * .92, -.59, -.86)
    s.arm.solve(a.wrist, pole, a.hand, .002)
    fingers(s, 1 - opening * .68, a.fit)
    if (rope) {
      // The soles squeeze the rope on the downstroke, then feed through.
      const q = t + (sign > 0 ? .50 : 0)
      const feed = transfer(q, ROPE_SUPPORT)
      const unclamp = Math.max(release,Math.sin(feed * Math.PI))
      const lift = .493 + ROPE_STRIDE * (feed - (q - Math.floor(q)))
      const x = (.078 + unclamp * .086) * sign
      foot(s, v(x, lift + .088-.139*release, .121 - .05 * unclamp-.098*release),
        rx(20 + 26 * unclamp).multiply(ry(sign * 1.9)), v(.93 * sign, .33, .85))
    } else {
      const swing=Math.sin(p.time*6.86)
      const sway=sign*facing*(.34*Math.sin(TAU*t+.8)+.66*Math.sin(.8+p.time*5.56))
      const kick=load*(sign===facing?1:.39)
      foot(s, v(.133*sign+.053*beat-.051*facing*swing,
        .285+.078*sway+.097*kick,-.261+.066*sway-.053*swing-.137*kick),
        rx(51-14*sway+16*kick).multiply(ry(8*sign)), v(.32*sign,-.15,1))
    }
  }
}

function spiderStep(phase: number, support: number) {
  const t = phase - Math.floor(phase)
  const x = step(support, 1, t)
  return { offset: SPIDER_STRIDE * (.5 * support - t + x), free: Math.sin(Math.PI * x) }
}

/** Diagonal support pairs take the weight in turn. Plant positions stay fixed
 * between transfers. The pelvis and chest yaw in opposite directions. */
export function spider(b: Rig, p: RunnerPose, approach = 0) {
  const phase = p.phase
  const a = TAU * phase
  const bias = Math.cos(a)
  const hip = v(.011 * Math.sin(a), .763 + .024 * Math.cos(2 * a), -.009)
  b.torso(hip, poseQ(4, 17 * bias, 2.4 * bias), poseQ(11, -22 * bias, -1.8 * bias),
    poseQ(-2, -4 * bias, -1.1 * bias), -4, 3)
  for (const s of b.sides) {
    const sign = s.sign
    const hand = spiderStep(phase + (sign > 0 ? 0 : .5), .51)
    const shoe = spiderStep(phase + (sign > 0 ? .5 : 0), .61)
    const wrist = v(sign * (SPIDER_WIDTH / 2 - .051 - .074 * hand.free - .048 * approach),
      1.105 + .065 * hand.free, hand.offset + .012)
    s.arm.solve(wrist, v(.07 * sign, -.31, -.96),
      rx(-10 - 22 * hand.free).multiply(rz(sign * (90 - 7 * hand.free))), .006)
    fingers(s, 0)
    const pitch = 5 + 21 * shoe.free
    const ankle = v(sign * (SPIDER_WIDTH / 2 - depth(s, pitch) - .048 * shoe.free - .043 * approach),
      .245 + shoe.free * .11, shoe.offset + .068)
    foot(s, ankle, rx(-16).multiply(rz(sign * 90)).multiply(rx(pitch)).multiply(ry(-sign * 6)),
      v(sign * .82, .83, 1))
  }
}

// During a loaded interval the world-space ordinate is constant. The
// player's entire upward displacement is cancelled at the planted limb.
// The free interval lifts clear of the pane and feeds in one stride.
function shaftPlant(phase:number,support:number){
  const u=phase-Math.floor(phase)
  const shift=step(support,1,u)
  return {lift:SHAFT_STRIDE*(support*.5-u+shift),off:Math.sin(Math.PI*shift)}
}

/** Vertical spider. A raised palm and the opposite knee advance together.
 * The torso winds onto the planted foot while the chest turns uphill. */
export function chimney(b:Rig,p:RunnerPose,approach=0,departure=0) {
  const t=p.shaftExit?0:p.phase
  const a=TAU*t
  const shift=Math.sin(a-.49)
  const lift=Math.cos(2*a+.41)
  const press=Math.cos(a+.13)
  const hip=v(.003*shift,.754+.022*lift+.052*departure,-.041+.018*Math.cos(a*2))
  b.torso(hip,poseQ(5.5+3*lift,7.3*press,5.2*shift),
    poseQ(12+4*lift,-9.6*press,-7.3*shift),poseQ(-22+2.6*lift,-7*press,2*shift),2.3+2*lift,3)
  for(const s of b.sides){
    const sign=s.sign
    const hand=shaftPlant(t+(sign>0?0:.5),.574)
    const shoe=shaftPlant(t+(sign>0?.5:0),.617)
    const wrist=v(sign*(SPIDER_WIDTH*.5-.05035-.081*hand.off-.127*approach-.158*departure),
      1.112+hand.lift+.134*departure,.012+.067*hand.off+.13*departure)
    s.arm.solve(wrist,v(.09*sign,-.58,-.91),
      rx(-10-21*hand.off).multiply(rz(sign*(90-8*hand.off))),.006)
    fingers(s,0)
    const pitch=5+23*shoe.off
    const ankle=v(sign*(SPIDER_WIDTH*.5-depth(s,pitch)+.00162-.066*shoe.off-.065*approach-.182*departure),
      .326+shoe.lift-.041*departure,.074+.088*shoe.off)
    foot(s,ankle,rx(-16).multiply(rz(sign*90)).multiply(rx(pitch)).multiply(ry(-sign*6)),
      v(sign*.74,.86,1),.006)
  }
}

/** Unloaded flying transfer. Carry the angle of the releasing pendulum,
 * draw the feet through, then let the shoulders overtake the pelvis. */
export function lache(b: Rig, u: number, takeoff: number, lead: number) {
  const tuck = bell(.048, .32, .39, .76, u)
  const arc = step(.03, .61, u)
  const stretch = step(.32, .78, u)
  const throwArms = step(.015, .409, u)
  const angle = -takeoff / DEG * (1 - arc)
  const body = rx(angle)
  const hip = v(0, .963 - .096 * tuck, -.048 + .12 * arc).applyQuaternion(body)
  const chest = -4 + 8 * tuck + 21 * arc
  b.torso(hip, q().copy(body).multiply(poseQ(-6 + 13 * arc, lead * 6 * tuck, 0)),
    q().copy(body).multiply(poseQ(chest, -lead * 8 * tuck, -3 * lead * tuck)),
    poseQ(angle * .4 - 9 + 12 * stretch, 0, 0), 22 - 8 * tuck, 6 + 5 * throwArms)
  for (const s of b.sides) {
    const sign = s.sign, front = sign === lead
    const side = sign * (.19 + .18 * tuck)
    const wrist = v(sign * .198, 1.682, .067).applyQuaternion(body)
      .lerp(v(side, 1.52 + .108 * stretch + (front ? -.096 : .068) * tuck,
        .522 + .11 * stretch), throwArms)
    const palm = rx(angle - 64 + 36 * throwArms).multiply(ry(-sign * (90 - 11 * tuck)))
    s.arm.solve(wrist, v(.97 * sign, -.38, -.93).applyQuaternion(body), palm)
    fingers(s, .11 + .67 * (1 - step(-.028, .129, u)))
    const y = .317 + (front ? .257 : .183) * tuck + .095 * stretch
    const z = .161 + (front ? .22 : -.105) * tuck - (front ? .088 : .557) * stretch
    const ankle = v(sign * (.11 + .055 * tuck), y, z).applyQuaternion(body)
    foot(s, ankle, rx(angle + 18 + (front ? 9 : 54) * tuck + 21 * stretch).multiply(ry(-sign * 6)),
      v(.14 * sign, .36, 1).applyQuaternion(body))
  }
}

/** Reverse lache on the overhead fingertip rails. The eyes lead the
 * shoulders, the hips follow, the free leg folds to reduce the moment
 * of inertia and the hands separate to arrest the turn before contact. */
export function turnJump(b:Rig,u:number,facing:number) {
  const wind=bell(-.26,.092,.184,.692,u)
  const twist=bell(.057,.357,.49,.822,u)
  const draw=bell(.016,.332,.484,.859,u)
  const tuck=bell(.052,.456,.534,.946,u)
  const reach=step(.437,.863,u)
  const eye=(43*wind+24*twist-34*reach)*facing
  const arch=-11*wind+13*twist+4*reach
  b.torso(v(-facing*.035*twist,.916-.043*tuck,-.083-.049*wind),
    poseQ(-9*wind+14*tuck,-facing*25*twist,facing*(2-9*twist)),
    poseQ(arch,facing*(21*wind+12*twist-9*reach),facing*(8*wind-5*reach)),
    poseQ(-14+12*draw-8*reach,eye,5*facing*wind),17-14*draw,5+3*draw)
  for(const s of b.sides){
    const ahead=s.sign===facing,dir=ahead?1:-1
    const spread=.238+(ahead?.167:.143)*draw+.059*reach
    const target=v(s.sign*spread-.04*facing*twist,
      1.67-(ahead?.128:.37)*draw+.049*dir*wind,
      .166+.029*draw+.108*twist*dir+.017*reach)
    const g=wristTarget(s,'ledge',target,0,1)
    g.hand.premultiply(rx(26*draw))
    s.arm.solve(g.wrist,v(s.sign*.81,-.52,-.96),g.hand)
    fingers(s,.21+.27*tuck,g.fit)
    const x=s.sign*(.133-.057*tuck)+facing*.042*wind
    const y=.251+tuck*(ahead?.349:.138)+.055*wind
    const z=-.186-.113*wind+(ahead?.327:-.184)*tuck-.085*reach
    const knee=v(s.sign*.18-.102*facing*twist,.026,1)
    foot(s,v(x,y,z),rx(52+22*wind+(ahead?-8:19)*tuck).multiply(ry(s.sign*7)),knee)
  }
}

/** Keep facing the cliff as the outside arm leads across the gap.
 * The feet counter-swing below the hips instead of striding in mid-air. */
export function lateralLeap(b: Rig, u: number) {
  const reach = bell(.018, .41, .5, .82, u)
  const bend = bell(.08, .535, .64, .89, u)
  const hip = v(-.034 * reach, .886 - .044 * bend, -.097)
  b.torso(hip, poseQ(2, 8 * reach, 4), poseQ(9, -11 * reach, -10 * reach),
    poseQ(-9, 47, -6), 15 - 8 * reach, 5)
  for (const s of b.sides) {
    const front = s.sign > 0
    const target = v(front ? .32 + .23 * reach : -.24 - .097 * reach,
      1.65 + (front ? .027 : -.246) * reach, .178 - (front ? .053 : .079) * reach)
    const g = wristTarget(s, 'ledge', target, 0, 1)
    s.arm.solve(g.wrist, v(s.sign * .94, -.54, -.89), g.hand)
    fingers(s, .25, g.fit)
    const x = .117 * s.sign - .256 * reach - (front ? -.115 : .084) * bend
    const ankle = v(x, .271 + (front ? .192 : .097) * bend, -.207 - .132 * bend)
    foot(s, ankle, rx(49 + 21 * bend).multiply(ry(s.sign * 11)),
      v((front ? .69 : -.36) * reach, -.071, 1))
  }
}
