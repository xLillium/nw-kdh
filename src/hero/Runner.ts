import {
  AnimationClip, Bone, Group, type KeyframeTrack, Matrix4, type MeshStandardMaterial,
  Object3D, Quaternion, SkinnedMesh, Texture, Vector3,
} from 'three/webgpu'
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js'
import { clone } from 'three/addons/utils/SkeletonUtils.js'
import { dress } from './appearance'
import { GroundSupport } from './ground'
import { barrel, underhand, wallLift } from './river'
import { celebrate } from './celebrate'
import { BALL } from '../run/bridge'
import { resource } from '../utils/resources'
import { BUZZER, buzzerPath, climbPath, climbTime, mantlePhase } from './climb'
import { ropeGrips } from './holds'
import { bell, beginPose, clamp, DEG, type Joint, q, Rig, rx, ry, rz, step, v } from './rig'
import { airTime, flight, GLIDE, harness, hurdle, miss, poise, ready, runningStride, slide, sprint, wallRecovery, wallRun } from './stride'
import { chimney, lache, lateralLeap, spider, swing, traverse, turnJump } from './support'
import type { Grip, RunnerAction, RunnerPose } from './types'
export type { Grip, RunnerAction, RunnerPose } from './types'

type Source = { scene: Group, clip: AnimationClip, users: number }
type RotationTrack = { bone: Bone, data: KeyframeTrack['values'] }
const strideAction = (action?: RunnerAction) => action === 'run' || action === 'balance'
const flightAction = (action?: RunnerAction) => action === 'jump' || action === 'fall' || action === 'kick' || action === 'dash'
const holdAction = (action?: RunnerAction) => action === 'hang' || action === 'grapple' || action === 'salmon'

/** Preserve the unmodified 60 Hz rail, wall and button contacts. All bone
 * tracks in the supplied clip share one clock. Interpolate rotations on
 * the unit sphere even when game time differs from the original playback. */
class Ascent {
  private readonly rotations: RotationTrack[] = []
  private readonly root: KeyframeTrack['values']
  private readonly face: KeyframeTrack['values']
  constructor(clip: AnimationClip, rig: Rig) {
    const tracks = clip.tracks
    this.root = tracks.find(t => t.name.endsWith('.position'))!.values
    this.face = tracks.find(t => t.name.endsWith('.morphTargetInfluences'))!.values
    for (const track of tracks) {
      if (!track.name.endsWith('.quaternion')) continue
      const name = track.name.split('.')[0].replace(/^mixamorig:?/, '')
      const bone = rig.joints.get(name)?.node
      if (!bone || track.times.length !== 511) throw new Error('Unexpected Ascent joint ' + name)
      this.rotations.push({ bone, data: track.values })
    }
  }

  sample(body: Rig, face: number[], time: number, anchor: { s: number, y: number }) {
    const key = clamp(time * 60, 0, 510), i = Math.min(509, Math.floor(key)), u = key - i
    const n = i * 3, k = i * 4
    for (const { bone, data } of this.rotations) {
      bone.quaternion.fromArray(data, k).slerp(q().fromArray(data, k + 4), u)
    }
    const hip = body.hips.node.position
    hip.fromArray(this.root, n).lerp(v().fromArray(this.root, n + 3), u)
    hip.y -= anchor.y
    hip.z -= anchor.s
    for (let j = 0; j < 3; j++) face[j] = this.face[n+j] * (1-u) + this.face[n+3+j] * u

    // At the apex of the victory jump the baked forearm brushes through
    // the temple. Open the arm about the shoulder only during that beat.
    // This leaves the grip, strike and root animation exactly as supplied.
    const cheer = bell(.521, .601, .69, .769, (time - 5.2) / BUZZER.duration)
    if (cheer > 0) {
      body.hips.read()
      for (const spine of body.spine) spine.read()
      const shoulder = body.right.shoulder
      shoulder.read()
      const outward = q().setFromAxisAngle(v(0, -19, -10).normalize(), cheer * 21.47 * DEG)
      const local = q().copy(shoulder.rotation).invert().multiply(outward).multiply(shoulder.rotation)
      body.right.arm.start.node.quaternion.premultiply(local)
    }
  }
}

/** A short cascade of damped segments. Anchoring the hair at the collar
 * preserves the original skin and allows lag through turns and landings. */
class Braid {
  private readonly links = Array.from({ length: 6 }, () => ({
    pitch: 10, yaw: 0, pitchSpeed: 0, yawSpeed: 0,
  }))
  private previous = 0
  update(b: Rig, p: RunnerPose, dt: number, clock: number, seek = false, angular=0, lateral=0, physicsOnly=false) {
    const wind = Math.min(14, p.speed)
    const accel = !seek && dt > .0001 ? clamp((wind - this.previous) / dt, -30, 30) : 0
    if(dt>0||seek)this.previous = wind
    const slide = p.action === 'slide'
    const sway = Math.sin(clock * 10.1) * 2.1 + Math.sin(clock * 3.46) * 2.3
    // The top plait is stitched to the jacket. The free length first
    // trails lateral travel and then sweeps around the outside of a turn.
    // A downward catch pushes air up the chain as the torso stops.
    const lift = 10.4 + wind * 3.28 + clamp(-p.vy * 1.86, -7, 17) + Math.abs(angular)*1.47
      + accel * .31 + (slide ? 24 : 0) + (p.action === 'land' ? 13 : 0)
    const twist = clamp(13.5*p.steer+2.67*lateral+3.89*angular+sway-
      (p.action==='kick'?22*p.side:0),-43,43)
    if (seek) {
      for (const link of this.links) {
        link.pitch = lift
        link.yaw = twist
        link.pitchSpeed = link.yawSpeed = 0
      }
    }
    const count = Math.max(1, Math.ceil(dt * 115))
    const h = Math.min(dt / count, 1 / 110)
    for (let j = 0; j < count; j++) {
      let pitch = lift, yaw = twist
      for (let i = 0; i < this.links.length; i++) {
        const node = this.links[i], w = 34 - 2.45 * i
        node.pitchSpeed += (w * w * (pitch - node.pitch) - 1.44 * w * node.pitchSpeed) * h
        node.yawSpeed += (w * w * (yaw - node.yaw) - 1.42 * w * node.yawSpeed) * h
        node.pitch += node.pitchSpeed * h
        node.yaw += node.yawSpeed * h
        pitch = .78 * node.pitch + .22 * lift
        yaw = .84 * node.yaw + .16 * twist
      }
    }
    if(physicsOnly)return
    for (let i = 0; i < b.braid.length; i++) {
      const node = this.links[i]
      b.braid[i].aim(q().copy(b.spine[2].delta)
        .multiply(ry(node.yaw * .29)).multiply(rz(node.yaw * (.54 + .147 * i)))
        .multiply(rx(clamp(node.pitch * (.53 + .16 * i), 4, 97))))
    }
  }
}

function socket(joint: Joint, name: string, x: number, y: number, z: number) {
  const node = new Object3D()
  node.name = name
  node.position.set(x, y, z).applyQuaternion(joint.bind.clone().invert())
  joint.node.add(node)
  return node
}

function handoff(from: RunnerAction | undefined, to: RunnerAction) {
  if (!from || (from === 'climb' && to === 'buzzer') || to === 'finish') return 0
  if (holdAction(from) && holdAction(to)) return 0
  if (flightAction(from) && to === 'fall') return 0
  if (from === 'fall' && (holdAction(to) || to === 'wall' || to === 'rope' ||
    to === 'ledge' || to === 'spider' || to === 'chimney' || to === 'mantle' || to === 'poise' || to==='brachiate' || to==='barrel')) return 0
  if(from==='brachiate'&&to==='jump')return .163
  if(from==='lift'&&to==='slide')return .081
  if(from==='chimney'&&to==='jump')return 0
  if (from === 'fall' && to === 'land') return .045
  if (to === 'slide') return .137
  if (from === 'slide' && strideAction(to)) return 0
  if (to === 'land' || to === 'vault' || to === 'mantle') return .068
  if (to === 'climb' || to === 'buzzer') return .12
  if (to === 'idle') return .18
  if (to === 'run' && from === 'land') return .046
  if (holdAction(to) || to === 'ledge' || to === 'rope' || to === 'spider') return .076
  return .098
}

class PoseSnapshot {
  private readonly hip = new Vector3()
  private readonly joints: { bone: Bone, rotation: Quaternion }[]
  constructor(private readonly rig: Rig) {
    this.joints = Array.from(rig.joints.values(), j => ({ bone: j.node, rotation: new Quaternion() }))
  }
  capture() {
    for (const j of this.joints) j.rotation.copy(j.bone.quaternion)
    this.hip.copy(this.rig.hips.node.position)
  }
  blend(retained: number) {
    for (const j of this.joints) j.bone.quaternion.slerp(j.rotation, retained)
    this.rig.hips.node.position.lerp(this.hip, retained)
  }
}

export class Runner {
  readonly root = new Group()
  readonly leftFoot: Object3D
  readonly rightFoot: Object3D
  readonly leftHand: Object3D
  readonly rightHand: Object3D
  readonly braidTip: Object3D
  readonly chest: Object3D
  readonly head: Object3D
  readonly gaze: Object3D
  readonly waist: Object3D
  readonly heart=new Vector3()
  glow=0
  private readonly source: Source
  private readonly skin: SkinnedMesh
  private readonly body: Rig
  private readonly ground: GroundSupport
  private readonly ascent: Ascent
  private readonly look: ReturnType<typeof dress>
  private readonly braid = new Braid()
  private readonly face: number[]
  private readonly inverse = new Matrix4()
  private readonly incline = new Quaternion()
  private readonly lastRoot = new Vector3()
  private readonly prior: PoseSnapshot
  private readonly inFlight: PoseSnapshot
  private current?: RunnerAction
  private clock = 0
  private elapsed = 0
  private crossfade = 0
  private gait = 0
  private rollerRow = false
  private oddDrums = 0
  private aligning = false
  private lead = 1
  private rising = false
  private slideClock = 0
  private takeoff: 'step' | 'swing' | 'edge' | 'turn' | 'drop' = 'step'
  private release = 0
  private missed = false
  private lastTime = 0
  private lastPhase = 0
  private lastVy = 0
  private lastPose?: RunnerPose
  private lastYaw = 0
  private fallSeconds = 0
  private gravity = -28
  private dead = false

  static async load(compact = false): Promise<Runner> {
    const path = resource(compact ? 'hero/rumi-mobile.glb' : 'hero/rumi.glb')
    const gltf = await new GLTFLoader().loadAsync(path)
    return new Runner({ scene: gltf.scene, clip: gltf.animations[0], users: 0 }, false)
  }

  private constructor(source: Source, ghost: boolean) {
    source.users++
    this.source = source
    const model = clone(source.scene)
    const b = this.body = new Rig(model)
    const skin = this.skin = model.getObjectByProperty('isSkinnedMesh', true) as SkinnedMesh
    this.face = skin.morphTargetInfluences!
    this.ground = new GroundSupport(skin, b)
    this.look = dress(skin, ghost)
    this.ascent = new Ascent(source.clip, b)
    this.leftFoot = socket(b.left.leg.end, 'Left sole', 0, -.149, .048)
    this.rightFoot = socket(b.right.leg.end, 'Right sole', 0, -.148, .048)
    this.leftHand = socket(b.left.arm.end, 'Left palm', .091, -.024, .004)
    this.rightHand = socket(b.right.arm.end, 'Right palm', -.072, -.024, .004)
    this.braidTip = b.braid[5].node
    this.chest = b.spine[2].node
    this.head = b.head.node
    this.gaze = socket(b.head,'Line of sight',0,0,.24)
    this.waist = socket(b.hips,'Competition belt',0,.052,0)
    this.waist.quaternion.copy(b.hips.bind).invert()
    this.waist.rotateY(Math.PI)
    this.prior = new PoseSnapshot(b)
    this.inFlight = new PoseSnapshot(b)
    this.root.name = ghost ? 'Personal best' : 'Rumi'
    model.rotation.y = Math.PI
    this.root.add(model)
  }

  /** Share only immutable geometry, maps and baked animation channels.
   * Each runner has its own joints, motion history and material. */
  ghost() {
    if (this.dead) throw new Error('Cannot clone a disposed runner')
    return new Runner(this.source, true)
  }

  private localGrip(grip?: Grip) {
    if (!grip) return null
    const point = v(grip.x, grip.y, grip.z).applyMatrix4(this.inverse)
    point.x *= -1
    point.z *= -1
    return point
  }

  private enter(p: RunnerPose) {
    this.crossfade = p.belay!==undefined ? 0 : p.missed ? .142 : p.exit || p.ropeExit||p.peelFrom ? 0 : handoff(this.current, p.action)
    if (p.action === 'slide') {
      const progress = this.rising ? clamp((GLIDE.up - this.slideClock) / (GLIDE.up - .015)) : 0
      this.slideClock = progress > 0 ? .012 + (GLIDE.down - .012) * progress : 0
      if(this.current==='lift')this.slideClock=.067
    }
    this.rising = this.current === 'slide' && strideAction(p.action)
    if (this.rising) {
      const progress = clamp((this.slideClock - .012) / (GLIDE.down - .012))
      this.slideClock = progress >= 1 ? 0 : GLIDE.up - (GLIDE.up - .015) * progress
      if (progress < 1) this.crossfade = .111
    }
    this.missed = !!p.missed
    this.fallSeconds = 0
    if (p.action === 'jump' || p.action === 'kick' || p.action === 'dash') {
      this.takeoff = holdAction(this.current) || this.current === 'rope' || this.current==='brachiate' ? 'swing'
        : this.current === 'ledge' ? p.reach!=='ledge'?'drop':p.catchSide===p.side?'edge':'turn' : 'step'
      this.release = p.swing ?? 0
    }
    this.elapsed = 0
    if (this.crossfade > 0) this.prior.capture()
    if (!flightAction(this.current) && (flightAction(p.action) || p.action === 'vault')) {
      this.lead = p.ropeExit?-p.ropeExit.side:p.reach === 'post' ? p.catchSide ?? 1 :
        this.current === 'poise' ? -this.lead :
        p.action === 'kick' ? Math.sign(p.side || 1) : this.gait < .5 ? -1 : 1
    }
    if (p.action === 'land') this.gait = this.lead > 0 ? .9275 : .4275
    // Keep alternating from the foot that actually landed, including a
    // shortened recovery off a mantle and frames that straddle touchdown.
    if (this.current === 'land' && strideAction(p.action)) this.aligning = true
    this.current = p.action
  }

  /** Unwrap the hands in the moving handle's frame before throwing them
   * into the next reach. The shoulders travel under the handle first. */
  private letGo(p: RunnerPose) {
    const b=this.body, g=p.exit
    if (!g || p.time>=(g.bar?.196:.182)) return
    this.inFlight.capture()
    const swingPose:RunnerPose={...p,action:'hang',swing:g.angle,time:g.loaded,phase:g.phase,tuck:g.tuck}
    const y=1.76*Math.cos(g.angle),z=.07-1.76*Math.sin(g.angle)
    const open=step(0,g.bar?.036:.042,p.time)
    const dip=(g.bar?.103:.083)*step(.01,.064,p.time)
    const recover=step(.093,.172,p.time)
    const retreat=clamp(g.y-this.root.position.y-y,g.bar?-.252:-.13,.14)
    const retract=g.bar?(.232+.036*step(.085,.213,-retreat))*step(.022,.073,p.time):.27*step(.014,.062,p.time)
    const arm=(retreat-retract+dip)*(1-.68*recover)
    const gap=this.root.position.z-g.z-z
    const give=.152*Math.max(-.34,gap)
    const d=gap-give
    const pull=g.bar?.072*step(.006,.029,p.time):.026*step(.009,.032,p.time)*(1-step(.18,.67,g.angle))
    const throwArm=g.bar?.197*step(.042,.109,p.time):.153*step(.036,.086,p.time)
    const behind=(d>-.16?d:-.16-.11*(1-Math.exp((d+.16)/.11)))-pull+throwArm+.143*recover
    swing(b,swingPose,v(g.width,y,z),v(-g.width,y,z),open,v(0,arm,behind))
    const turn=ry(-this.root.rotation.y / DEG)
    const hip=b.hips.node
    hip.position.x+=this.root.position.x-g.x
    hip.position.y-=dip
    hip.position.z+=give
    hip.position.applyQuaternion(turn);hip.quaternion.premultiply(turn)
    this.braid.update(b,p,0,this.clock)
    this.inFlight.blend(g.bar?step(.066,.196,p.time):step(.047,.182,p.time))
  }

  private castOff(p:RunnerPose){
    const b=this.body,g=p.ropeExit!
    if(p.time>=.273)return
    this.inFlight.capture()
    const brace:RunnerPose={...p,action:'rope',phase:g.phase}
    traverse(b,brace,null,null,step(0,.056,p.time))
    this.braid.update(b,p,0,this.clock)
    this.inFlight.blend(step(.066,.273,p.time))
  }

  /** Move into the receiving posture during the free-flight arc. At the
   * catch itself the loaded IK owns every finger, starting on frame one.
   * The angle determines the shoulder line and where the feet trail. */
  private approach(p: RunnerPose) {
    const b = this.body
    const u = airTime(p)
    const grasp = p.reach === 'bar' || p.reach === 'rope'||p.reach==='stair'||p.reach==='board'
    const transfer = p.reach==='chimney'?step(.271,.846,u):this.takeoff==='turn'?step(.52,.973,u):p.reach ? step(grasp ? .293 : .365, grasp ? .935 : 1, u)
      : step(this.takeoff === 'swing' ? .53 : .76, 1, u)
    if (transfer <= 0) return
    this.inFlight.capture()
    const open = 1 - step(.858, .997, u)
    const pose: RunnerPose = { ...p, time: 0, phase: 0 }
    if (p.reach === 'mantle') {
      // Take the final reach from the same stunt as the loaded pull-up.
      const t = 2.62 - (1 - u) * .44
      this.ascent.sample(b, this.face, t, climbPath((t - 1.10) / 4.10))
    } else {
      // Hand over the last part of the free arc to the loaded posture.
      // Translate the receiving *frame*, so the shoulders follow a smooth
      // deceleration. Driving a fully extended wrist farther forward instead
      // makes the IK drag the whole ribcage through the bar in a single tick.
      const snap = step(.525, .957, u) * step(.425, .924, u)
      const remaining = p.action === 'fall' && p.phase > .01
        ? (this.fallSeconds || p.time / p.phase) * (1 - p.phase) : 0
      const gap = p.arrival ? this.root.position.z - p.arrival.z : p.speed * remaining
      const forward = gap * snap
      const rise = (p.arrival ? p.arrival.y-this.root.position.y :
        (p.vy + .5 * this.gravity * remaining) * remaining) * snap
      switch (p.reach) {
        case 'bar': {
          pose.action = 'hang'
          pose.swing = p.catchAngle ?? -.7156
          const angle = Math.abs(pose.swing)
          const span = p.catchWidth??(angle < .05 ? .205 : angle < .62 ? .265 : .195)
          const y = 1.76 * Math.cos(pose.swing)
          const z = .07 - 1.76 * Math.sin(pose.swing)
          const distance = Math.max(0, gap - forward)
          swing(b, pose, v(span, y, z), v(-span, y, z), Math.max(open, step(.001, .175, distance)))
          b.hips.node.position.add(v(0, rise, forward))
          break
        }
        case 'stair': case 'board':
          pose.action='brachiate';pose.side=p.catchSide??1
          pose.flightOfSteps=p.reach==='board'?0:pose.side
          // Approach the ends of the long rails from outside, then
          // close around them once the fingertips have cleared the caps.
          underhand(b,pose,null,null,Math.max(open,step(.001,.158,gap-forward)),0,.045*bell(.398,.615,.732,.893,u))
          b.hips.node.position.add(v(0,rise,forward))
          break
        case 'tank':
          pose.action='barrel'
          barrel(b,pose)
          break
        case 'ledge':
          pose.action = 'ledge'
          pose.side = p.catchSide ?? 1
          traverse(b, pose, null, null, open)
          break
        case 'rope': {
          pose.action = 'rope'
          const g = ropeGrips(0)
          // Approach from either side. Wait for the wrists to pass the
          // rope axis before closing the fingertips around its far face.
          const spread = .064 * step(.001, .244, gap - forward) * snap
          const loosen = Math.max(open, step(.04, .52, gap))
          traverse(b, pose, v(spread, g.left, .205),
            v(-spread, g.right, .205), loosen)
          b.hips.node.position.add(v(0, rise, forward))
          break
        }
        case 'spider':
          spider(b, pose, 1 - step(.90, 1, u))
          break
        case 'chimney':
          chimney(b,pose,1-step(.86,1,u))
          break
        case 'post':
          pose.action = 'poise'
          pose.side = p.catchSide ?? 1
          poise(b, pose, this.clock)
          break
        case 'wall':
          pose.side = p.catchSide ?? -p.side
          wallRun(b, pose, 0)
          break
        default:
          pose.action = 'land'
          sprint(b, pose, this.lead > 0 ? .9275 : .4275, this.clock)
      }
      this.braid.update(b, p, 0, this.clock)
      if (p.reach) {
        const yaw = p.reach === 'ledge' ? -(p.catchSide||1)*Math.PI*.5 : 0
        const align = ry((yaw - this.root.rotation.y) / DEG * step(.71, .97, u))
        b.hips.node.position.applyQuaternion(align)
        b.hips.node.quaternion.premultiply(align)
      }
    }
    this.inFlight.blend(1 - transfer)
  }

  /** Match each step to a drum crest. Use the closer of the two alternating
   * rows and ease in over part of a stride instead of switching legs. */
  private stride(p: RunnerPose, dt: number) {
    const active = p.rollers !== undefined||p.bridge!==undefined
    const distance = p.rollers ?? 0
    const slope = 1 - step(5.15, 6.95, distance) - step(10.65, 12.45, distance)
    const target = p.bridge!==undefined ? (p.bridge-BALL.first)/(BALL.pitch*2) :
      active ? (distance - .534 + .16 * slope) / 4.4 : p.phase * .5
    if (active !== this.rollerRow) {
      this.rollerRow = active
      this.aligning = true
      this.oddDrums = p.rollers!==undefined ? Math.round((this.gait - target) * 4) % 2 * .25 : 0
    }
    const beat = target + this.oddDrums
    const advance = dt * p.speed / (p.bridge!==undefined?2*BALL.pitch:active ? 4.4 : runningStride(p.speed))
    const predicted = this.gait + advance
    const error = beat + .5 * Math.round((predicted - beat) * 2) - predicted
    if (Math.abs(error) < .003 || dt === 0) this.aligning = false
    const phase = predicted + (this.aligning ? clamp(error, -.39 * advance, .47 * advance) : error)
    this.gait = phase - Math.floor(phase)
  }

  /** Clear all path-dependent state before a new tape starts. The first
   * pose initializes the braid springs and the support plane. */
  rewind(){
    this.current=this.lastPose=undefined
    this.gait=this.oddDrums=this.elapsed=this.slideClock=this.lastYaw=this.clock=0
    this.lead=1;this.takeoff='step';this.release=this.crossfade=0
    this.rising=this.missed=this.rollerRow=this.aligning=false
    this.lastTime=this.lastPhase=this.lastVy=this.fallSeconds=0
    this.gravity=-28
  }

  /** Set root position and heading first. A dt of zero samples immediately,
   * for an exact reset, a deterministic replay seek or a paused portrait. */
  update(dt: number, p: RunnerPose, clock?:number, history=false) {
    const b = this.body, action = p.action
    if (this.dead) return
    dt = clamp(dt, 0, .1)
    const moved = this.root.position.distanceToSquared(this.lastRoot)
    this.look.flow.value = clamp(p.flow)
    if (dt === 0 && p === this.lastPose && action === this.current && p.time === this.lastTime &&
      p.phase === this.lastPhase && moved < 1e-10 && this.lastYaw === this.root.rotation.y &&
      this.missed === !!p.missed) {
      this.root.updateMatrixWorld(true)
      return
    }
    if (moved > 9 || (this.missed && !p.missed)) {
      this.current = undefined
      this.takeoff = 'step'
      this.rising = this.rollerRow = this.aligning = false
      this.oddDrums = this.gait = this.slideClock = 0
    }
    const seek = dt === 0 || !this.current
    this.lastPose = p
    const yaw=this.root.rotation.y
    const turn=yaw-this.lastYaw,delta=this.root.position
    const lateral=seek?0:clamp(((delta.x-this.lastRoot.x)*Math.cos(yaw)-
      (delta.z-this.lastRoot.z)*Math.sin(yaw))/dt,-6.5,6.5)
    const angular=seek?0:clamp(Math.atan2(Math.sin(turn),Math.cos(turn))/dt,-10.7,10.7)
    this.lastYaw = this.root.rotation.y
    this.lastRoot.copy(this.root.position)
    this.clock = clock ?? (seek ? p.time : this.clock + dt)
    beginPose()
    this.face[3]=0
    this.glow=this.look.star.value.w=0
    const barrelLaunch=action==='jump'&&this.current==='barrel'
    const entering = action !== this.current || this.missed !== !!p.missed
    if (entering) this.enter(p)
    else if (action === 'fall' && p.phase > this.lastPhase && p.time > this.lastTime) {
      // Use simulation deltas so interpolation still works at a rendering
      // cadence different from the fixed controller tick.
      this.fallSeconds = (p.time - this.lastTime) / (p.phase - this.lastPhase)
      this.gravity = clamp((p.vy - this.lastVy) / (p.time - this.lastTime), -70, 0)
    }
    this.lastTime = p.time
    this.lastPhase = p.phase
    this.lastVy = p.vy
    this.elapsed += dt
    if(barrelLaunch)this.elapsed=p.time
    // At a fingertip release the contact belongs to the exact launch
    // tick. Advancing by a complete display frame before the support
    // begins to move can drag curled fingers through the edge.
    if(entering&&action==='jump'&&(this.takeoff==='edge'||this.takeoff==='turn'||this.takeoff==='drop')){
      this.elapsed=p.time
    }
    // A direct seek has no preceding recovery, even when the previous
    // sampled pose happened to be a slide.
    if (dt === 0) this.rising = false
    if (action === 'slide') {
      this.slideClock = Math.min(GLIDE.down, dt === 0 ? p.time : this.slideClock + dt)
    } else if (this.rising) this.slideClock += dt
    // Rotate a world grade into this runner's bind axes. The feet react
    // immediately but the pelvis rolls over changes in slope more slowly.
    const bank = p.bank || 0, d = p.rollers
    const slope = d === undefined ? p.slope : .355 * (step(0, .78, d) * (1 - step(5.35, 6.65, d))
      - step(10.95, 12.25, d) * (1 - step(16.68, 17.58, d)))
    const cs = Math.cos(this.root.rotation.y), sn = Math.sin(this.root.rotation.y)
    const plane = v(bank * cs + slope * sn, 1, bank * sn - slope * cs)
    const surface = q().setFromUnitVectors(v(0, 1, 0), v().copy(plane).normalize())
    this.incline.slerp(surface, seek ? 1 : 1 - Math.exp(-dt * 22))
    if (strideAction(action)) {
      this.stride(p, dt)
    } else if (action === 'land' && !entering) {
      this.gait = (this.gait + dt * p.speed / Math.max(2.9, 2.6 + p.speed * .132)) % 1
    }

    // Keep alternating feet and the full braid history while fast
    // forwarding. Only the recent transition needs a skinned pose.
    if(history){
      this.crossfade=0
      this.braid.update(b,p,dt,this.clock,seek,angular,lateral,true)
      return
    }
    if (action === 'climb' || action === 'mantle') {
      const u = action === 'mantle' ? mantlePhase(p.phase) : p.phase
      this.ascent.sample(b, this.face, climbTime(u), climbPath(u))
    } else if (action === 'buzzer' || action === 'finish') {
      const u = action === 'finish' ? 1 : p.phase
      this.ascent.sample(b, this.face, 5.2 + BUZZER.duration * u, buzzerPath(u))
      if(action==='finish'){
        celebrate(b,this.face,p.time,this.heart)
        this.heart.applyQuaternion(this.root.quaternion).add(this.root.position)
        const {x,y,z}=this.heart
        this.glow=step(1.028,1.245,p.time)*(.21+.025*Math.cos(4.6*p.time)+.67*bell(1.04,1.28,1.39,1.96,p.time))
        this.look.star.value.set(x,y,z,this.glow*.48)
      }
    } else {
      switch (action) {
        case 'idle':
          ready(b, this.clock, p, surface)
          break
        case 'poise':
          poise(b, p, this.clock)
          break
        case 'barrel':
          barrel(b,p)
          break
        case 'run': case 'balance': case 'land':
          sprint(b, p, this.gait, this.clock, surface, this.incline)
          if (this.rising && this.slideClock < GLIDE.release) {
            this.inFlight.capture()
            slide(b, p, this.clock, surface, this.slideClock, true)
            this.inFlight.blend(step(.112, GLIDE.release, this.slideClock))
          }
          break
        case 'jump': case 'fall': case 'kick': case 'dash':
          if (p.wallRebound!==undefined) {
            const t=p.wallRebound
            wallRecovery(b,t)
            if(t<-.04){
              this.inFlight.capture()
              miss(b,p,this.lead)
              this.inFlight.blend(step(-.324,-.04,t))
            }
          }
          else if(p.belay!==undefined)harness(b,p.belay)
          else if (p.missed) miss(b, p, this.lead)
          else if (p.shaftExit) chimney(b,p,0,step(0,.334,airTime(p)))
          else if (this.takeoff === 'turn') turnJump(b, airTime(p), p.side)
          else if (this.takeoff === 'edge') lateralLeap(b, airTime(p))
          else if (this.takeoff === 'drop') {
            const u=airTime(p)
            flight(b,p,this.lead,this.clock)
            if(u<.52){
              this.inFlight.capture()
              lateralLeap(b,u)
              this.inFlight.blend(step(.142,.52,u))
            }
          }
          else if (this.takeoff === 'swing') lache(b, airTime(p), this.release, this.lead)
          else flight(b, p, this.lead, this.clock)
          break
        case 'slide':
          slide(b, p, this.clock, surface, this.slideClock)
          break
        case 'vault':
          hurdle(b, p, this.lead)
          break
        case 'wall':
          wallRun(b, p, p.phase)
          break
        case 'spider':
          spider(b, p)
          break
        case 'chimney':
          chimney(b,p)
          break
        case 'hang': case 'salmon': case 'grapple': case 'ledge': case 'rope': case 'brachiate': case 'lift': {
          this.root.updateWorldMatrix(true, false)
          this.inverse.copy(this.root.matrixWorld).invert()
          const left = this.localGrip(p.grips?.left), right = this.localGrip(p.grips?.right)
          if (action==='lift'){
            wallLift(b,p,left,right)
            if((p.peel||0)>.37){
              this.inFlight.capture()
              slide(b,p,this.clock,surface,.067)
              this.inFlight.blend(1-step(.37,1,p.peel||0))
            }
          }
          else if(action==='brachiate')underhand(b,p,left,right)
          else if (action === 'ledge' || action === 'rope') traverse(b, p, left, right)
          else swing(b, p, left, right)
          break
        }
      }
      this.braid.update(b, p, dt, this.clock, seek, angular, lateral)
      if (p.exit && (action==='jump'||p.belay!==undefined)) this.letGo(p)
      if (p.ropeExit && (action==='jump'||p.belay!==undefined)) this.castOff(p)
      if(p.peelFrom&&action==='jump'&&p.time<.216){
        this.inFlight.capture()
        this.root.updateWorldMatrix(true,false)
        this.inverse.copy(this.root.matrixWorld).invert()
        const old=p.peelFrom
        // Track the real grip until the fingers have uncurled. Then sweep the
        // wrists to the outside of each shoulder before starting the next reach.
        const wrist=(at:typeof old.grips.left,side:number)=>{
          const point=this.localGrip(at)
          if(!point)return null
          if(point.z<-.131)point.z=-.131-.068*(1-Math.exp((point.z+.131)/.068))
          point.y=Math.max(point.y,1.513)
          return point.lerp(v(side*.314,1.731,.101),step(.054,.151,p.time))
        }
        underhand(b,{...p,action:'brachiate',time:old.age,phase:old.phase,side:old.side,flightOfSteps:old.direction,railLean:old.lean,railPitch:old.pitch},
          wrist(old.grips.left,1),wrist(old.grips.right,-1),step(0,.039,p.time),.665*step(.024,.092,p.time))
        this.inFlight.blend(step(.066,.216,p.time))
      }
      if (p.wallSlip!==undefined&&p.time<.218){
        this.inFlight.capture()
        chimney(b,{...p,action:'chimney',phase:p.wallSlip},0,step(0,.107,p.time))
        this.braid.update(b,p,0,this.clock)
        this.inFlight.blend(step(.055,.218,p.time))
      }
      if (flightAction(action) && !p.missed) this.approach(p)
      const t = (this.clock + 1.36) % 7.12
      this.face[0] = action === 'idle' ? .19 : .71
      this.face[1] = action === 'idle' ? .20 : 0
      this.face[2] = .045 + .86 * (bell(1.96, 2.03, 2.06, 2.15, t) + bell(5.34, 5.41, 5.44, 5.51, t))
    }
    if (dt === 0) this.crossfade = 0
    const mixing = this.elapsed < this.crossfade
    if (mixing) {
      const retained = 1 - step(0, this.crossfade, this.elapsed)
      this.prior.blend(retained)
    }
    if (p.grounded && (mixing || (this.rising && this.slideClock < GLIDE.release) ||
      slope || bank || p.rollers !== undefined || p.wallRebound!==undefined || action === 'poise'||action==='barrel'||action==='lift')) {
      this.ground.correct(b, plane, p.rollers, this.root.rotation.y,p.barrel)
    }
    this.root.updateMatrixWorld(true)
  }

  dispose() {
    if (this.dead) return
    this.dead = true
    this.root.removeFromParent()
    this.skin.skeleton.dispose()
    this.look.material.dispose()
    const source = this.source
    if (--source.users > 0) return
    source.scene.traverse(o => {
      if (!(o as SkinnedMesh).isSkinnedMesh) return
      const mesh = o as SkinnedMesh
      mesh.geometry.dispose()
      mesh.skeleton.dispose()
      const mat = mesh.material as MeshStandardMaterial
      const textures = new Set(Object.values(mat).filter(value => value instanceof Texture))
      for (const t of textures) t.dispose()
      mat.dispose()
    })
  }
}
