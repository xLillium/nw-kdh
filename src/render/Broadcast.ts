import * as T from 'three/webgpu'
import type { Run, Signal } from '../run/Run'
import { RUSH_GATES,clamp,damp,isSwing,mix,smooth } from '../run/courses'
import type { Shot } from './Optics'
import { H } from '../world/Kit'

export type CameraMode='chase'|'broadcast'|'profile'
const cue=(a:number,b:number,x:number)=>smooth((x-a)/(b-a))
const noise=(t:number)=>Math.sin(t*78)*.54+Math.sin(t*107+.32)*.3+Math.sin(t*49-.59)*.16
const strafe=(a:number,b:number,u:number)=>a+Math.atan2(Math.sin(b-a),Math.cos(b-a))*u

/** Camera angles are measured from behind the athlete. The camera follows
 * the support trajectory, leaving the pelvis bounce to the run animation. */
export class Broadcast {
  private focus=new T.Vector3()
  private anchor=new T.Vector3()
  private initialized=false
  private az=0
  private up=0
  private distance=0
  private lead=0
  private lookHeight=0
  private fov=74
  private roll=0
  private punch=0
  private dip=0
  private shock=0
  private flashes=0
  private lastCut=''
  private golden=0
  private lastTime=0
  private aspect=0
  private lastMode?:CameraMode
  dragX=0
  dragY=0
  shakeScale=1
  softFlash=false
  constructor(public camera:T.PerspectiveCamera){}
  reset(){
    this.initialized=false;this.punch=this.dip=this.shock=this.flashes=this.roll=0
    this.golden=0;this.lastCut='';this.dragX=this.dragY=0
  }
  signal(event:Signal) {
    switch(event.type){
      case 'land': this.dip=Math.max(this.dip,.126*event.amount);this.shock+=.19;break
      case 'dash': this.punch=1;this.shock+=.27;break
      case 'kick': this.punch=.73;this.shock+=.21;break
      case 'sphere':this.dip=.074;this.shock+=.148;break
      case 'push':case 'cord':case 'glass':this.dip=.027;this.shock+=.117;break
      case 'belay':this.dip=.119;this.shock=.455;break
      case 'palm':case 'grip': case 'grapple': case 'rung': this.shock+=.213;this.dip=.052;break
      case 'padHit':this.shock=.72;this.dip=.16;break
      case 'checkpoint': this.flashes=.077;break
      case 'golden':this.flashes=.31;break
      case 'buzzer':this.flashes=.49;this.shock=.59;this.punch=.65;break
      case 'splash': this.flashes=.26;this.shock=.56;break
      case 'respawn':this.reset();this.flashes=.31;break
    }
    this.shock=Math.min(.91,this.shock)
  }
  update(r:Run,dt:number,mode:CameraMode,reduced:boolean,countdown=0):Shot {
    const cam=this.camera,portrait=clamp((1.17-cam.aspect)/.67)
    if(dt===0&&(this.lastMode!==mode||Math.abs(this.aspect-cam.aspect)>.001))this.initialized=false
    this.aspect=cam.aspect;this.lastMode=mode
    const p=r.pose,t=r.clock,u=p.phase,e=r.e
    if(t<this.lastTime-.1)this.reset()
    this.lastTime=t
    this.punch*=Math.exp(-dt*5.45)
    this.shock=Math.max(0,this.shock-dt*1.67)
    this.flashes*=Math.exp(-dt*6.9)
    this.dip*=Math.exp(-dt*13.85)
    const glow=r.reached?1:smooth((r.flow-.79)/.21)*.87
    this.golden=this.initialized?damp(this.golden,glow,4,dt):glow
    const fovSpeed=clamp((r.speed-1)/13.6)
    const ahead=clamp(r.speed/9)
    const style=mode==='broadcast',sideCam=mode==='profile'
    let az=(.162+.047*Math.sin(r.s*.076))*(1-.65*portrait),d=2.51+portrait*.575,
      up=1.693+portrait*.37,lead=1.67+ahead*.72-portrait*.43,lh=.612-.23*portrait,roll=0,
      fov=74+(reduced?0:fovSpeed*7.91+this.punch*10.1)+portrait*3
    let x=r.x,y=r.y,s=r.s,aimX=x*.57
    let damping=10.4,follow=17,cut='play'
    const studio=(angle:number,range:number,rise:number,leadDist:number,aimHeight:number,angleOfView:number,weight=1)=>{
      az=strafe(az,angle,weight);d=mix(d,range,weight);up=mix(up,rise,weight)
      lead=mix(lead,leadDist,weight);lh=mix(lh,aimHeight,weight)
      fov=mix(fov,angleOfView,weight)
    }
    const distanceToEdge=e.edge-r.s
    if(e.kind==='steps'||e.kind==='prisms'||e.kind==='drums'||e.kind==='fans'){
      az=.074*(1-portrait);up+=.412;lead+=.072
      // Narrow displays need a little more lateral tracking on the wide
      // traverses, especially when two prism pads part while airborne.
      x*=.77+portrait*.215;aimX=r.x*(.34+portrait*.27)
      follow+=3.39*portrait
      if(e.kind==='prisms')d+=.294*portrait
      if(e.kind==='fans'){
        const intro=1-cue(2.6,10,s)
        az+=.117*intro;up+=.24-.51*intro;lead+=.48*intro
        d+=.22*portrait;fov-=intro*4.38
      }
      if(r.status==='air'){
        const motion=r.flight!
        y=mix(motion.from.y,motion.to.y,clamp(motion.time/motion.duration))+
          .37*Math.sin(Math.PI*clamp(motion.time/motion.duration))
      }
      if(e.kind==='steps'&&r.at===0&&r.s<6) {
        const w=1-smooth(r.s/6)
        az+=.173*w;up-=.384*w;d+=.061*w;fov-=w*7.1
        lead-=.24*w
      }
    }
    if(p.action==='slide') {up-=.58;lh-=.27;roll=.029}
    if(p.action==='vault'){y=e.y+(r.y-e.y)*.33}
    if(sideCam){
      const side=e.kind==='ledge'||e.kind==='dimension'||e.kind==='rope'||e.kind==='double'||e.kind==='ladder'?-1:1
      const emerge=e.kind==='wingnuts'||e.kind==='lanterns'?cue(1.75,8.35,s-e.start):1
      studio(side*1.52,5.25+portrait*.64,1.33,.4,1.09,43+portrait*16,emerge)
      x=r.x;aimX=r.x
    }
    if(e.kind==='rush'){
      for(const gate of RUSH_GATES){
        const distance=r.s-e.edge-gate
        const w=cue(-6.5,-1,distance)*(1-cue(3.63,6.85,distance))
        studio(style?.368:sideCam?.482:-.075,3.12+portrait*.64,.787,.81,.65,68+portrait*7,w)
      }
    }
    if(e.kind==='log') {
      if(!sideCam){az=0;aimX=0;x=r.x*.63}
      roll=-.038*r.lean;up+=.31
    }
    if(e.kind==='hill'){lh+=r.pose.slope*(sideCam?.85:3.2);up+=.42;d+=.3}
    if(e.kind==='bridge'||e.kind==='jumpHang'){
      const after=e.kind==='jumpHang'
      const w=after?1-cue(2.42,7.04,s-e.start):cue(1.94,8.52,s-e.start)
      // Ride down the gap between the twin suspension lines. See the
      // crests ahead of the feet, and the deck past the last ball.
      studio(sideCam?-.142:style?.164:.018,3.33+portrait*.61,2.25+portrait*.52,
        1.99-portrait*.79,.39-.11*portrait,68.25+portrait*11.54,w)
      y=mix(y,e.y+(r.y-e.y)*.425,w)
      x=mix(x,.55*r.x,w);aimX=mix(aimX,.44*r.x,w)
    }
    if(e.kind==='alley'){
      const side=p.action==='wall'?p.side:p.action==='kick'?p.side*.45:0
      const lane=sideCam?cue(1.75,8.35,s-e.start):1
      x=mix(x,r.x*(.47+portrait*.19),lane)
      roll=-side*.168;aimX=mix(aimX,r.x*(.62+portrait*.31),lane)
      studio(-.066*side,3.42,1.94,3.81,.785,sideCam?78+portrait*3:fov,lane)
    }
    if(e.kind==='fishbone'||e.kind==='double'){
      const after=e.kind==='double'
      // Stay outside the last wheel until the dolly as well as the
      // athlete has cleared it. A fast pan through the rotor hides her.
      const w=after?cue(e.start+9.28,e.start+1.642,s):cue(7.58,-2.36,distanceToEdge)
      // Move parallel to the foam. With the second bank rotating the
      // other way the clearest angle is just ahead of her shoulder.
      const bank=after?-1:1-2*cue(10.64,13.41,s-e.edge)
      const offset=sideCam?2.475:style?2.316:2.178
      const behind=bank*(sideCam?1.195:style?1.234:1.345)
      const elevation=sideCam?.396:style?.473:.655
      studio(Math.atan2(offset,behind),Math.hypot(offset,behind),elevation,
        (.699-.46*portrait)*(.802+.198*bank),.943-.164*portrait,66.4+22*portrait,w)
      if(after){
        const recover=portrait*cue(2.33,4.76,s-e.start)*(1-cue(6.4,8.48,s-e.start))
        lead=mix(lead,.42,recover)
        d+=.52*recover
      }
      damping+=8*w
      x=mix(x,.42*r.x,w)
      aimX=mix(aimX,.29*r.x,w)
      y=mix(y,e.y+(after?0:.33)*.611+(r.y-e.y)*.389,w)
    }
    if(e.kind==='tank'){
      const on=cue(6.23,-3.65,distanceToEdge)*(1-cue(e.end-3.1,e.end+.68,s))
      const tilt=r.ride?.progress||0
      studio(sideCam?1.52:style?1.18:.782,3.98+portrait*.36,.943+.341*tilt,
        (.89-.61*portrait),.725,51+portrait*20,on)
      roll=-.056*r.lean;damping+=3.152*on
    }
    if(e.kind==='stairs'||e.kind==='boards'){
      const stairs=e.kind==='stairs'
      const on=cue(7.21,-.84,distanceToEdge)*(1-cue(e.end-2.89,e.end+.62,s))
      const pivot=e.targets[1].s-r.s
      const peak=cue(2.8,.57,pivot)*(1-cue(.08,-2.16,pivot))
      const hold=r.status==='hold'
      const side=sideCam?1.552:style?1.336:1.168
      const clearance=1-cue(1.11,3.86,s-e.edge)
      studio(side+.105*peak,3.114+.172*portrait-.18*peak,
        (stairs?.538:.659)-.13*peak+.584*clearance,.641-.442*portrait,.901,58.8+portrait*21.84,on)
      x=mix(x,r.x*.59,on);aimX=mix(aimX,r.x*.85,on)
      if(hold)y=mix(y,r.mark!.y+r.mark!.rise*(r.ride?.progress||0),.78*on)
      if(!stairs)roll=r.lean*.046
      damping+=2.87*on;follow+=3*on
    }
    if(e.kind==='turnstiles'){
      const on=cue(.384,5.37,s-e.start)*(1-cue(e.end-.31,e.end+.38,s))
      studio(sideCam?.652:style?.562:.256,3.073+.4*portrait,1.077-.355*(p.action==='slide'?1:0),
        1.31-.783*portrait,.674,69+portrait*12,on)
      y=mix(y,e.y+(r.y-e.y)*.276,on)
    }
    if(e.kind==='shutters'&&!r.isFinish){
      const press=r.door!==undefined
      const exit=cue(e.end-5.73,e.end+1,s)
      const approach=cue(e.edge-7.5,e.edge-2,s)
      const crouch=p.action==='slide'?.224:0
      const a=press?(sideCam?1.319:style?1.144:.804):sideCam?.469:.253
      studio(a,press?2.637+.246*portrait:2.277+.37*portrait,press?1.033:.886-crouch,
        press?.154:.87,.963-crouch,press?54+portrait*21:65+portrait*15,approach*(1-exit))
      damping=press?7.34:13.882
    }
    if(e.kind==='pipe'){
      const w=cue(7.148,-.919,distanceToEdge)*(1-cue(e.end-2.463,e.end+.982,s))
      const angle=Math.sin(p.swing??p.catchAngle??0)
      const hot=r.ride?.sample.cue.key==='jump'
      const clearance=1-cue(1.11,3.25,s-e.edge)
      studio(sideCam?1.53:style?1.392:1.247,3.112+.123*portrait+.175*Number(hot),.073+.693*clearance,
        .743-.496*portrait,.929,58+portrait*22,w)
      s-=angle*(.364+portrait*.297)*w
      damping+=4.5*w
    }
    if(e.kind==='glider'){
      const onRail=cue(6.77,-2.4,distanceToEdge)*(1-cue(e.end-3.54,e.end+1,s))
      const glide=cue(1,9.42,s-e.edge)*(1-cue(e.end-10,e.end-3,s))
      const receiving=r.flight&&p.catchAngle?cue(.36,.982,r.flight.time/r.flight.duration):0
      const offset=1.3*Math.sin(mix(p.swing||0,p.catchAngle??0,receiving))
      const angle=sideCam?1.52:style?1.387:1.04+.287*glide
      const give=sideCam?.41:1
      studio(angle,4.21+.314*portrait,.49+.317*glide,
        (1.15-.786*portrait)*give,1.16,54.1+portrait*19.68,onRail)
      s-=offset*mix(.19,.62,portrait)*onRail
      y=mix(y,e.y+.77,.255*onRail)
      roll=-.042*glide
      follow=16.95+portrait*3.86
    }
    if(e.kind==='rings'||e.kind==='lanterns'||e.kind==='bars'||e.kind==='wingnuts'){
      const m=r.mark
      const w=cue(6,-1,distanceToEdge)*(1-cue(e.end-3.1,e.end+1,s))
      const single=e.kind==='rings'||e.kind==='lanterns'
      const bar=e.kind==='bars'
      const angle=sideCam?1.479:style?1.36:single?1.084:bar?1.414:1.226
      const height=bar?.49:e.kind==='wingnuts'?.805:1.018+.12*portrait
      studio(angle,single?4.62:4.08,height,
        (single?.97:.82)*(1-.91*portrait),1,54.1+portrait*21,w)
      aimX=mix(r.x*.73,r.x,portrait)
      // Her feet sweep further than her centre of mass. Frame the shoulder
      // line so a full swing stays legible even on a narrow phone.
      const receiving=r.flight&&!r.flight.carry?p.catchAngle||0:0
      const catchWeight=r.flight&&!r.flight.carry?cue(.36,.982,r.flight.time/r.flight.duration):0
      const offset=1.21*Math.sin(mix(p.swing||0,receiving,catchWeight))
      s-=offset*mix(.17,.69,portrait)*w
      if(m&&isSwing(m)&&r.status==='hold'&&single){
        y=m.y*.35+y*.65
        follow=13.6
      }
    }
    if(!r.course.vertical&&(e.kind==='ladder'||e.kind==='double')){
      const w=cue(5,-1,distanceToEdge)*(1-cue(e.end-2.6,e.end+1,s))
      const high=r.mark?.hold==='ladder'&&r.rung===r.mark.rise
      const exit=high?r.s-r.mark!.s:0
      const tether=high?cue(.03,.81,r.rungProgress)*(1-cue(2.84,4.76,exit)):0
      // Move the lens through the centre of the first frame and keep it
      // between the racks. Do not recoil back through the occupied ladder.
      const between=e.kind==='double'?cue(.67,2.52,r.s-e.targets[0].s)*(1-cue(1.7,4.1,r.s-e.targets[1].s)):0
      const close=Math.max(tether,between)
      // The lens needs to clear the last bar, then climb immediately to
      // reveal the landing instead of tracking the sky for the entire jump.
      const clear=cue(1.17,3.8,exit)
      const underslung=tether*(r.next?.hold==='deck'?1-clear:.45)
      studio((sideCam?-.66:style?-.5:.353)*(1-tether),3.49+portrait*.35-(1.42+.18*portrait)*close,
        1.15-1.58*underslung+.4*clear,.276+.21*tether+.7*clear,1.17,53.42+portrait*14+21*close,w)
      if(r.status==='hold')y-=.14*Math.sin(Math.PI*r.rungProgress)
    }
    if(e.kind==='dimension'){
      const w=cue(6.6,-1.69,distanceToEdge)*(1-cue(e.end-2.58,e.end+1,s))
      const high=cue(5.47,9.96,s-e.edge)*(1-cue(16.21,19.71,s-e.edge))
      const angle=sideCam?-1.534:style?-1.845:-1.188
      const central=style||sideCam?-Math.PI:0
      studio(mix(angle,central,high),3.8-.18*high+.25*portrait,.84-.13*high,
        (.67-.455*portrait)*(1-.89*high),1.043+.014*high,51.3+21*portrait,w)
      x=mix(x,.72*r.x*(1-high),w)
      aimX=mix(aimX,r.x*(1-(.46-.18*portrait)*high),w)
    }
    if(e.kind==='ledge'||e.kind==='spider') {
      const side=e.kind==='ledge'
      const w=cue(4,-1.7,distanceToEdge)*(side?1-cue(e.end-2.63,e.end+1,s):1)
      if(side)studio(sideCam?-1.57:style?-1.768:-1.305,4.06,1.49,.62-portrait*.54,1.04,49.6+portrait*22,w)
      else studio(sideCam?.107:style?-.085:0,2.77+portrait*.92,style?.95:1.23,.79,1.08,58.4+portrait*21,w)
      aimX=r.x
    }
    if(e.kind==='jumpHang'){
      const w=cue(5,-3,distanceToEdge)
      studio(1.05,3.84+portrait*.62,1.86,.52,1.05,54+portrait*18,w)
    }
    if(e.kind==='rope'&&!r.course.vertical){
      const w=cue(5,-2,distanceToEdge)
      const lerp=clamp(r.raised/10.4)
      studio(sideCam?-1.31:style?1.072-.54*lerp:.46+.52*lerp,3.84+portrait*.23,
        1.4+Math.sin(lerp*4.2)*.74,.04,1.22,54+14*portrait,w)
    }
    if(r.course.vertical){
      // The crane travels in the clear central bay. Rise past the top
      // of the glass, then swing to the outside of the bar as the hands
      // reach for the rope. A higher angle reveals the depth below.
      const direction=sideCam?-1:1
      const climb=cue(1.75,8.35,r.y)
      const ladder=cue(8.63,12.41,r.y)
      const topRail=cue(12.58,14.95,r.y)
      const rope=r.at===2?cue(.03,1.52,r.holdTime):0
      const high=cue(16.1,23.14,r.y)
      const exit=cue(1.6,4.87,r.s-r.course.events[2].start)
      const catchup=cue(5.15,-3.36,r.course.events[0].edge-r.s)
      const rear=direction*((style?.118:.06)*Math.sin(r.y*.56)+ladder*.39)
      const twist=mix(rear*(1-topRail),direction*(1.412-.16*high),rope)
      const height=style?2.54:sideCam?.41:1.859
      // The rope is only 2.175 m beyond the ladder. Pass inside the two
      // uprights and underneath the parked bar before swinging the lens
      // around to follow the last hand-over-hand climb in profile.
      const tunnel=topRail*(1-cue(.41,1,rope))
      const radius=mix(3.18+.65*portrait-.57*ladder+.71*high+.21*exit,1.863+.09*portrait,tunnel)
      const field=mix(54.51+17.6*portrait+5.23*ladder-8.61*high,71.5+17*portrait,tunnel)
      aimX=x=r.x
      studio(.108*direction,3.55+.47*portrait,1.21,2.68,1.954,75.2+portrait*7)
      studio(twist,radius,.664+.845*climb-.856*ladder+height*high-.615*exit-.23*tunnel,
        .24+.34*exit,1.174+.11*climb-.174*high-.15*tunnel,field,catchup)
      if(r.at===1&&r.status==='hold')y-=.14*Math.sin(Math.PI*r.rungProgress)
      follow=21;damping=12
    }
    if(e.kind==='wall'&&!r.reached&&r.status!=='buzzer'){
      const w=cue(11.9,1.45,distanceToEdge)
      const direction=r.mega?-1:1
      if(r.course.id===0){
        const split=cue(16.55,12.41,distanceToEdge)
        const centre=split*(1-w)
        studio(.022,3.12+portrait*.34,1.63+portrait*.47,1.53,1.029,72+portrait*14,centre)
        aimX=mix(aimX,r.x-(r.chooseLane?.82:0),split)
        x=mix(x,r.x,split)
      }
      studio(direction*1.14,4.64,1.21,.78,1.08,53+portrait*18,w)
      if(r.status==='climb'){
        const grip=cue(.142,.42,u),vault=cue(.46,.79,u)
        studio(direction*(1.16+.317*grip+.23*vault),4.78-grip*1.12-.29*vault,
          1.18+grip*.36-vault*.26,.545-.416*grip+.1*vault,
          1.077-.16*grip+.11*vault,48.6-grip*7.35+portrait*16)
        damping=12;follow=28;aimX=x
      }
    }

    if(r.status==='buzzer'||r.status==='done'){
      const a=r.status==='done'?3.3:r.stageTime
      cut=a<.76?'strike':'salute'
      aimX=r.lane+.02
      if(a<.76){
        const touch=cue(0,.388,a)*(1-cue(.37,.73,a))
        studio(1.87+.34*cue(0,.76,a),2.72-touch*.48,
          1.45+.096*touch,.32+.1*touch,1.12,35.8-touch*3.8+portrait*19)
      } else {
          const spin=cue(.76,1.934,a),finish=cue(2.18,3.22,a)
          aimX-=portrait*.089*finish
          studio(1.04-.884*spin-.08*finish,3.99-.9*spin-1.273*finish+portrait*.14*finish,
            1.18-.75*spin+.954*finish,.12-.092*finish,.97+.12*spin+.218*finish,
            43+portrait*(5.2+8.8*finish)-9.17*finish)
      }
      damping=15;follow=23
    }
    const result=p.action==='finish'
    const settle=result?cue(0,.698,p.time):0
    if(result){
      aimX=mix(aimX,r.lane,settle)
      const arc=cue(.25,1.42,p.time)
      const tilt=reduced?0:Math.sin(p.time*.91)*.025
      studio(.063+tilt,1.748-.148*arc+portrait*.312,1.396+.047*arc,-.027,1.297-.016*arc,
        33.25-3.1*arc+portrait*22,settle)
      roll=0
    }
    if(countdown>0&&!reduced&&r.status==='ready'&&!r.suspendedStart){
      cut='intro'
      const phase=cue(1.66,.25,countdown)
      studio(2.73*(1-phase)+az*phase,mix(2.48,d,phase),
        mix(1.16,up,phase),mix(0,lead,phase),mix(1.12,lh,phase),mix(39+portrait*12,fov,phase))
      damping=15
    }
    if(r.fallState){up+=.57;fov=Math.min(fov,68.54);roll*=.38}
    const snap=!this.initialized||((cut==='strike'||cut==='salute')&&this.lastCut!==cut)
    this.lastCut=cut
    const lerp=snap?1:1-Math.exp(-dt*damping),a=snap?1:1-Math.exp(-dt*follow)
    if(reduced) {
      this.shock=this.punch=this.dip=roll=0
      this.flashes=Math.min(.09,this.flashes)
    }
    this.az=strafe(this.az,az,lerp)
    this.up=mix(this.up,up,lerp);this.distance=mix(this.distance,d,lerp)
    this.lead=mix(this.lead,lead,lerp);this.lookHeight=mix(this.lookHeight,lh,lerp)
    this.fov=mix(this.fov,Math.min(fov,92),lerp)
    this.roll=mix(this.roll,roll,lerp)
    const centre=mode==='profile'||r.status==='hold'||r.isFinish
    this.anchor.x=mix(this.anchor.x,x,a)
    this.anchor.y=mix(this.anchor.y,y,snap?1:1-Math.exp(-dt*(centre?21:10.1)))
    this.anchor.z=-s
    this.focus.x=mix(this.focus.x,aimX,a)
    this.focus.y=mix(this.focus.y,y+this.lookHeight,a)
    this.focus.z=-s-this.lead
    this.initialized=true
    if(this.softFlash)this.flashes=Math.min(.09,this.flashes)
    const j=this.shock**2*this.shakeScale,shake=j*noise(t)
    const yaw=this.az+this.dragX,bob=reduced?0:Math.sin(t*12.7)*.007*ahead
    cam.position.set(this.anchor.x+Math.sin(yaw)*this.distance+.14*shake,
      this.anchor.y+this.up+this.dragY-this.dip+.168*j*noise(t+32)+bob,
      this.anchor.z+Math.cos(yaw)*this.distance+this.punch*.073)
    cam.lookAt(this.focus)
    cam.rotateZ(this.roll+shake*.031)
    cam.fov=this.fov
    // Optical shift keeps the athlete in front of the lens without the
    // perspective distortion from aiming a wide camera at the menu.
    if(result){
      const tall=cue(1.13,.895,cam.aspect)
      const left=-.231*(1-tall)*settle
      cam.setViewOffset(cam.aspect,1,left*cam.aspect,.243*tall*settle,cam.aspect,1)
    }else if(cam.view?.enabled)cam.clearViewOffset()
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    return {speed:r.speed,flow:r.flow,kick:this.punch,flash:this.flashes,gold:this.golden,reduced}
  }
  orbit(dx:number,dy:number){
    this.dragX=clamp(this.dragX+dx*.004,-Math.PI,Math.PI)
    this.dragY=clamp(this.dragY+dy*.007,-H,3.7)
  }
}
