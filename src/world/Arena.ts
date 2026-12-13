import * as T from 'three/webgpu'
import { Finishes } from './Finishes'
import { Lights, skyline } from './Sky'
import { city } from './District'
import { rift } from './Rift'
import { pool } from './Water'
import { disposeGeometry } from './Kit'
import { makeStands } from './Stands'
import { equipment } from './Equipment'
import { climbingRope } from './ClimbingRope'
import { belayLine } from './BelayLine'
import type { Course } from '../run/courses'
import type { Run, Signal } from '../run/Run'
import { Runner } from '../hero/Runner'
import { Optics, compactTextures, type Quality, type Shot } from '../render/Optics'
import { Broadcast, type CameraMode } from '../render/Broadcast'
import { Telecast,type ReplayCamera } from '../render/Telecast'
import { beams } from '../fx/ShowLights'
import { ContactFx } from '../fx/ContactFx'
import { Ribbons } from '../fx/Ribbons'
import { airstream } from '../fx/Airstream'
import { Foil } from '../fx/Foil'
import { BUZZER } from '../hero/climb'
import { tempo } from '../audio/Score'
import { PhotoCamera } from '../render/PhotoCamera'
import { prints } from './MetroArt'
import { expressTrain } from './ExpressTrain'

async function courseSet(f:Finishes,c:Course) {
  const root=new T.Group()
  root.name=c.name
  const scenery=Promise.all([makeStands(f,c,root),skyline(f,c,root)])
  city(f,c,root)
  const citadel=c.site===2?rift(f,c,root):undefined
  const labels=c.site===3?prints():undefined
  const gear=equipment(f,c,root,labels?.sheet)
  const service=labels?expressTrain(f,c,root,labels.sheet):undefined
  const rope=climbingRope(c,root)
  const line=c.vertical?belayLine(f,root):undefined
  const [stands,sky]=await scenery
  const water=pool(f,c,root,sky.reflection)
  const lights=beams(f,c,root)
  const compact=f.optics.hardware.mobile||f.optics.hardware.low
  const contacts=new ContactFx(root,compact),foils=new Foil(root,c,compact)
  const ribbons=new Ribbons(root,f.optics),mist=airstream(root,f.optics)
  return {
    c,root,screens:stands.screens,
    reset(){contacts.reset();ribbons.reset();mist.reset();stands.screens?.reset()},
    signal(event:Signal){
      contacts.signal(event)
      if(event.type==='respawn'){ribbons.reset();mist.reset()}
    },
    frame(s:number){sky.update(f.optics.camera);stands.update(s)},
    update(r:Run,hero:Runner,reduced:boolean){
      f.sealAge.value=r.reached?reduced||r.status==='done'?3:Math.max(0,r.stageTime-BUZZER.hit):-1
      f.route.update(r,reduced)
      this.frame(r.s);water.update(r);gear(r);rope?.update(r)
      line?.update(r,hero,reduced)
      service?.(r)
      lights.update(reduced)
      contacts.update(r,hero,f.optics.camera,reduced)
      ribbons.update(r,hero,reduced)
      mist.update(r,reduced)
      foils.update(r,reduced,f.optics.camera,hero.head)
    },
    dispose(){
      root.removeFromParent()
      disposeGeometry(root)
      root.clear()
      stands.dispose();sky.dispose();water.dispose();labels?.dispose()
      citadel?.dispose();rope?.dispose();line?.dispose()
      lights.dispose();contacts.dispose();foils.dispose();ribbons.dispose();mist.dispose()
    }
  }
}

function pose(hero:Runner,r:Run,dt:number,history=false){
  hero.root.position.set(r.x,r.y,-r.s)
  hero.root.rotation.set(0,r.yaw,0)
  hero.update(dt,r.pose,r.status==='ready'?r.pose.time:r.clock,history)
}

export class Arena {
  readonly lights:Lights
  readonly rig:Broadcast
  readonly director=new Telecast()
  /** The live mix supplies its audible playhead. Replays use race time
   * so that a paused frame, scrubbed shot or slow pass stays stable. */
  musicBeat?:number
  private lastLens?:Shot
  private lastAthlete?:Run
  private venue?:Awaited<ReturnType<typeof courseSet>>
  private phantom?:Runner
  private constructor(readonly gfx:Optics,readonly f:Finishes,readonly hero:Runner) {
    this.rig=new Broadcast(gfx.camera)
    this.lights=new Lights(f)
    gfx.scene.add(hero.root)
  }
  static async load(canvas:HTMLCanvasElement,q:Quality,fallback=false) {
    const [gfx,hero]=await Promise.all([Optics.create(canvas,q,fallback),Runner.load(compactTextures(q))])
    const materials=await Finishes.load(gfx)
    return new Arena(gfx,materials,hero)
  }
  async setCourse(c:Course) {
    this.reset()
    if(this.venue?.c===c)return
    this.venue?.dispose()
    this.venue=await courseSet(this.f,c)
    this.gfx.scene.add(this.venue.root)
    this.gfx.resize()
  }
  reset(){
    this.musicBeat=this.lastLens=this.lastAthlete=undefined
    this.rig.reset();this.director.reset();this.venue?.reset();this.hero.rewind();this.phantom?.rewind()
  }
  history(r:Run,dt:number){pose(this.hero,r,dt,true)}
  photo(){
    return this.lastLens&&this.lastAthlete?new PhotoCamera(this,this.lastAthlete,this.lastLens):undefined
  }
  signal(event:Signal) {this.rig.signal(event);this.venue?.signal(event)}
  animate(r:Run,dt:number,mode:ReplayCamera,reduced=false,ghost?:Run,countdown=0) {
    const gfx=this.gfx
    const lens=this.rig.update(r,dt,mode==='director'?'broadcast':mode,reduced,countdown)
    gfx.beat.value=this.musicBeat??(r.clock-countdown)*tempo(r.course.id)/60
    gfx.show.value=reduced?0:this.rig.softFlash?.28:1
    this.lights.update(r.x,r.y,r.s,r.flow,lens.gold,r.course.site)
    pose(this.hero,r,dt)
    this.hero.chest.getWorldPosition(gfx.focus.subject)
    if(mode==='director'&&!reduced)this.director.place(gfx.camera,gfx.focus.subject,this.hero,r,dt)
    else this.director.reset()
    this.hero.leftFoot.getWorldPosition(this.f.left.value)
    this.hero.rightFoot.getWorldPosition(this.f.right.value)
    this.f.root.value.set(r.x,r.y+.032,-r.s)
    this.venue!.update(r,this.hero,reduced)
    if(ghost&&!r.isFinish&&!ghost.hasEnded){
      if(!this.phantom){
        this.phantom=this.hero.ghost()
        gfx.scene.add(this.phantom.root)
      }
      this.phantom.root.visible=Math.abs(ghost.s-r.s)>.55||Math.abs(ghost.x-r.x)>.52||Math.abs(ghost.y-r.y)>.45
      pose(this.phantom,ghost,dt)
    } else if(this.phantom)this.phantom.root.visible=false
    this.lastLens=lens;this.lastAthlete=r
    return lens
  }
  paint(r:Run,lens:Shot,adjusted=false,hud=false) {
    if(this.gfx.lost)return
    this.gfx.renderer.info.reset()
    if(adjusted)this.venue?.frame(r.s)
    this.venue?.screens?.draw(r,this.hero)
    this.gfx.draw(r.clock,lens,hud)
  }
  draw(r:Run,dt:number,mode:ReplayCamera,reduced=false,ghost?:Run,countdown=0,hud=false) {
    this.paint(r,this.animate(r,dt,mode,reduced,ghost,countdown),false,hud)
  }
  /** A broadcast coda after the judged tape stops. The race and every
   * score stay on their final tick. Time advances only for the show. */
  podium(r:Run,time:number,dt:number,mode:CameraMode,reduced=false) {
    const show:Run=Object.create(r)
    show.pose={...r.pose,action:'finish',phase:1,time}
    show.stageTime=BUZZER.duration+time
    show.clock=r.clock+time
    this.musicBeat=undefined
    this.draw(show,dt,mode,reduced)
  }
  dispose(){
    this.venue?.dispose();this.hero.dispose();this.phantom?.dispose();this.lights.dispose()
    this.f.dispose();this.gfx.dispose()
  }
}
