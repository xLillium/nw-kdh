import * as T from 'three/webgpu'
import { BUZZER } from '../hero/climb'
import type { Runner } from '../hero/Runner'
import type { Run,Signal } from '../run/Run'
import { clamp } from '../run/courses'
import { GLIDER_TRACK, GLIDER_AXLE, GLIDER_WHEEL } from '../run/glider'
import { createSeededRandom } from '../utils/random'
import { surface } from '../world/Art'
import { P,TAU } from '../world/Kit'

function sprite(){
  return surface(96,96,g=>{
    g.translate(48,48)
    const grad=g.createRadialGradient(0,0,0,0,0,47)
    grad.addColorStop(0,'#ffffffff')
    grad.addColorStop(.125,'#fffffffb')
    grad.addColorStop(.25,'#ffffff83')
    grad.addColorStop(.54,'#ffffff1d')
    grad.addColorStop(1,'#ffffff00')
    g.fillStyle=grad;g.fillRect(-48,-48,96,96)
  },false)
}
function ripple(){
  return surface(256,256,g=>{
    const seed=createSeededRandom(321)
    g.translate(128,128)
    for(let i=0;i<78;i++){
      const a=seed()*TAU
      g.strokeStyle='rgba(255,255,255,'+(.06+seed()*.51)+')'
      g.lineWidth=1+seed()*3
      g.beginPath()
      g.ellipse(0,0,108-i%6*4,111-i%6*4,a,0,.24+seed()*.84)
      g.stroke()
    }
  })
}
const hot=[0xfff9d1,0xff950b,0xffdd52,0xffcc66,0xffe991,0xffb016]
const cool=[0x3cd9ff,0xd1ffff,0xc0adff,0x2a97ff,0xe0ffff]
const vivid=[0xfb39a3,0xfcc1d6,0xc786ff,0x7af8ff,0xffffff]
type Flare={
  start:number,end:number,drag:number,gravity:number,x:number,y:number,z:number,
  vx:number,vy:number,vz:number,width:number,tail:number,power:number,c:T.Color
}
type Halo={x:number,y:number,z:number,t:number,size:number}
const v0=new T.Vector3(),v1=new T.Vector3(),p=new T.Vector3(),size=new T.Vector3()
const q=new T.Quaternion(),plane=new T.Quaternion().setFromAxisAngle(new T.Vector3(1,0,0),-Math.PI/2)
const matrix=new T.Matrix4(),ink=new T.Color(),Z=new T.Vector3(0,0,1)

function pool(parent:T.Group,n:number,name:string,map:T.Texture) {
  const mat=new T.MeshBasicMaterial({map,transparent:true,side:T.DoubleSide,depthWrite:false,blending:T.AdditiveBlending,fog:false})
  mat.name=name
  const mesh=new T.InstancedMesh(new T.PlaneGeometry(1,1),mat,n)
  mesh.name=name;mesh.frustumCulled=false;mesh.visible=false
  mesh.setColorAt(0,new T.Color())
  mesh.instanceColor!.setUsage(T.DynamicDrawUsage);mesh.instanceMatrix.setUsage(T.DynamicDrawUsage)
  mesh.count=0;mesh.renderOrder=3;parent.add(mesh)
  return mesh
}
type Batch=ReturnType<typeof pool>
function present(mesh:Batch,count:number) {
  mesh.count=count;mesh.visible=count!==0
  if(count){mesh.instanceColor!.needsUpdate=true;mesh.instanceMatrix.needsUpdate=true}
}

/** Foot & contact shots read the skinned hand or sole after IK. Emission
 * never feeds back into the controller. Every dot has an analytic lifespan
 * so slow motion and the deterministic playback have consistent trajectories. */
export class ContactFx {
  private bank:Flare[]=[]
  private halos:Halo[]=[]
  private points:Batch
  private circles:Batch
  private seed=createSeededRandom(0x15eed)
  private events:Signal[]=[]
  private count=0
  private nextTime=0
  private spent=0
  private prior=-1
  private time=0
  private lean=false
  private low=false
  constructor(parent:T.Group,small:boolean){
    this.low=small
    const n=small?285:546
    this.points=pool(parent,n,'Raindrops • contact spark',sprite())
    this.circles=pool(parent,12,'Raindrops • ripples',ripple())
    for(let i=0;i<n;i++)this.bank.push({start:0,end:-1,drag:0,gravity:0,x:0,y:0,z:0,
      vx:0,vy:0,vz:0,width:0,tail:0,power:0,c:new T.Color()})
  }
  signal(event:Signal){
    if(event.type==='respawn'){this.reset();return}
    this.events.push(event)
  }
  private add(x:number,y:number,z:number,vx:number,vy:number,vz:number,
    life:number,drag:number,gravity:number,width:number,tail:number,power:number,colour:number){
    const b=this.bank[this.count++%this.bank.length]
    b.start=this.time;b.end=this.time+life;b.drag=drag;b.gravity=gravity
    b.x=x;b.y=y;b.z=z;b.vx=vx;b.vy=vy;b.vz=vz
    b.width=width;b.tail=tail;b.power=power;b.c.set(colour)
  }
  private radial(x:number,y:number,z:number,quantity:number,speed:number,lift:number,palette:number[],
    life:number,gravity:number,strength=1,back=0,width=1) {
    const rnd=this.seed
    const n=Math.max(1,Math.floor(quantity*(this.low?.63:1)*(this.lean?.41:1)))
    for(let i=0;i<n;i++){
      const a=TAU*rnd(),dx=Math.sin(a),dz=Math.cos(a)
      const velocity=speed*(.26+rnd()*.85)
      this.add(x+dx*.034,y+.025,z+dz*.034,dx*velocity,lift*(.15+rnd()*.94),dz*velocity+back,
        life*(.49+rnd()*.63),1.78+rnd(),gravity,
        (.039+rnd()*.052)*width,.026+rnd()*.064,strength*(1.46+rnd()*3.24),palette[(rnd()*palette.length)|0])
    }
  }
  private ring(x:number,y:number,z:number,size:number){
    if(this.halos.length===12)this.halos.shift()
    this.halos.push({x,y,z,t:this.time,size})
  }
  private effects(a:Signal,r:Run,hero:Runner){
    const {x,y,s}=a.at,z=-s,palette=r.flow>.87?hot:vivid
    const rnd=this.seed
    switch(a.type){
      case 'push':case 'sphere':case 'step':case 'land':case 'jump':{
        hero.leftFoot.getWorldPosition(v0);hero.rightFoot.getWorldPosition(v1)
        const foot=v0.y<v1.y?v0:v1
        const grounded=r.status==='ground'
        const fy=grounded?y+.033:foot.y-.089
        const landing=a.type==='land',leap=a.type==='jump'
        if(landing||leap)this.ring(x,y+.047,z,landing?1.52:1.04)
        const power=.55+.47*r.flow
        this.radial(foot.x,fy,foot.z,landing?21:leap?13:5,landing?2.54:.79,landing?1.85:1.45,
          r.flow>.86?hot:leap?vivid:cool,leap?.42:.28,9.3,power,landing?.37:1.45,.84)
        break
      }
      case 'wall':case 'kick':{
        this.radial(x+.47*r.pose.side,y+.45,z,22,1.8,2.1,palette,.48,6.52,.88,.44,1.18);break
      }
      case 'glass':case 'palm':case 'turn':{
        const plant=a.type==='palm'
        for(const hand of [hero.leftHand,hero.rightHand]){
          hand.getWorldPosition(v0)
          this.radial(v0.x,v0.y,v0.z,plant?14:7,plant?1.49:.84,.49,
            plant?[P.white,P.ice,P.gold]:[P.cyan,P.rose],.382,6.8,.66,0,.49)
        }
        break
      }
      case 'padHit':{
        this.radial(x,y+1.37,z,16,2.035,1.14,[P.white,P.rose,P.red],.33,9.1,.68,.78,.72)
        break
      }
      case 'cord':case 'rung':case 'grip':case 'grapple':case 'release':{
        for(const hand of [hero.leftHand,hero.rightHand]) {
          hand.getWorldPosition(v0)
          this.radial(v0.x,v0.y,v0.z,a.type==='release'?7:9,.99,.81,hot,.32,6.36,.74,0,.67)
        }
        break
      }
      case 'dash':case 'golden':case 'rank':{
        const burst=a.type==='golden'
        this.radial(x,y+.16,z,burst?56:13,burst?3.11:1.56,burst?5.63:2.37,burst?hot:palette,
          burst?.89:.48,4.27,1.09,.92,burst?1.53:.84);break
      }
      case 'belay':{
        hero.waist.getWorldPosition(v0)
        this.radial(v0.x,v0.y+.21,v0.z+.195,24,1.12,2.59,[P.white,P.ice,P.cyan],.341,3.8,.78,0,.52)
        break
      }
      case 'splash':{
        const water=r.fallFloor+.038
        this.ring(x,water,z,4.33);this.ring(x,water+.01,z,2.86)
        this.radial(x,water,z,94,5.35,6.43,cool,.81,13,1.28,-r.speed*.23,2.19)
        this.radial(x,water,z,47,3.8,4.22,[P.white,P.ice],.51,13.3,1.46,0,.89)
        break
      }
      case 'buzzer':{
        const base=r.podium
        this.radial(base.x+BUZZER.x,base.y+BUZZER.y,-base.s-BUZZER.s,45,2.69,2.31,hot,.45,10,1.36,.04,1.13)
        break
      }
      case 'checkpoint':{
        for(const d of [-1,1])this.radial(d*2.85,y,z+rnd(),17,1.11,4.66,palette,.68,9,1.41,.4,1.42)
        break
      }
    }
  }
  private continuous(r:Run,hero:Runner){
    const rnd=this.seed
    if(r.status==='hold'&&r.mark?.hold==='glider'&&r.pose.grips?.left){
      const g=r.pose.grips.left
      for(const d of [-1,1]){
        if(this.low&&rnd()>.66)continue
        this.add(r.x+d*GLIDER_TRACK,g.y+GLIDER_AXLE-GLIDER_WHEEL,g.z,
          d*(.33+rnd()*.87),-.93+rnd()*2.2,1.1+rnd()*2.4,
          .12+rnd()*.145,1.512,15,.026+rnd()*.02,.047,.7+rnd()*1.23,rnd()>.44?P.gold:P.white)
      }
    }
    if(r.pose.action==='slide'){
      hero.rightHand.getWorldPosition(v0)
      this.radial(v0.x,r.y+.034,v0.z,4,.86,1.24,r.flow>.8?hot:cool,.248,7.44,.72,2.31,.86)
    }
    if(r.status==='buzzer'&&r.reached&&r.stageTime<2.78){
      const ps=r.podium.s+BUZZER.s
      for(const d of [-1,1]) {
        const n=this.low?4:8
        for(let i=0;i<n;i++){
          const speed=4.4+rnd()*6.74
          const j=rnd()>.42?1:0
          const offset=j===1?2.13:.46
          this.add(r.lane+d*(r.course.id===0?1.927:2.28),r.summitHeight+.29,-ps-offset,
            d*(.08+rnd()*1.84),speed,(rnd()-.5)*2,
            .29+rnd()*.81,.82,13.15,.048+rnd()*.084,.024+rnd()*.058,
            .83+rnd()*3.51,hot[i%hot.length])
        }
      }
    }
  }
  reset(){
    for(const a of this.bank)a.end=-1
    this.events.length=0
    this.points.visible=this.circles.visible=false
    this.halos.length=0
    this.count=this.nextTime=this.spent=0;this.prior=-1
    this.seed=createSeededRandom(0x15eed)
  }
  update(r:Run,hero:Runner,camera:T.PerspectiveCamera,reduced:boolean){
    const time=this.time=r.clock
    if(time<this.prior-.01)this.reset()
    this.prior=time;this.lean=reduced
    for(const a of this.events)this.effects(a,r,hero)
    this.events.length=0
    if(time>this.nextTime){
      this.nextTime=Math.max(this.nextTime+1/(this.low?32:48),time)
      if(!reduced)this.continuous(r,hero)
    }
    const mesh=this.points
    this.spent=0
    // The light lives inside the opening made by the two index fingers
    // and thumbs. Depth testing lets the wrists occlude the rays.
    if(hero.glow>0){
      const {x,y,z}=hero.heart,t=r.pose.time
      const intensity=hero.glow*(reduced?.39:1)
      const turn=.24+.075*Math.sin(t*2.7)
      const star=(w:number,h:number,twist:number,c:number,power:number)=>{
        p.set(x,y,z);size.set(w,h,1)
        q.setFromAxisAngle(Z,twist).premultiply(camera.quaternion)
        mesh.setMatrixAt(this.spent,matrix.compose(p,q,size))
        ink.set(c).multiplyScalar(power*intensity)
        mesh.setColorAt(this.spent++,ink)
      }
      star(.097,.097,0,0xff6214,1.45)
      star(.031,.031,0,0xfffac3,3.8)
      star(.006,.133,turn,0xffd25d,4)
      star(.009,.085,turn+Math.PI*.5,0xffedb5,4)
      star(.003,.051,turn+Math.PI*.22,0xffdf7c,1.8)
      star(.004,.045,turn-Math.PI*.29,0xffea81,1.8)
    }
    const basis=camera.matrixWorld.elements
    for(const b of this.bank){
      if(time>=b.end||time<b.start||this.spent>=this.bank.length)continue
      const t=time-b.start,u=clamp(t/(b.end-b.start))
      const drag=Math.exp(-b.drag*t),d=(1-drag)/b.drag
      const x=b.vx*drag,y=b.vy*drag-b.gravity*t,z=b.vz*drag
      const sx=x*basis[0]+y*basis[1]+z*basis[2],sy=x*basis[4]+y*basis[5]+z*basis[6]
      const w=b.width*(1-u*.58),len=w+Math.hypot(sx,sy)*b.tail
      size.set(w,len,1)
      q.setFromAxisAngle(Z,-Math.atan2(sx,sy)).premultiply(camera.quaternion)
      p.set(b.x+b.vx*d,b.y+b.vy*d-b.gravity*.5*t*t,b.z+b.vz*d)
      matrix.compose(p,q,size)
      mesh.setMatrixAt(this.spent,matrix)
      ink.copy(b.c).multiplyScalar(b.power*(1-u)*(1-u*.69))
      mesh.setColorAt(this.spent++,ink)
    }
    present(mesh,this.spent)
    let n=0
    for(const h of this.halos){
      const large=h.size>2
      const u=(time-h.t)/(large?.86:.33)
      if(u>1||u<0)continue
      const w=h.size*(.34+.66*(1-(1-u)*(1-u)))
      size.set(w,w,1);p.set(h.x,h.y,h.z)
      this.circles.setMatrixAt(n,matrix.compose(p,plane,size))
      this.circles.setColorAt(n++,ink.setHex(large?P.ice:r.flow>.9?P.gold:P.white)
        .multiplyScalar((1-u)*(large?2.13:.72)))
    }
    present(this.circles,n)
  }
  dispose(){
    for(const mesh of [this.points,this.circles]){
      mesh.material.map?.dispose();mesh.material.dispose();mesh.dispose()
    }
  }
}
