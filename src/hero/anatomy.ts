import type { Quaternion, Vector3 } from 'three/webgpu'
import { clamp, mix, q, rx, ry, rz, type Side, v } from './rig'

/** In each array the first four triples are MCP, PIP and DIP flexion. The
 * next six values control thumb opposition and curl. The last entries fit
 * the hand to the support. See scripts/hero/fit.py for the skin solver. */
const bar = [
  [53.29,64.47,36.05, 51.41,63.57,36.58, 46.78,60.38,35.38, 33.85,51.10,31.19,
    51.29,-16.33,-.40, 38.09,59.14,27.02, 81.412,-44.513],
  [54.47,64.51,35.74, 52.87,62.62,35.15, 50.34,60.83,34.50, 36.08,52.06,33.34,
    49.97,-13.43,3.03, 39.54,57.25,29.02, 60.541,-43.038],
]
const rope = [
  [54.78,65.13,36.23, 53.00,64.20,36.60, 48.63,61.12,35.43, 35.95,51.57,31.04,
    49.48,-15.54,.54, 36.58,56.84,25.58, 82.260,-42.309],
  [55.87,65.36,36.06, 54.39,63.55,35.44, 51.55,62.25,35.59, 37.82,52.84,33.23,
    48.96,-11.81,5.01, 38.44,54.70,26.90, 61.540,-41.208],
]
const ledge = [
  [72.92,21.63,3.10, 71.74,20.57,1.86, 65.07,15.44,2.00, 42.82,13.59,2.09,
    5.45,8.32,4.11, -5.69,-18.69,-8.92, 86.994,-106.413,-90.551],
  [71.91,21.48,3.26, 70.28,21.36,3.95, 64.30,17.18,1.94, 42.12,21.83,2.00,
    4.95,8.14,3.87, -5.83,-18.37,-9.41, 84.045,-84.415,-90.528],
]

/** Natural finger cascade and thumb opposition for a relaxed hand, a sprint,
 * or a calibrated grip. Keep all joints in their own measured bind frame. */
const curlAngles = [71, 84, 48]
const spread = [10, 3, -4, -10]
export function fingers(side: Side, curl: number, fit?: number[]) {
  const sign = side.sign
  for (let d = 0; d < 4; d++) {
    const rot = q().copy(side.arm.end.delta)
    if (!fit) rot.multiply(rx(spread[d] * (.36 + .64 * curl)))
    for (let j = 0; j < 3; j++) {
      const a = fit ? fit[3 * d + j] * curl : curlAngles[j] * (curl * (.88 + .04 * d))
      rot.multiply(rz(-sign * a))
      side.digits[d][j].aim(rot)
    }
  }
  const thumb = q().copy(side.arm.end.delta)
  for (let j = 0; j < 3; j++) {
    const opposition = fit ? fit[12 + j] * curl : (j === 0 ? 59 : 4) * curl
    const flex = fit ? fit[15 + j] * curl : (j === 0 ? 25 : 8) * curl
    thumb.multiply(ry(sign * opposition)).multiply(rz(-sign * flex))
    side.digits[4][j].aim(thumb)
  }
}

export type GripShape = 'bar' | 'rope' | 'ledge'

/** Offset the wrist from the point of contact. The axis of a vertical rope
 * is not the axis of a rung, even if the hands meet at the same position. */
export function wristTarget(side: Side, type: GripShape, target: Vector3, tilt: number, opening: number) {
  const s = side.sign, index = s > 0 ? 0 : 1
  const fit = (type === 'ledge' ? ledge : type === 'rope' ? rope : bar)[index]
  const angle = type === 'ledge' ? fit[18] - 4 * opening : tilt
  const hand = type === 'rope'
    ? ry(-s * (90 - 8 * opening)).multiply(rx(-90))
    : rx(-angle).multiply(ry(-s * 90))
  const wrist = v().copy(target)
  if (type === 'ledge') {
    wrist.y += fit[19] * .001
    wrist.z += fit[20] * .001
  } else {
    wrist.sub(v(s * fit[18] * .001, fit[19] * .001, 0).applyQuaternion(hand))
  }
  return { wrist, hand, fit }
}

export function swingArm(side: Side, chestYaw: number, pitch: number, curl: number, out: number,
  fist = .56, roll = 9, pronate = 14, wrist = 6) {
  const { arm, sign } = side
  const upper = ry(chestYaw).multiply(rx(-pitch)).multiply(rz(-sign * (90 - out))).multiply(rx(roll))
  const lower = q().copy(upper).multiply(ry(-sign * curl)).multiply(rx(pronate))
  const palm = q().copy(lower).multiply(rz(-sign * wrist))
  arm.start.aim(upper)
  arm.mid.aim(lower)
  arm.end.aim(palm)
  fingers(side, fist)
}

// Boot support along the ground normal and integrated point of roll in
// tenths of a millimetre. Samples span -50° to 120° at 5° spacing. Measured
// separately on the left and right skin after cancelling bind-pose toe-out.
const depths = [
  [1338,1400,1452,1492,1521,1541,1549,1546,1530,1509,1491,1549,1657,1769,1883,1991,2088,2169,2234,2282,2313,2326,2324,2305,2268,2214,2143,2055,1952,1834,1703,1567,1431,1285,1129],
  [1324,1387,1439,1481,1511,1530,1537,1532,1517,1496,1478,1534,1640,1756,1874,1982,2079,2161,2228,2280,2314,2331,2329,2310,2274,2222,2154,2069,1968,1852,1722,1586,1451,1305,1150],
]
const rolls = [
  [-1306,-1186,-1061,-933,-801,-668,-533,-398,-263,-131,0,132,271,421,580,749,927,1113,1305,1503,1703,1906,2109,2311,2511,2706,2896,3080,3255,3420,3574,3717,3848,3966,4072],
  [-1295,-1176,-1053,-925,-795,-662,-528,-394,-261,-130,0,130,269,417,575,744,921,1106,1298,1494,1695,1898,2101,2304,2504,2700,2891,3076,3252,3419,3575,3719,3852,3972,4079],
]
function sole(table: number[][], side: Side, pitch: number) {
  const t = clamp((pitch + 50) * .2, 0, 34)
  const i = Math.min(33, Math.floor(t))
  const values = table[side.sign > 0 ? 0 : 1]
  return mix(values[i], values[i + 1], t - i) * .0001
}
export const depth = (s: Side, pitch: number) => sole(depths, s, pitch) + .0021
export const roll = (s: Side, pitch: number) => sole(rolls, s, pitch)

export function foot(side: Side, ankle: Vector3, orient: Quaternion,
  pole = v(.08 * side.sign, .08, 1), soft = .014) {
  side.leg.solve(ankle, pole, orient, soft)
  side.toes.aim(orient)
}

export function boot(side: Side, x: number, z: number, pitch: number,
  rise = 0, floor = q(), pole = v(.08 * side.sign, .08, 1)) {
  const ankle = v(x, depth(side, pitch) + rise, z + roll(side, pitch)).applyQuaternion(floor)
  const orient = q().copy(floor).multiply(rx(pitch)).multiply(ry(-6 * side.sign))
  foot(side, ankle, orient, pole, .008)
}
