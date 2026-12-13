import * as T from 'three/webgpu'
import { Kit, H, P, intense, type V3 } from './Kit'
import { STAMP } from './MetroArt'
import { decal,DECAL } from './Art'
import type { Course } from '../run/courses'
import type { Run } from '../run/Run'
import { finishLine,serviceTime,trainAt } from '../run/express'
import type { Finishes } from './Finishes'
import { DETAIL_LAYER } from '../render/Optics'

const TRACK_X=-12.132,RAIL=.945,COACH=18.94
const white=0xe6ebec,aluminium=0x9ca9bf,carbon=0x17203e,olive=0x9eae22,teal=0x235268
const lamp=intense(0xffedb5,3.8)
const lit=intense(0xffefda,1.29)

function sideDoor(k:Kit,s:number,ink:T.Material){
  const {metal,paint}=k.mat
  k.box(1.539,2.079,s,.049,2.22,1.706,0x243650,metal)
  for(const d of [-1,1]){
    const z=s+d*.411
    k.box(1.57,2.051,z,.032,2.08,.789,0x93a4b7,metal)
    k.box(1.591,1.65,z,.019,.204,.781,olive,paint)
    k.pad(1.59,2.509,z,.064,.967,.653,.075,carbon,metal)
    k.card(1.623,2.509,z,.584,.867,lit,ink,STAMP.lights,0,H)
    k.box(1.615,1.147,z,.035,.043,.686,P.steel,metal)
    k.box(1.603,1.435,z,.025,.048,.522,P.silver,paint)
    k.box(1.626,2.18,s+d*.171,.021,.034,.108,P.gold,paint)
  }
  k.box(1.593,1.021,s,.15,.058,1.716,P.silver,metal)
  k.light(1.574,3.233,s,.026,.067,.163,0xf0883d,1.95)
}
function windowPair(k:Kit,s:number,ink:T.Material,width=2.383){
  k.pad(1.542,2.511,s,.091,1.067,width,.078,carbon,k.mat.paint)
  k.card(1.593,2.516,s,width-.119,.911,lit,ink,STAMP.lights,0,H)
  k.box(1.597,2.513,s,.048,.958,.035,0x2a3050,k.mat.metal)
  k.box(1.601,2.791,s,.037,.023,width-.055,0x465679,k.mat.metal)
  k.box(1.601,1.973,s,.063,.029,width+.024,P.silver,k.mat.metal)
}
/** A curved three-pane cab, aluminium skirt, wipers, coupler and lanterns.
 * Its clock mark is the front glass, the first point past the buzzer. */
function cab(k:Kit,ink:T.Material){
  const {paint,metal,light,glass}=k.mat
  k.pad(0,2.156,8.981,3.139,2.488,.802,.238,white,metal)
  k.pad(0,.84,8.824,2.709,.846,.747,.129,0x54637b,metal)
  const front=(x:number,y:number,d=0):V3=>[x,y,9.428-.067*x*x+d]
  const strip=(a:number,b:number,q:number)=>{
    const rows:[V3,V3][]=[]
    for(let i=0;i<=12;i++){
      const x=-1.477+2.954*i/12
      rows.push([front(x,a,q),front(x,b,q)])
    }
    return rows
  }
  k.strip(strip(1.967,3.324,0),0x111931,paint)
  k.strip(strip(2.057,3.254,.011),0x6675a5,glass)
  k.strip(strip(1.497,1.702,0),olive,paint)
  k.strip(strip(1.714,1.744,.007),0xe8ed91,paint)
  k.strip(strip(3.342,3.406,.008),0xb8c3d0,metal)
  const ribbon:[V3,V3][]=[]
  for(let i=0;i<=10;i++){
    const u=i/10
    ribbon.push([front(-.062+u*.863,1.506-.51*u*u,.006),front(.322+.799*u,1.507-.51*u*u,.006)])
  }
  k.strip(ribbon,olive,paint,true)
  for(const d of [-1,1]){
    k.pad(d*.981,1.537,9.414,.676,.362,.164,.055,carbon,metal)
    k.box(d*.612,2.623,9.452,.041,1.23,.032,0x15243c,metal)
    k.box(d*1.443,2.649,9.31,.064,1.338,.093,0x17223d,paint)
    for(const n of [-1,1]){
      const x=.974*d+n*.144
      k.cylinder(x,1.543,9.51,.113,.083,0x5c6982,metal,14,H)
      k.cylinder(x,1.543,9.566,.089,.053,lamp,light,14,H)
      k.ring(x,1.543,9.573,.117,.012,intense(P.ice,1.76),light,0,0,12)
    }
    k.box(d*.805,1.242,9.35,.565,.078,.134,aluminium,metal)
    k.rod([d*.193,2.034,9.486],[d*.63,2.48,9.473],.017,0x0b1936,metal,6)
    k.rod([d*.648,2.224,9.487],[d*.69,2.723,9.478],.019,0x0b1936,metal,5)
  }
  k.card(0,3.029,9.485,1.138,.284,lit,ink,STAMP.train,0,Math.PI)
  k.box(0,.73,9.197,.838,.532,.632,0x131930,metal)
  k.cylinder(0,.753,9.529,.161,.283,0x333e54,metal,10,H)
  k.box(0,1.152,9.437,.534,.142,.094,0x1e3b57,metal)
  k.light(0,1.153,9.489,.432,.062,.015,0x9bfe96,2)
  k.box(1.565,2.591,8.4,.039,1.03,1.228,carbon,metal)
  k.card(1.589,2.6,8.399,1.109,.912,0x838fb6,k.mat.decals,decal(DECAL.pattern),0,H)
  k.card(1.574,1.272,8.375,.898,.383,P.white,ink,STAMP.car,0,H)
  k.card(1.561,3.184,7.53,1.304,.33,lit,ink,STAMP.train,0,H)
}
function roof(k:Kit,s:number){
  const {metal}=k.mat
  k.pad(0,3.694,s,2.381,.399,4.42,.09,0x7584a0,metal)
  for(const d of [-1,1]){
    for(let i=0;i<13;i++)k.box(1.198*d,3.702,s-.97+.166*i,.033,.22,.077,carbon,metal)
    k.box(1.2*d,3.668,s+1.714,.054,.116,.64,P.silver,metal)
    k.box(.713*d,3.912,s,.44,.038,3.838,0x8e9db5,metal)
  }
}
function carriage(f:Finishes,ink:T.Material,engine:boolean,small:boolean){
  const k=new Kit(f.roles,engine?'Line 7 • lead car':'Line 7 • carriage')
  const {metal,paint,light}=k.mat
  k.pad(0,2.161,0,3.048,2.493,18.274,.239,white,metal)
  k.pad(0,3.411,0,2.93,.273,18.122,.132,0x9caec6,metal)
  k.box(0,.859,0,2.876,.252,17.832,0x202d42,metal)
  k.box(0,.593,0,2.287,.608,10.36,0x24334d,metal)
  k.box(0,2.103,-9.285,2.296,2.152,.763,0x1c213b,metal)
  // The competition side is fully fitted. Far-side glass sits behind
  // an opaque shell and contributes no pixels from any course camera.
  k.box(1.541,1.65,0,.032,.217,18.077,olive,paint)
  k.box(1.539,1.824,0,.021,.034,18.047,0xeaf38a,paint)
  k.box(1.534,3.281,0,.03,.063,17.694,0x596a87,metal)
  k.light(1.539,3.312,.015,.017,.024,17.826,0xffbd94,1.735)
  for(let i=0;i<3;i++)k.box(1.531,1.168+i*.077,0,.021,.028,17.969,0x6a7995,metal)
  for(const pos of [-6.976,-2.636,1.704,6.044])sideDoor(k,pos,ink)
  for(const pos of [-4.806,-.466,3.874])windowPair(k,pos,ink)
  windowPair(k,-8.486,ink,1.04)
  if(engine)cab(k,ink)
  else windowPair(k,7.986,ink,1.872)
  for(const d of [-1,1]){
    const s=d*6.084
    k.box(0,.579,s,2.525,.417,3.1,0x1a2539,metal)
    for(const q of [-1,1]){
      k.cylinder(0,.381,s+q*.896,.38,1.96,0x142034,metal,12,0,H)
      k.cylinder(1.014,.381,s+q*.896,.257,.117,0x545e73,metal,12,0,H)
      k.cylinder(1.117,.381,s+q*.896,.111,.166,P.steel,metal,9,0,H)
      k.box(1.259,.696,s+.521*q,.222,.263,.421,0x394662,metal)
    }
    k.light(1.453,.885,6.22*d,.041,.046,4.4,P.cyan,.863)
    if(!small)roof(k,s-.229)
  }
  if(!small){
    for(let j=0;j<14;j++)k.box(1.168,.576,-4.134+.62*j,.137,.46,.54,
      j%2?0x354158:0x263953,metal)
    for(let j=0;j<7;j++)k.box(1.221,2.089,-9.136-j*.071,.347,2.18,.042,0x46506c,metal)
    for(const x of [-.7,.7]){
      k.cylinder(x,3.752,0,.137,.415,0x344c6d,metal,7)
      k.box(x,3.827,0,.217,.227,1.616,0x344056,metal)
    }
    // A diamond current collector meets the contact wire at 5.18 m.
    for(const d of [-1,1])for(const x of [-.51,.51]){
      k.rod([x,3.862,.024],[x,4.431,d*1.014],.032,carbon,metal)
      k.rod([x,4.431,d*1.014],[x,5.116,.024],.037,P.steel,metal)
    }
    k.rod([-.751,5.123,0],[.751,5.123,0],.056,carbon,metal)
  }
  k.card(1.591,3.183,-.47,1.387,.315,intense(P.white,1.65),ink,STAMP.word,0,H)
  k.card(1.571,1.327,3.874,.811,.338,P.white,ink,STAMP.car,0,H)
  k.card(1.572,1.27,-4.804,1.665,.294,P.white,k.mat.decals,decal(DECAL.huntr),0,H)
  k.bulb(.871,3.665,8.568,.081,.099,.085,intense(P.red,2.22),light,8)
  return k.bake(false,false)
}

function deck(k:Kit,centre:number,small:boolean){
  const {metal,ink}=k.mat
  const w=4.74,a=centre-12,b=centre+12
  k.box(0,-.496,centre,w,.513,24.016,0x37475c,ink)
  for(const d of [-1,1]){
    const x=d*2.351
    k.box(x,-.57,centre,.225,.774,24.011,teal,metal)
    for(const j of [-1,1]){
      k.box(x,-.571+j*.382,centre,.358,.085,24,P.steel,metal)
      k.box(d*.754,-.088+j*.046,centre,.142,.056,24,0x536985,metal)
    }
    k.rod([d*.754,-.036,a],[d*.754,-.036,b],.043,P.silver,metal,6)
    k.rod([x,.631,a],[x,.631,b],.036,aluminium,metal,6)
    k.rod([x,.417,a],[x,.417,b],.021,teal,metal,5)
    for(let n=0;n<12;n++){
      const z=a+n*2
      k.box(x,.217,z,.049,.836,.051,P.steel,metal)
      k.box(x,-.542,z,.286,.761,.056,0x233d57,metal)
      if(!small)k.box(0,-.182,z,2.49,.129,.229,0x51637c,metal)
      if(n%4===0)k.light(x,-.404,z,.255,.041,.387,P.gold,1.673)
    }
  }
  k.box(0,-1.34,a,w-.7,.841,2.36,0x4a5573,metal)
  k.box(0,-3.43,a,2.07,4.182,1.726,0x566381,ink)
  const height=6.294
  for(const d of [-1,1]){
    const x=d*2.083
    k.box(x,3.103,a,.166,height+.332,.191,0x454764,metal)
    k.box(x,.327,a,.325,.933,.396,0x2b3146,metal)
    k.rod([x,5.144,a],[x*.552,height,a],.063,P.steel,metal,6)
    k.light(x+.091,3.888,a,.041,2.584,.04,d>0?0xffbe88:P.ice,.982)
    k.box(x,height,a,.312,.192,.411,0x23304b,metal)
  }
  k.box(0,height,a,4.236,.151,.221,teal,metal)
  k.box(0,5.754,a,.114,.878,.088,P.silver,metal)
  k.rod([0,5.18,a],[0,5.18,b],.018,0x23233b,ink,5)
  k.rod([-1.961,5.573,a],[-1.961,5.573,b],.022,0x333c56,ink,5)
  if(!small){
    const knot=(t:number):V3=>[0,6.04-.716*t*(1-t)*4,a+24*t]
    for(let i=0;i<8;i++){
      k.rod(knot(i/8),knot((i+1)/8),.013,carbon,ink,4)
      k.rod(knot(i/8),[0,5.18,a+3*i],.008,carbon,ink,4)
    }
  }
}
function roadway(k:Kit){
  const {metal,ink}=k.mat
  const points=(s:number,x:number,h:number):V3=>[x-12.132-.0094*Math.pow(Math.max(0,s-25),2),h+RAIL,s]
  // Upper deck curves away from the competition line, opening the
  // backdrop to the water and the warm horizon at the hanging section.
  for(let z=-38;z<=116;z+=3.5){
    for(const x of [-4.76,-1.94,.97,3.49]){
      k.rail(points(z,x,7.155),points(z+3.5,x,7.155),.504,teal,metal,.891)
      k.rail(points(z,x,6.716),points(z+3.5,x,6.716),.796,0x4c7f92,metal,.111)
    }
    for(const h of [7.78,8.38])k.rail(points(z,3.826,h),points(z+3.5,3.826,h),.113,0x75889b,metal)
    k.rail(points(z,3.878,7.42),points(z+3.5,3.878,7.42),.074,intense(0xffc28a,1.84),k.mat.light)
    k.rail(points(z,3.826,7.713),points(z,3.826,8.446),.054,aluminium,metal)
    for(const d of [-1,1])k.strip([[points(z,-5.337,7.614+.11*d),points(z,3.92,7.614+.11*d)],
      [points(z+3.5,-5.337,7.614+.11*d),points(z+3.5,3.92,7.614+.11*d)]],0x38485c,ink,d<0)
    if((z+38)%21===0){
      const offset=z<40?0:-7
      k.rail(points(z,-2.952+offset,6.705),points(z,-2.952+offset,-5.5),.833,0x6d7991,metal,1.286)
      k.rail(points(z,-2.82+offset,4.794),points(z,2.775,6.671),.315,teal,metal)
      const foot=points(z,3.524,7.8)
      const cap=points(z,3.524,10.647)
      k.rod(foot,cap,.066,aluminium,metal)
      k.rod(cap,points(z,2.56,10.653),.048,aluminium,metal)
      k.bulb(...points(z,2.584,10.598),.228,.065,.114,lamp,k.mat.light,7)
    }
  }
}
function platform(k:Kit,c:Course,print:T.Material){
  const turn=finishLine(c)
  const {metal,paint,light}=k.mat
  const start=turn-35
  for(let index=0;index<9;index++){
    const z=start+index*8.15
    k.box(-17.48,RAIL+.575,z,7.437,1.071,8.182,0x435067,metal)
    k.box(-14.023,RAIL+1.124,z,.493,.045,8.152,P.gold,paint)
    k.box(-17.796,RAIL+2.787,z,.046,3.412,8.166,0x748eac,metal)
    for(let i=0;i<4;i++){
      k.box(-17.731,RAIL+3.408,z-3.024+i*2.03,.095,3.402,.073,0xb6b6b4,metal)
      k.box(-17.731,RAIL+4.91,z,.095,.07,8.145,0xb6b6b4,metal)
    }
    k.box(-15.148,RAIL+3.097,z,.295,4.222,.313,teal,paint)
    for(const d of [-1,1])k.rail([-15.148,RAIL+4.43,z],[-15.148+d*1.448,RAIL+5.416,z],.104,teal)
    k.box(-14.518,RAIL+5.513,z,9.455,.216,8.181,0x243654,metal)
    k.light(-9.752,RAIL+5.56,z,.128,.081,8.14,0xffcc88,1.918)
    k.box(-9.841,RAIL+5.691,z,.26,.532,8.18,0x4d6374,metal)
    for(const x of [-16.59,-14.21,-10.51]){
      k.box(x,RAIL+5.218,z,.199,.213,5.712,0x414359,metal)
      k.box(x,RAIL+5.11,z,.13,.048,5.684,lamp,light)
    }
    if(index%2===0){
      k.box(-9.938,RAIL+4.495,z,.158,1.085,4.118,P.ink,metal)
      k.card(-9.843,RAIL+4.495,z,4.028,.997,lit,print,STAMP.departure,0,H)
      for(const d of [-1,1])k.box(-9.938,RAIL+5.172,z+d*1.734,.084,.625,.067,P.silver,metal)
    }else{
      k.card(-17.652,RAIL+3.105,z,5.26,1.231,lit,print,STAMP.route,0,H)
      k.box(-16.42,RAIL+1.572,z,1.118,.23,3.043,0x473b54,metal)
    }
  }
}

export function expressTrain(f:Finishes,c:Course,parent:T.Object3D,print:T.Material){
  const small=f.optics.hardware.mobile||f.optics.hardware.low
  const root=new T.Group();root.name='Cheongdam Bridge';parent.add(root)
  const structure=new Kit(f.roles,'Twin deck',root)
  roadway(structure)
  const highway=structure.bake(false,false)
  const stop=new Kit(f.roles,'Cheongdam • station',root)
  platform(stop,c,print)
  const station=stop.bake(false,false)
  const line=new Kit(f.roles,'Line 7 • bridge span',root)
  deck(line,0,small)
  const first=line.bake(false,false)
  const track=Array.from({length:Math.ceil(c.length/24)+9},(_,i)=>{
    const link=i?first.clone():first
    link.position.set(TRACK_X,RAIL,72-i*24)
    if(i)root.add(link)
    return link
  })
  const cab=carriage(f,print,true,small),coach=carriage(f,print,false,small)
  const cars=[cab,coach,coach.clone(),coach.clone(),coach.clone()]
  for(const [i,car] of cars.entries()){
    if(i>2)car.traverse(o=>o.layers.set(DETAIL_LAYER))
    root.add(car)
  }
  return (r:Run)=>{
    const time=serviceTime(r)
    const {head,speed}=trainAt(c,time)
    const fade=speed/5.842
    for(let i=0;i<cars.length;i++){
      const car=cars[i],s=head-9.445-COACH*i
      car.visible=s>=r.s-(small?33:61)&&s<=r.s+(small?62:93)
      car.position.set(TRACK_X,RAIL+.012*Math.sin(6.31*time+i)*fade,-s)
      car.rotation.z=.0025*Math.sin(2.41*time+i)*fade
    }
    station.visible=r.s>c.length-112
    highway.visible=r.s<149
    for(const link of track)link.visible=-link.position.z>r.s-56&&-link.position.z<r.s+93
  }
}
