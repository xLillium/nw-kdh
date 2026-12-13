import { CLIMB, MANTLE } from '../hero/climb'

/** All dimensions are metres. Positive s runs down the lane (world -Z).
 * The renderer, timing model and coaches use the same set of marks. */
export type Kind = 'steps' | 'log' | 'rings' | 'rush' | 'bars' | 'bridge' | 'wall' |
  'hill' | 'spider' | 'ladder' | 'ledge' | 'lanterns' | 'drums' |
  'prisms' | 'alley' | 'wingnuts' | 'double' | 'rope' | 'jumpHang' | 'glider' | 'fishbone' | 'dimension' | 'chimney' |
  'fans' | 'tank' | 'stairs' | 'turnstiles' | 'boards' | 'pipe' | 'shutters'

export type Hold = 'step' | 'drum' | 'prism' | 'ring' | 'wing' | 'bar' | 'lamp' |
  'ladder' | 'ledge' | 'spider' | 'side' | 'rope' | 'mantle' | 'deck' | 'glider' | 'post' | 'chimney' |
  'fan' | 'tank' | 'stair' | 'board' | 'pipe' | 'gate'

export type Point = { x: number, y: number, s: number }
export type Mark = Point & {
  hold: Hold
  span: number    // length of the platform, wall or traverse
  rise: number    // vertical travel, or number of rungs for a ladder
  seed: number    // initial phase in radians, or footboard side
}
export type Event = {
  kind: Kind, name: string, instruction: string, story: string, index: number,
  start: number, edge: number, end: number, y: number, top: number, targets: Mark[],
}
export type Course = {
  id: number, name: string, district: string, round: string, limit: number, par: number,
  events: Event[], length: number, hue: number, accent: number,
  site: number, vertical?:boolean,
}

type Blueprint = [Kind, number, number, number, [Hold, number, number, number, number?, number?, number?][]?]
const labels: Record<Kind, [string,string,string]> = {
  steps: ['Quad Steps', 'Tap jump on each angled pad.', 'Run across four alternating steps over the pool. Jump from the bright end of each pad.'],
  log: ['Rolling Log', 'Balance over the white line.', 'Use short taps or a gentle drag to stay over the center line. The cylinder spins beneath your feet.'],
  bridge: ['Spinning Bridge', 'Sprint over the balls and jump on gold.', 'Keep your speed as each ball rolls back under your boot. Jump from the third or fourth ball. For a faster crossing, use Burst on cyan to leap from the second.'],
  rings: ['Giant Ring Swing', 'Jump to catch. Release on the upswing.', 'Catch both rings and jump again on gold. To swing faster, hold Slide on cyan to tuck, then let your legs open as you pass the bottom.'],
  rush: ['Lightstick Run', 'Vault low pads. Slide under the light bars.', 'Hold your stride over the vaults. Slide under both pink light bars to clear the stage.'],
  bars: ['Flying Bar', 'Pop the bar forward as your legs swing through.', 'Jump while the arc is lit to carry one bar to the next pair of cradles. Release at the last pair.'],
  wall: ['Warped Wall', 'Sprint to the stripes and jump.', 'Carry speed into the yellow stripe. Jump to catch the rail and hit the buzzer on top.'],
  jumpHang: ['Jump Hang', 'Launch off the springboard. Pull up at the lip.', 'Reach over the pool for the edge of the net and tap jump again to climb up.'],
  hill: ['Rolling Hill', 'Stay fast over the rollers.', 'Run up and over two banks of spinning rollers. Keep moving to avoid slipping back.'],
  spider: ['Jumping Spider', 'Jump from the springboard, then hold forward.', 'Leap between the panes, brace with hands and boots, and move to the far end. Jump out before losing grip.'],
  ladder: ['Salmon Ladder', 'Jump the bar up one rung at a time.', 'Catch the bar. Tap jump as each new rung lights up. Make one last jump to dismount.'],
  ledge: ['Cliffhanger', 'Move along each ledge and jump the breaks.', 'Keep moving sideways and jump between the gold handholds. Watch your grip.'],
  dimension: ['Cliff Dimension', 'Jump from the stripes to the moving rails.', 'After the first gap, the next rail is behind you. Reach the end stripe and jump on gold to turn and catch it. Make both turns before your grip runs out.'],
  lanterns: ['Lantern Swing', 'Ride the pendulums. Jump near the crest.', 'Swing from a pair of ceremonial lanterns hung over the water. Use the upswing to make the transfer.'],
  glider: ['Dragon Glider', 'Ride each rail and jump as it turns gold.', 'Spring onto the first bar. Hold slide on the downhill to tuck for speed. Jump at the curve to catch the second bar, then jump to the deck.'],
  drums: ['Janggu Crossing', 'Jump from drum to drum before they sink.', 'Keep the drumbeat going. Each drum starts to sink under your feet.'],
  prisms: ['Prism Steps', 'Track the shifting pads and jump.', 'The fragments of the Honmoon move across your path. Jump with the pulse and steer into the catch.'],
  alley: ['Neon Alley', 'Jump towards a wall, then kick to the next.', 'Ride each glowing panel and jump just before its end to kick to the opposite side.'],
  wingnuts: ['Wingnut Alley', 'Release on the forward swing.', 'The grips are staggered. Time your releases across the gap and the next overhead catch will follow.'],
  fishbone: ['Fish Bone', 'Jump when the rim turns gold.', 'Cross one gap on gold or press Burst on cyan to skip a post. The last three wheels turn the other way.'],
  double: ['Double Salmon Ladder', 'Climb, transfer, then climb again.', 'Snap up the pegs. Jump with the bar from the open top to the second ladder, climb again and dismount.'],
  rope: ['Summit Rope', 'Climb to the gold band. Jump to the buzzer.', 'Keep climbing. Tap jump in rhythm for stronger pulls. Leap from the gold band to the final buzzer.'],
  chimney: ['Spider Climb', 'Jump into the shaft. Run to climb.', 'Spring between the walls. Keep running to climb and tap jump on the beat for a boost. Jump to the ladder at the top.'],
  fans: ['Fan Dance', 'Jump as each fan opens.', 'Follow the peonies. Spring from the center of each fan before it folds away.'],
  tank: ['Balance Tank', 'Run to keep pace. Jump before the stop.', 'Keep running as the drum rolls downhill. Steer to stay on the center band and jump from the gold rail.'],
  stairs: ['Devil Steps', 'Climb underneath the steps. Jump at the crest.', 'Keep running to climb hand over hand. Jump across the gap at the top, then work your way down the other side. Tap on the beat to climb faster.'],
  turnstiles: ['Turnstile Dash', 'Jump over yellow. Slide under pink.', 'Sprint along the platform. Jump over the low bars and hold Slide to clear the high ones. Keep moving until the last turnstile.'],
  boards: ['Unstable Bridge', 'Hang from the edges. Jump from the far end.', 'Move underneath two suspended boards. Steer gently against the roll to stay level. Jump from the stripes before your grip runs out.'],
  pipe: ['Pipe Slider', 'Carry the bar to the stops. Swing and jump.', 'Catch the bar. Keep running to drive it down the rails. When the bar stops, jump as your legs swing forward.'],
  shutters: ['Wall Lift', 'Lift each shutter and slide underneath.', 'Tap Jump to raise each of the three station shutters. Hold Slide to slip through. The shutters get heavier as you approach the buzzer.'],
}

// [obstacle, length of run-up, over-water span, change in elevation, marks]
// Each mark is [type, s after lip, x, height, span, rise, phase].
const gangnam: Blueprint[] = [
  ['steps', 13.6, 22.8, 0, [
    ['step',4.25,-1.34,.10,3.8,0,-1], ['step',9,1.34,.19,3.8,0,1],
    ['step',13.75,-1.34,.29,3.8,0,-1], ['step',18.5,1.34,.16,3.8,0,1],
  ]],
  ['log', 11, 17.8, 0],
  ['rings', 12.2, 13.6, 0, [['ring',4.5,0,.62,0,0,0]]],
  ['rush', 8, 31.5, 0],
  ['bars', 12.6, 17.45, .45, [
    ['bar',4.7,0,.61], ['bar',8.4,-.23,.91], ['bar',12.15,.18,1.09],
  ]],
  ['bridge',11.24,8.56,0],
  ['jumpHang', 11.6, 6.35, 2.45, [['mantle',6.35+MANTLE.start,0,2.45+MANTLE.y]]],
  ['wall', 17.5, 5.8, 4.25],
]
const namsan: Blueprint[] = [
  ['drums', 13.4, 25.3, .72, [
    ['drum',4,-.9,0,2.95],['drum',8.4,.75,.32,2.95],
    ['drum',12.15,1.48,.67,2.95],['drum',16.65,-1.32,.56,2.95],
    ['drum',21,-.37,.94,2.95],
  ]],
  ['hill', 9.5, 17.6, 0],
  ['spider', 12, 14.35, .9, [['spider',4.15,0,.86,6.6]]],
  ['lanterns', 11.7, 23.2, .5, [
    ['lamp',4.45,-.58,.44], ['lamp',13.6,.68,.94],
  ]],
  ['ladder', 11, 10.1, 2.45, [['ladder',4.65,0,.39,0,5]]],
  ['glider', 12.35, 29.45, 0, [
    ['glider',5.1,0,1.31,7.76,-1.396], ['glider',18.45,0,1.09,5.95,-1.239],
  ]],
  ['ledge', 11.2, 20.25, .6, [
    ['ledge',4.6,.75,.44,3.25],['ledge',9.45,.75,.89,2.46],['ledge',13.8,.75,.62,2.55],
  ]],
  ['wall', 16.4, 5.8, 4.25],
]
const finale: Blueprint[] = [
  ['prisms', 13, 26.4, 1.15, [
    ['prism',4.35,-1.24,.15,3.4,0,.44],['prism',8.7,1.3,.52,3.55,0,2.89],
    ['prism',13,-1.56,.82,3.35,0,4],['prism',17.5,.9,.72,3.35,0,1.91],
    ['prism',22.2,0,1.34,3.45,0,5.1],
  ]],
  ['alley', 11.8, 29.1, 1.7, [
    ['side',4.45,-1.64,.35,5.3,.43,-1], ['side',13.2,1.64,.92,5.35,.43,1],
    ['side',22,-1.64,1.51,4.6,.4,-1],
  ]],
  ['wingnuts', 10.65, 24.9, .45, [
    ['wing',4.27,-.88,.63,0,0,-1], ['wing',9.63,.98,1.06,0,0,1],
    ['wing',14.67,-1.36,.71,0,0,-1], ['wing',19.85,.88,1.28,0,0,1],
  ]],
  ['fishbone', 12.5, 21.64, .31, [
    ['post',4.26,-.176,.124,1.35,1.12,.261], ['post',7.05,.17,.35,1.28,1.12,.472],
    ['post',9.87,-.19,.176,1.25,1.12,.69], ['post',12.61,.14,.45,1.26,-1.12,.908],
    ['post',15.44,-.15,.22,1.24,-1.12,1.119], ['post',18.35,.17,.408,1.21,-1.12,1.337],
  ]],
  ['double', 11.2, 12.9, 3.65, [
    ['ladder',4.88,0,.45,0,4],['ladder',7.72,0,2.22,0,4],
  ]],
  ['dimension', 10.4, 21.45, 1, [
    ['ledge',4.1,.84,.46,2.82],['ledge',8.36,.84,.93,2.263],
    ['ledge',11.4,-.84,1.104,2.81,.435,-1.8235],['ledge',15.024,.84,1.22,2.69,.319,-1.5156],
  ]],
  ['rope', 13.3, 8.6, 10.4, [['rope',4.2,0,.4,0,10.36]]],
]

function course(id: number, name: string, district: string, round: string, limit: number, par: number,
  hue: number, accent: number, plan: Blueprint[]): Course {
  let s = 0, y = 0
  const events = plan.map(([kind,run,length,rise,marks=[]],index) => {
    const start = s, edge = start + run, end = s = edge + length
    const [title,instruction,story] = labels[kind]
    const targets: Mark[] = marks.map(([hold,ds,x,dy,span=0,up=0,seed=0]) =>
      ({ hold, x, s:edge+ds, y:y+dy, span, rise:up, seed }))
    const top = y + rise
    targets.push({hold:'deck',s:end+(kind==='rope'?1.5:1.75),x:0,y:top,span:0,rise:0,seed:0})
    const e: Event = { kind,name:title,instruction,story,index,start,edge,end,y,top,targets }
    y = top
    return e
  })
  return {id,site:id,name,district,round,limit,par,hue,accent,events,length:s}
}

export const COURSES = [
  course(0,'Gangnam Skyline','Gangnam','Qualifier',90,37,0x33e5ff,0xff2376,gangnam),
  course(1,'Namsan Spire','Namsan','Semifinal',110,51,0xffac41,0xf645a7,namsan),
  course(2,'Honmoon Summit','Rift Citadel','Final',130,66,0xbb84ff,0xff336e,finale),
] as const

export const LADDER_STEP = .47
// The encore has a single vertical line. The final grip of each section
// is also the first grip of the next. No invisible horizontal platforms
// are needed to record a split, resume a run or practise one apparatus.
export const TOWER_HEIGHT=25
export const SHAFT_HEIGHT=8
export const SKY_RUNGS=15
export const SHAFT_STRIDE=SHAFT_HEIGHT/14
function tower(){
  const y=SHAFT_HEIGHT+LADDER_STEP*SKY_RUNGS
  const c=course(3,'Moonrise Tower','Rift Citadel','Encore',45,30,0x45ecff,0xff2072,[
    ['chimney',12.4,5.63,SHAFT_HEIGHT,[['chimney',4.38,0,0,0,SHAFT_HEIGHT]]],
    ['ladder',0,2.38,y-SHAFT_HEIGHT,[['ladder',0,0,0,0,SKY_RUNGS]]],
    ['rope',0,4.13,TOWER_HEIGHT-y,[['rope',0,0,0,0,TOWER_HEIGHT-y]]],
  ])
  c.vertical=true;c.site=2
  const [shaft,ladder,line]=c.events
  shaft.targets[1]=ladder.targets[0]
  ladder.targets[1]=line.targets[0]
  ladder.name='Salmon Ladder 15'
  ladder.instruction='Tap jump for every rung. Transfer to the rope.'
  ladder.story='Pop the bar up all 15 rungs. After the last catch, jump forward to the rope.'
  line.name='Crown Rope'
  return c
}
export const TOWER=tower()
/** The early-morning invitational runs parallel to the bridge. Its clock
 * and records stay separate from the three legs of the championship. */
export const EXPRESS=course(4,'Hangang Express','Cheongdam','Invitational',100,46,0x52eedd,0xff5d7b,[
  ['fans',14.3,25.45,1.14,[
    ['fan',4.15,-1.03,.07,3.04,0,-1],['fan',8.62,1.29,.34,3.09,0,1],
    ['fan',12.92,1.52,.62,3.04,0,1],['fan',17.12,-1.33,.79,3.19,0,-1],
    ['fan',21.46,-.62,1.13,3.14,0,-1],
  ]],
  ['tank',11.1,16.9,-.88,[['tank',4.11,0,.245,8.35,-1.14]]],
  ['stairs',11.9,14.64,.42,[
    ['stair',4.4,0,.43,2.4,1.13,1],['stair',8.29,0,1.56,2.4,-1.13,-1],
  ]],
  ['turnstiles',9.4,41,0],
  ['boards',11.7,15.78,.42,[
    ['board',4.36,0,.54,3.12,0,1],['board',9.05,0,.78,3.23,0,-1],
  ]],
  ['pipe',11.6,14.91,.16,[['pipe',4.46,0,.48,5.63]]],
  ['shutters',11.25,17.4,0,[
    ['gate',0,0,0,0,0,0],['gate',5.04,0,0,0,0,1],['gate',10.08,0,0,0,0,2],
  ]],
])
EXPRESS.site=3
export const CIRCUITS=[...COURSES,TOWER,EXPRESS] as const
export const waterline=(c:Course,e:Event)=>c.site===3?-1.827:e.y-1.42
export const SIDE_OFFSET = .62
export const RUSH_GATES = [9.6,24.8]
export const RUSH_PADS = [2.4,17.4]
export const LOG_RADIUS = .825
export const WALL_LINE = 7.6
export const SPRING_LENGTH = 3.15
export const SPRING_WIDTH = 3.034
export const isSpring = (e:Event) => e.kind==='spider'||e.kind==='jumpHang'||e.kind==='glider'||e.kind==='chimney'
export const isPad = (m:Mark) => m.hold === 'step' || m.hold === 'drum' || m.hold === 'prism' || m.hold === 'fan'
export const isSwing = (m:Mark) => m.hold === 'ring' || m.hold === 'lamp' || m.hold === 'bar' || m.hold === 'wing'
export const hasCable = (m:Mark) => m.hold === 'ring' || m.hold === 'lamp'
export const clamp = (x:number,lo=0,hi=1) => Math.min(hi,Math.max(lo,x))
export const mix = (a:number,b:number,u:number) => a+(b-a)*u
export const smooth = (x:number) => (x=clamp(x),x*x*(3-2*x))
export const damp = (a:number,b:number,k:number,dt:number) => mix(a,b,1-Math.exp(-k*dt))
/** The unloaded bed is flush with the runway. Load it after the leading
 * foot enters and unload before the toes leave the lip. */
export function springY(distance:number,x:number) {
  const load=smooth((SPRING_LENGTH-.43-distance)/1.358)*smooth((distance+.02)/.609)
  const contact=smooth((SPRING_WIDTH*.5-.19-Math.abs(x))/.423)
  return -.106*load*contact
}
export function springReturn(offset:number,seconds:number){
  const t=Math.max(0,seconds)
  return offset*Math.exp(-t*9.68)*(Math.cos(29.72*t)+.326*Math.sin(29.72*t))
}
export function padAt(m:Mark,t:number,weightTime=0):Point {
  if(m.hold==='fan'){
    const recoil=-.104*Math.sin(Math.PI*clamp(weightTime/.32))+.102*smooth((weightTime-.26)/.147)
    return {s:m.s,x:m.x,y:m.y+recoil-smooth((weightTime-.461)/.317)*1.31}
  }
  if(m.hold==='prism') return {s:m.s,x:m.x+Math.sin(1.86*t+m.seed)*1.1,y:m.y+Math.cos(t*2.35+m.seed)*.19}
  if(m.hold==='drum') return {s:m.s,x:m.x,y:m.y-.13*Math.sin(Math.min(1,weightTime*4)*Math.PI)-smooth((weightTime-.43)/.48)*1.5}
  return m
}
export function hillAt(s:number) {
  return Math.min(2.15, Math.max(0,Math.min(s,17.6-s)*.355))
}
/** The painted barrel and the force underfoot use the same axle. A full
 * revolution moves the surface by one circumference, independent of the
 * athlete's speed or position. The projected centre line stays put. */
export function logAngle(t:number) {
  return .346*Math.cos(t*2.69+.24)-.069*Math.sin(t*4.29-.3)-t*.524
}
export const logRoll=(t:number,dt:number)=>(logAngle(t-dt)-logAngle(t))*LOG_RADIUS/dt
export const logEdge=.803
export function logSupport(x:number,dist:number,len:number){
  const ramp=smooth(dist/.77)*smooth((len-dist)/1.07)
  const arc=clamp(x/LOG_RADIUS,-.91,.91)
  const drop=Math.sqrt(1-arc*arc)-1
  return {dy:ramp*drop*LOG_RADIUS,bank:clamp(-arc,-.62,.62)*ramp}
}
export function sideAt(m:Mark,distance:number) {
  return m.y+m.rise*(distance/m.span)+.33*Math.sin(clamp(distance/m.span)*Math.PI)
}
export function isRun(e:Event) {
  return e.kind==='rush' || e.kind==='hill' || e.kind==='log'|| e.kind==='bridge' ||
    e.kind==='turnstiles' || e.kind==='shutters'
}
/** A bar is fixed. A ring moves on two cables. The feet swing through
 * farther than the shoulders, so the player can read the best release. */
export const swingPeriod=(m:Mark)=>hasCable(m)?2.36:m.hold==='wing'?1.72:1.82
export function swingAt(m:Mark,t:number) {
  const cable=hasCable(m), wing=m.hold==='wing'
  const cycle=swingPeriod(m)
  const phi=t*2*Math.PI/cycle
  const a=-.76*Math.cos(phi)
  const angle=(cable?.58:wing?.86:.72)*-Math.cos(phi+.11)
  const length=cable?3.12:0
  const pivot=m.s+Math.sin(.76)*length
  const gripS=pivot+Math.sin(a)*length
  const gripY=m.y+1.77+length*(Math.cos(.76)-Math.cos(a))
  const gripX=m.x+(wing?Math.sin(phi)*m.seed*.21:0)
  return { pivot,gripS,gripY,gripX,angle,length,a,
    x:gripX,s:gripS+1.76*Math.sin(angle)-.07,y:gripY-1.76*Math.cos(angle),
    progress:(phi/(2*Math.PI))%1, period:cycle }
}
export const grade = (flow:number) => Math.min(5,Math.floor(flow*5.001))
/** Continue the released pendulum in exactly the same coordinates used
 * by the loaded hands and the floor camera. Damping changes both the
 * angle and the handle trajectory, never the length of the cables. */
export function freeSwing(m:Mark,clock:number,off?:{clock:number,time:number,rate?:number}) {
  const elapsed=off?Math.max(0,clock-off.clock):0
  // The slip of an unloaded arm decays over a fraction of a cycle.
  // The envelope has zero initial slope, preserving release velocity.
  const carry=((off?.rate??1)-1)*.178*(-Math.expm1(-elapsed/.178))
  const swing=swingAt(m,(off?.time??0)+elapsed+carry)
  const settle=Math.exp(-.962*elapsed)*(1+.962*elapsed)
  const a=swing.a*settle
  const gripS=swing.pivot+swing.length*Math.sin(a)
  const gripY=m.y+1.77+swing.length*(Math.cos(.76)-Math.cos(a))
  const gripX=m.x+(swing.gripX-m.x)*settle
  return {a,gripX,gripS,gripY}
}
export const ranks=['D','C','B','A','S','GOLDEN']
/** Reference point for the authored press motion, its pedestal and all finish FX. */
export function podiumOrigin(e:Event) {
  return e.kind==='rope'||e.kind==='shutters'
    ?{s:e.targets.at(-1)!.s-CLIMB.end,y:e.top-CLIMB.height}
    :{s:e.edge,y:e.y}
}
export function clockText(sec:number) {
  const n=Math.max(0,Math.round(sec*100))
  return String(Math.floor(n/6000)).padStart(2,'0')+':'+String(Math.floor(n/100)%60).padStart(2,'0')+'.'+String(n%100).padStart(2,'0')
}
