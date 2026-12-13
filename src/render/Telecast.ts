import { Vector3,type PerspectiveCamera } from 'three/webgpu'
import type { Run } from '../run/Run'
import type { Runner } from '../hero/Runner'
import { clamp,mix,smooth } from '../run/courses'

export type { ReplayCamera } from '../run/replay'
const curve=(a:number,b:number,x:number)=>smooth((x-a)/(b-a))
const up=new Vector3(0,1,0)

/** A second unit for replays. Cues are physical marks, not timecodes.
 * Slower competitors still meet the crane at the apex, and a shortcut
 * takes the close camera straight to the next landing. The uninterrupted
 * race camera underneath covers technical transfers and the finish. */
export class Telecast {
  private at=''
  private readonly eye=new Vector3()
  private readonly aim=new Vector3()
  private readonly point=new Vector3()
  private readonly chest=new Vector3()
  private readonly head=new Vector3()
  private clock=0
  private aspect=0
  reset(){this.at=''}
  get take(){return this.at}

  place(cam:PerspectiveCamera,subject:Vector3,hero:Runner,r:Run,dt:number){
    const {x,y,s,e}=r
    const vertical=!!r.course.vertical
    const tall=clamp((1.2-cam.aspect)/.72)
    const thin=clamp((.55-cam.aspect)/.26)
    const wide=1-tall
    const d=s-e.edge,p=clamp(d/(e.end-e.edge)),section=clamp((s-e.start)/(e.end-e.start))
    const side=e.index%2?-1:1
    const above=e.y+(y-e.y)*.484
    const who=r.at+'-'
    let cut='',zoom=52,roll=0,gain=16,track=1
    const eye=this.eye,point=this.point
    // Coordinates use course metres with forward distance increasing.
    // dx and ds are world-space dolly offsets, independent of athlete yaw.
    const take=(name:string,dx:number,height:number,ds:number,tx:number,ty:number,ts:number,
      field:number,tilt=0,phone=18)=>{
      cut=who+name
      eye.set(dx,height,-ds)
      point.set(tx,ty,-ts)
      zoom=field+tall*phone+thin*5
      roll=tilt
    }
    const rail=(name:string,dx:number,height:number,ds:number,ly:number,lead:number,fov:number,dutch=0)=>{
      take(name,x+dx,y+height,s+ds,x,y+ly,s+lead*wide,fov,dutch)
    }
    const opening=e.index===0&&d<-.92
    if(!r.fallState&&!r.isFinish){
      if(opening&&vertical){
        const u=curve(.98,12.4,s)
        // The entire twenty-five metre tower in a single rising shot.
        take('tower',6.82-3.85*u,3.54+u*5.61,1.832+2*u,0,10.25+u*1.07,18.42,
          77-11*u,.072-.11*u,5)
        gain=26
      }else if(opening){
        const u=curve(.98,e.edge-.92,s),hand=e.kind==='drums'?-1:1
        hero.head.getWorldPosition(this.head)
        hero.chest.getWorldPosition(this.chest)
        this.head.lerp(this.chest,.34+.53*u)
        const arm=.941+u*1.74,theta=hand*(.53-.36*u)
        take('lead',x+Math.sin(theta)*arm,y+1.57-.916*u,s+Math.cos(theta)*arm,
          this.head.x,mix(1.472-.369*u,this.head.y,.542),-this.head.z,
          36.3+12.1*u,hand*(-.074+.128*u),11)
        gain=28
      }else switch(e.kind){
        case 'fans':{
          if(d<12.33){
            // From overhead the opening petals and their pivots are
            // visible together. Descend as Rumi crosses to the far bank.
            const u=curve(-1,12.33,d)
            take('peonies',5.14+x*.48-1.42*u,7.19-2.37*u,s-3.63+2.49*u,
              .8*x,.62+y*.254,s+.92*wide,46-3.27*u,.086-.141*u,19)
            track=.3
          }else{
            const u=curve(12.33,26,d)
            take('flutter',x*.844+4.41-.72*u,2.4+.243*u,s+3.75-2.78*u,
              x,.846+y*.874,s+.561*wide,36+7*u,-.043+.072*u,19)
          }
          gain=21
          break
        }
        case 'tank':{
          const u=curve(.14,1,section)
          take('drum',x*.54+4.273+u*.44,above+.726+u*.337,s+2.15-4.76*u,
            x,y+.625,s+.39*wide,43.72-3.57*u,-.089+.127*u,15)
          track=.42
          break
        }
        case 'stairs':{
          const u=curve(3.55,7.94,d)
          if(d<3.64)rail('attack',1.431,.577,3.319,1.148,.028,40.31,.043)
          else if(d<7.997){
            take('risers',3.24-.484*u,above+.29,s+.73-2.721*u,
              x,y+1.206,s+.54*wide,45.1+4.72*u,-.071+.086*u,19)
          }else{
            const w=curve(8,12.98,d)
            take('descent',-2.53-.736*w,y+.633,s+1.65-1.53*w,
              x,y+1.12,s+.227*wide,44.86+3.7*w,.061-.092*w,16)
          }
          break
        }
        case 'turnstiles':{
          // Travel inside the swing posts and below the high gates.
          const u=curve(-6.43,18.498,d)
          const low=r.pose.action==='slide'
          if(d<18.498){
            take('jump',2.326,e.y+.739+.532*(1-u),s-1.273+1.813*u,
              x,y+(low?.51:.876),s+.414*wide,56.12-.78*u,-.064+.112*u,19)
          }else{
            const w=curve(18.498,40.8,d)
            take('dash',-2.311,e.y+.685,s+1.468-1.733*w,
              x,y+(low?.492:.87),s+.269*wide,53.73+1.618*w,.026-.064*w,20)
          }
          gain=25;track=.28
          break
        }
        case 'boards':{
          if(d<7.72){
            // The train catches up behind her on the first suspension.
            const u=curve(-5.84,7.72,d)
            rail('express',1.961+1.066*u,1.127-.512*u,2.632-1.519*u,1.162,.138,40.17+2.85*u,.026-.067*u)
          }else{
            const u=curve(7.72,13.07,d)
            rail('chains',-.067-1.239*u,.514,2.437+.271*u,1.15,.048,48.87,-.047+.066*u)
          }
          break
        }
        case 'pipe':{
          const u=curve(3.11,12.12,d)
          const launch=curve(-.431,3.8,d)
          take('slider',2.226+.908*launch-.51*u,y+.921-.764*launch+.174*u,s-1.68+.46*launch+2.283*u,
            x,y+1.063,s+.189*wide,51.68+4.23*u,-.026+.047*u,18)
          break
        }
        case 'shutters':{
          if(d<-3.314){
            rail('last',2.382,.665,2.686,1.061,.294,42.12,-.043)
          }else if(d<10.987){
            // The side cameras stand in the narrow bays between doors.
            // Drop under the lip as the press turns into a knee slide.
            const n=r.target+1,hand=n===1?-1:1
            const low=r.pose.action==='slide'||r.pose.action==='lift'&&!!r.pose.peel
            take('press'+n,x+hand*1.924,e.y+(low?.521:.994),s-(low?.526:1.021),
              x,y+(low?.44:.893),s+.218*wide,62.15,hand*.032,19)
          }else{
            rail('home',2.443,.564,3.028,1.003,.131,37.51,.026)
          }
          gain=22;track=.88
          break
        }
        case 'steps':case 'prisms':case 'drums':{
          const hand=e.kind==='drums'?-1:1
          const t=curve(-1,13.4,d)
          if(p<.478){
            // A high three-quarter view reveals the alternating pads.
            take('pads',hand*(5.78+1.328*t)+x*.43,5.63-2.67*t+above*.114,
              s-4.27+4.62*t,x*.771,above+.686,s+.97*wide,39+7*t,hand*(.063-.087*t),22)
          }else{
            const u=curve(.478,1,p)
            take('spray',hand*(5.86-1.11*u)+x*.442,above+.55+u*.88,s+2.92-3.15*u,
              x,above+.983,s+.39*wide,40.5+3.4*u,hand*-.028,21)
          }
          gain=20;track=.28
          break
        }
        case 'log':{
          const u=curve(.17,.95,section)
          take('balance',-.94-1.35*u,e.y+1.11+.49*u,s+3.76-.86*u,
            x,e.y+.985,s-.355*wide,37.7+3*u,.018-.062*u,12)
          break
        }
        case 'rings':case 'lanterns':case 'wingnuts':{
          const many=e.kind==='wingnuts'
          const start=e.kind==='rings'?-.38:many?3.46:2.99
          if(d<start){
            const u=curve(e.start,e.edge,s)
            take('gantry',side*(3.48-.959*u),e.y+1.17-.62*u,s-4.36,x,y+1.02,s+1.37*wide,
              45.4+4.47*u,side*.039)
          }else if(e.kind==='rings'||p<.497){
            const u=curve(0,.63,p)
            take('pendulum',x*.624+side*(4.97-.55*u),e.y+.416+1.37*u,s+1.937-2.29*u,
              x,y+1.12,s+.27*wide,44.86+1.72*u,side*(.041-.093*u),21)
          }else{
            take('transfer',x*.69-side*(5.13-.83*p),e.y+3.04-1.16*p,s-1.84,
              x,y+1.06,s+.31*wide,48.6,side*.041,21)
          }
          gain=18;track=.72
          break
        }
        case 'rush':{
          const u=curve(-5.3,14,d)
          if(d<13.64){
            const duck=curve(4.62,8.35,d)
            take('under',2.24-.227*u,y+.65-.36*u,s+1.221-1.18*u,x,y+.919-.42*duck,s+.14*wide,
              48.62+6.53*u,.056-.079*u)
          }else{
            const v=curve(14.1,29,d)
            take('chase',-.783-.38*v,y+.932-.48*v,s-2.87,x,y+.754-.15*v,s+1.04*wide,
              56.4+5.23*v,.012-.046*v)
          }
          gain=23;break
        }
        case 'bars':{
          if(d<-.98){
            take('floor',3.11,.79+e.y,s-1.427,x,y+.897,s+.69*wide,41.27,-.036)
          }else if(p<.601){
            take('flight',x-4.72+.54*p,e.y+.762,s+1.14-1.728*p,x,y+1.07,s+.28*wide,46,.01,23)
          }
          break
        }
        case 'bridge':{
          const velocity=curve(-5.81,1,d)
          take('fly',.889-.738*velocity,e.y+1.16+.82*section,s+4.16-.7*section,
            x,y+.84,s-.138*wide,43.64+3.33*section,-.033+.085*section,19)
          break
        }
        case 'jumpHang':{
          if(d<.03)rail('vault',1.81,.61,-3.39,.947,.97,44.87,-.036)
          else take('net',5.83-1.24*p,e.y+1.53+2.18*p,s-1.96,x,y+1.074,s+.266*wide,48,.036)
          break
        }
        case 'wall':{
          const u=curve(e.start+1,e.edge-2,s)
          const right=r.course.id===0?-1:1
          take('choice',x+right*(3.36-1.492*u),y+.741+.436*u,s-2.84-.5*u,x,y+1.146,s+1.85*wide,
            49+13*u,right*(.07-.094*u),16)
          break
        }
        case 'hill':{
          const u=curve(0,.76,section)
          take('rollers',-6.42+.86*u,y+.812+.53*section,s+2.413-4.97*u,x,y+.858,s+.924*wide,
            34.21+.231*u,-.046+section*.109,14)
          break
        }
        case 'spider':{
          if(d<4.83){
            take('glass',-.061,e.y+1.4+.12*p,s+4.764-.268*p,x,y+1.043,s,41.3+1.7*p,-.012,13)
          }
          break
        }
        case 'ladder':case 'double':{
          const ascent=r.altitude-e.y
          if(vertical){
            if(ascent<3.36){
              take('rise',-.094-.058*ascent,y+.386,s-2.92,x,y+1.05,s,51.61,-.035)
            }else if(ascent<6.28){
              take('load',.072,y+.942,s+1.774,x,y+1.233,s,46.23,.013,16)
            }
          }else if(d<5.12&&r.rung<3){
            take('rungs',.152*side,y+.737,s+3.67,x,y+1.071,s,42.4,.021,17)
          }
          break
        }
        case 'glider':{
          const u=curve(-9,6.78,d)
          if(d<8.39)take('glide',-5.18+.733*u,e.y+1.56-.586*u,s+3.11-4.26*u,
            x,y+1.08,s+.558*wide,41.428,-.03+.086*u,24)
          break
        }
        case 'ledge':{
          if(d>2.9&&d<13.9){
            const u=curve(2.9,13.9,d)
            take('ledge',-2.94+.77*u,y+1.56-.61*u,s+1.639-2.812*u,x,y+1.151,s+.18*wide,42.7,.023-.038*u,18)
          }
          break
        }
        case 'alley':{
          const u=curve(0,.76,section)
          if(p<.649){
            take('pursuit',.11*Math.sin(p*8),above+1.423-.61*u,s+4.254,
              x*(.77+.2*tall),y+.93,s,48.1+.61*u,.073*x,22)
          }
          break
        }
        case 'fishbone':case 'dimension':
          // The running broadcast lens travels inside the wheels or
          // between the ledges. Keep the whole reverse transfer in view.
          break
        case 'chimney':{
          const h=r.altitude
          if(h<3.5)take('shaft',.096*side,y+.941+.1*h,s+3.27,x,y+.964,s,46.89,-.014)
          else if(h<7.14)take('climb',-.2,y+.46,s-2.37,x,y+.91,s,62,.02,16)
          break
        }
        case 'rope':{
          const h=r.altitude-e.y
          if(!vertical&&d<1.38){
            take('spire',4.98,above+2.97,s-6.12,x,y+1.49,s+2.41*wide,61.21,.059,10)
          }else if(h<2.87){
            take('reach',4.53,y+.27,s+1.69,x,y+1.07,s,42.74,.026,17.1)
          }else if(h<6.55){
            const u=curve(2.87,6.55,h)
            take('pull',-2.064-.2*u,y+1.527,s+1.346-.83*u,x,y+1.186,s,38+u*5.76,-.029,17.65)
          }else if(h<8.98){
            const u=curve(6.55,9,h)
            if(vertical)take('crown',4.03-.831*u,y-.615,s-.974,x,y+1.27,s+.061*wide,43.61,.05-.05*u,14)
            else take('crown',5.83-1.246*u,y-.685,s-3.27,x,y+1.3,s+.061*wide,34.9,.05-.05*u,14)
          }
          break
        }
      }
    }
    if(!cut){this.at='';return}
    if(tall&&(e.kind==='bars'||e.kind==='glider'||e.kind==='wingnuts'||e.kind==='lanterns'||e.kind==='rings')){
      // The centre of a hanging body can be over a metre behind the
      // contact. Follow the shoulders through the narrow phone crop.
      point.z=mix(point.z,subject.z,.47*tall)
    }
    const snap=cut!==this.at||this.aspect!==cam.aspect||this.clock>r.clock
    this.at=cut;this.clock=r.clock;this.aspect=cam.aspect
    const blend=snap?1:1-Math.exp(-dt*gain)
    // The operator follows the measured root between bounces. Forward
    // motion bypasses damping so fast dismounts stay inside the frame.
    this.aim.x=mix(this.aim.x,point.x,blend)
    this.aim.y=mix(this.aim.y,point.y,blend)
    this.aim.z=point.z
    eye.y+=track*(this.aim.y-point.y)
    eye.x+=track*(this.aim.x-point.x)*.46
    cam.clearViewOffset()
    cam.position.copy(eye)
    cam.up.copy(up)
    cam.lookAt(this.aim)
    cam.rotateZ(roll)
    cam.fov=zoom
    cam.updateProjectionMatrix();cam.updateMatrixWorld()
    subject.copy(this.aim)
  }
}
