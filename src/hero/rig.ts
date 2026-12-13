import { Bone, Matrix4, Object3D, Quaternion, Vector3 } from 'three/webgpu'

// Rig space is measured in metres with +Z forward and +X on the athlete's
// left. Convert to scene space once at the model root, never by mirroring a
// skinned mesh. The pose scratchpad is reused between synchronous solves.
const X = new Vector3(1, 0, 0), Y = new Vector3(0, 1, 0), Z = new Vector3(0, 0, 1)
const matrix = new Matrix4()
const vectors: Vector3[] = [], rotations: Quaternion[] = []
let nv = 0, nr = 0
export const DEG = Math.PI / 180
export const clamp = (x: number, min = 0, max = 1) => Math.min(max, Math.max(min, x))
export const mix = (a: number, b: number, t: number) => a + (b - a) * t
export const step = (a: number, b: number, t: number) => {
  const x = clamp((t - a) / (b - a))
  return x * x * (3 - 2 * x)
}
export const bell = (a: number, b: number, c: number, d: number, t: number) =>
  step(a, b, t) * (1 - step(c, d, t))
export const beginPose = () => { nv = nr = 0 }
export function v(x = 0, y = 0, z = 0) {
  const i = nv++
  return (vectors[i] ??= new Vector3()).set(x, y, z)
}
export function q() {
  const i = nr++
  return (rotations[i] ??= new Quaternion()).identity()
}
export const rx = (degrees: number) => q().setFromAxisAngle(X, degrees * DEG)
export const ry = (degrees: number) => q().setFromAxisAngle(Y, degrees * DEG)
export const rz = (degrees: number) => q().setFromAxisAngle(Z, degrees * DEG)
export const poseQ = (pitch: number, yaw: number, roll: number) =>
  ry(yaw).multiply(rz(roll)).multiply(rx(pitch))

function frame(along: Vector3, toward: Vector3) {
  const x = v().copy(along).normalize()
  const z = v().crossVectors(x, toward).normalize()
  const y = v().crossVectors(z, x)
  return q().setFromRotationMatrix(matrix.makeBasis(x, y, z))
}

export class Joint {
  readonly node: Bone
  readonly parent?: Joint
  readonly bind = new Quaternion()
  readonly delta = new Quaternion()
  readonly offset = new Vector3()
  readonly position = new Vector3()
  readonly rotation = new Quaternion()

  constructor(node: Bone, parent?: Joint) {
    this.node = node
    this.parent = parent
    node.getWorldQuaternion(this.bind)
    node.getWorldPosition(this.position)
    this.offset.copy(this.position)
    if (parent) this.offset.sub(parent.position)
    this.rotation.copy(this.bind)
  }

  /** Absolute rest-space rotation delta. The skin uses the actual measured
   * joint vectors, which are neither axis-aligned nor exactly symmetrical. */
  aim(delta: Quaternion, pos?: Vector3) {
    this.delta.copy(delta)
    this.rotation.multiplyQuaternions(delta, this.bind)
    if (this.parent) {
      this.position.copy(this.offset).applyQuaternion(this.parent.delta).add(this.parent.position)
      this.node.quaternion.copy(this.parent.rotation).invert().multiply(this.rotation)
    } else {
      this.node.quaternion.copy(this.rotation)
      this.node.position.copy(pos ?? this.offset)
      this.position.copy(this.node.position)
    }
  }

  location() {
    const p = this.parent!
    return v().copy(this.offset).applyQuaternion(p.delta).add(p.position)
  }

  /** Read an interpolated local transform back into the IK frame. */
  read() {
    if (this.parent) {
      this.position.copy(this.location())
      this.rotation.multiplyQuaternions(this.parent.rotation, this.node.quaternion)
    } else {
      this.position.copy(this.node.position)
      this.rotation.copy(this.node.quaternion)
    }
    this.delta.copy(this.rotation).multiply(q().copy(this.bind).invert())
  }
}

/** Bend in the plane selected by the pole. Only extension is softened, so
 * elbow and knee angles remain finite just before a hand or foot is loaded. */
export class Limb {
  readonly start: Joint
  readonly mid: Joint
  readonly end: Joint
  private readonly upperBasis: Quaternion
  private readonly lowerBasis: Quaternion
  private readonly axis: Vector3
  private readonly a: number
  private readonly b: number
  private readonly arm: boolean

  constructor(start: Joint, mid: Joint, end: Joint, arm: boolean) {
    this.start = start
    this.mid = mid
    this.end = end
    this.arm = arm
    this.a = mid.offset.length()
    this.b = end.offset.length()
    this.axis = end.offset.clone().normalize()
    this.upperBasis = frame(mid.offset, Z).clone().invert()
    this.lowerBasis = frame(end.offset, Z).clone().invert()
  }

  solve(target: Vector3, pole: Vector3, orientation: Quaternion, soft = .016) {
    const dir = v().subVectors(target, this.start.location())
    const dist = Math.max(.00001, dir.length())
    const safe = Math.max(dist, Math.abs(this.a - this.b) + .002)
    const limit = this.a + this.b - .00005 - soft
    const radius = safe <= limit ? safe : limit + soft * (1 - Math.exp((limit - safe) / soft))
    dir.multiplyScalar(1 / dist)
    const normal = v().crossVectors(dir, pole)
    if (normal.lengthSq() < 1e-8) normal.crossVectors(dir, Math.abs(dir.z) < .9 ? Z : X)
    normal.normalize()
    const bend = v().crossVectors(normal, dir)
    const h = (this.a * this.a - this.b * this.b + radius * radius) / (2 * radius)
    const upper = v().copy(dir).multiplyScalar(h)
      .addScaledVector(bend, Math.sqrt(Math.max(0, this.a * this.a - h * h)))
    const lower = v().copy(dir).multiplyScalar(radius).sub(upper)
    if (this.arm) normal.negate()
    const u = frame(upper, v().crossVectors(normal, upper)).multiply(this.upperBasis)
    const l = frame(lower, v().crossVectors(normal, lower)).multiply(this.lowerBasis)
    if (this.arm) {
      // Share axial pronation with the forearm instead of collapsing the
      // wrist when a grip goes from palm down to overhead.
      const relative = q().copy(l).invert().multiply(orientation)
      const axial = relative.x * this.axis.x + relative.y * this.axis.y + relative.z * this.axis.z
      const angle = 2 * Math.atan2(axial, relative.w)
      const twist = Math.atan2(Math.sin(angle), Math.cos(angle))
      l.multiply(q().setFromAxisAngle(this.axis, clamp(twist, -2.08, 2.08)))
    }
    this.start.aim(u)
    this.mid.aim(l)
    this.end.aim(orientation)
  }

  /** Keep the existing bend plane and axial twist while taking a small
   * correction at the ankle. Rotating the thigh and shin independently
   * preserves joint lengths and leaves the centre of mass undisturbed. */
  lift(amount: number) {
    const upper = v().subVectors(this.mid.position, this.start.position).normalize()
    const lower = v().subVectors(this.end.position, this.mid.position).normalize()
    const old = v().subVectors(this.end.position, this.start.position).normalize()
    const pole = v().copy(upper).addScaledVector(old, -old.dot(upper)).normalize()
    if (pole.lengthSq() < 1e-8) return
    const dir = v().subVectors(this.end.position, this.start.position)
    dir.y += amount
    const dist = clamp(dir.length(), Math.abs(this.a - this.b) + .001, this.a + this.b - .00005)
    dir.normalize()
    pole.applyQuaternion(q().setFromUnitVectors(old, dir))
    const h = (this.a * this.a - this.b * this.b + dist * dist) / (2 * dist)
    const next = v().copy(dir).multiplyScalar(h)
      .addScaledVector(pole, Math.sqrt(Math.max(0, this.a * this.a - h * h)))
    const shin = v().copy(dir).multiplyScalar(dist).sub(next)
    this.start.aim(q().setFromUnitVectors(upper, next.normalize()).multiply(this.start.delta))
    this.mid.aim(q().setFromUnitVectors(lower, shin.normalize()).multiply(this.mid.delta))
    this.end.aim(this.end.delta)
  }
}

export type Side = ReturnType<typeof makeSide>
function makeSide(joints: Map<string, Joint>, sign: number) {
  const which = sign === 1 ? 'Left' : 'Right'
  const joint = (name: string) => joints.get(which + name)!
  return {
    sign,
    shoulder: joint('Shoulder'),
    arm: new Limb(joint('Arm'), joint('ForeArm'), joint('Hand'), true),
    leg: new Limb(joint('UpLeg'), joint('Leg'), joint('Foot'), false),
    toes: joint('ToeBase'),
    digits: ['Index', 'Middle', 'Ring', 'Pinky', 'Thumb'].map(digit =>
      [1, 2, 3].map(n => joint('Hand' + digit + n))),
  }
}

export class Rig {
  readonly joints = new Map<string, Joint>()
  readonly hips: Joint
  readonly spine: Joint[]
  readonly neck: Joint
  readonly head: Joint
  readonly left: Side
  readonly right: Side
  readonly sides: Side[]
  readonly braid: Joint[]

  constructor(model: Object3D) {
    model.updateMatrixWorld(true)
    const key = (node: Object3D) => node.name.replace(/^mixamorig:?/, '')
    model.traverse(o => {
      if (!(o as Bone).isBone) return
      const p = o.parent && this.joints.get(key(o.parent))
      this.joints.set(key(o), new Joint(o as Bone, p ?? undefined))
    })
    this.hips = this.joints.get('Hips')!
    this.spine = ['Spine', 'Spine1', 'Spine2'].map(n => this.joints.get(n)!)
    this.neck = this.joints.get('Neck')!
    this.head = this.joints.get('Head')!
    this.left = makeSide(this.joints, 1)
    this.right = makeSide(this.joints, -1)
    this.sides = [this.left, this.right]
    this.braid = Array.from({ length: 6 }, (_, i) => this.joints.get('Braid_0' + (i + 1))!)
  }

  torso(hip: Vector3, pelvis: Quaternion, chest: Quaternion, gaze: Quaternion,
    lift = 3, protraction = 2) {
    this.hips.aim(pelvis, hip)
    this.spine[0].aim(q().slerpQuaternions(pelvis, chest, .43))
    this.spine[1].aim(q().slerpQuaternions(pelvis, chest, .79))
    this.spine[2].aim(chest)
    this.neck.aim(q().slerpQuaternions(chest, gaze, .47))
    this.head.aim(gaze)
    for (const s of this.sides) {
      s.shoulder.aim(q().copy(chest).multiply(ry(-s.sign * protraction)).multiply(rz(s.sign * lift)))
    }
  }
}
