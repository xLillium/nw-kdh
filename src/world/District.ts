import type * as T from 'three/webgpu'
import type { Course } from '../run/courses'
import { createSeededRandom } from '../utils/random'
import { Kit, P, TAU, H, intense, type V3 } from './Kit'
import { decal,DECAL } from './Art'
import type { Finishes } from './Finishes'

type Building={x:number,s:number,w:number,l:number,base:number,crown:number,kind:number,sign:number}
type Level={y:number,scale:number,shift:number}
type Outline=V3[][]

/** Half-corners on both ends make each face continuous. The two samples at
 * the centre of a face sit on opposite ends of a straight section. */
function outline(b:Building,y:number,scale:number,shift:number):Outline {
  const corner=[.28,.074,.16,.037][b.kind]
  const w=b.w*scale/2,l=b.l*scale/2,r=Math.min(w,l)*corner*2
  const rim:Outline=[]
  for(let i=0;i<4;i++){
    const a=H*i,nx=Math.sin(a),nz=Math.cos(a)
    const along=(i%2?l:w)-r,breadth=(i%2?w:l)-r
    const arc:V3[]=[]
    for(const dir of [-1,1]){
      const ox=b.x+shift+breadth*nx+along*dir*nz
      const os=b.s-breadth*nz+along*dir*nx
      for(let j=0;j<=2;j++){
        const theta=a+dir*H*.25*(dir===1?j:2-j)
        arc.push([ox+r*Math.sin(theta),y,os-r*Math.cos(theta)])
      }
    }
    rim.push(arc)
  }
  return rim
}
function façade(k:Kit,b:Building,lo:Level,hi:Level,near:boolean) {
  const h=hi.y-lo.y
  const rim=outline(b,hi.y,hi.scale,hi.shift),base=outline(b,lo.y,lo.scale,lo.shift)
  const colour=[0x71d2ef,0xfd96b3,0xbfafff,0x68b4ff][b.kind]
  for(let side=0;side<4;side++){
    const light=side===0||side===2
    const surface=light?0xefe9ff:0x9cadcf
    const tint=intense(surface,b.kind===2?1.57:1.26)
    const lower=base[side],upper=rim[side]
    // Office floors continue up the whole elevation. Keep the texture
    // density independent of the height of each setback.
    const bottom=(lo.y-b.base)/(b.crown-b.base)
    const top=(hi.y-b.base)/(b.crown-b.base)
    const scale=top-bottom
    const uv=[0,.033,.068,.932,.967,1]
    for(let i=0;i<upper.length-1;i++){
      k.strip([[lower[i],upper[i]],[lower[i+1],upper[i+1]]],tint,k.mat.facades,true,
        [b.kind*.25+.0007+uv[i]*.2486,.005+bottom*.984,(uv[i+1]-uv[i])*.2486,scale*.984])
      if(near){
        k.rod(upper[i],upper[i+1],.091,0x304466,k.mat.ink,5)
        if(b.kind!==3){
          const a=upper[i],z=upper[i+1]
          k.rod([a[0],a[1]-.144,a[2]],[z[0],z[1]-.144,z[2]],.063,intense(colour,.89),k.mat.light,5)
        }
      }
    }
    if(h>12){
      const size=near?.083:.048
      for(const j of [1,4]) k.rod(lower[j],upper[j],size,0x546a99,k.mat.ink,5)
      if(b.kind===2||b.kind===0)k.rod(lower[0],upper[0],size*.73,intense(colour,1.24),k.mat.light,5)
      if(near&&side%2&&b.kind===2) {
        for(let i=1;i<5;i++){
          const spot=(r:V3[]):V3=>[r[2][0],r[2][1],r[2][2]+(r[3][2]-r[2][2])*i/5]
          k.rod(spot(lower),spot(upper),size,0x455483,k.mat.ink,5)
        }
      }
    }
  }
}
function office(k:Kit,b:Building,rand:()=>number,near:boolean) {
  const {x,s,w,l,base,crown:y,kind,sign:d}=b
  const levels:Level[]=[{y:base,scale:1,shift:0}]
  if(kind===0||kind===2){
    levels.push({y:y-(kind===2?9:5.7),scale:kind===2?.86:1,shift:0})
  }
  const last={y,scale:[.87,1,.69,.998][kind],shift:kind===2?-.133*w*d:0}
  levels.push(last)
  for(let j=1;j<levels.length;j++)façade(k,b,levels[j-1],levels[j],near)
  const theX=x+last.shift,rx=last.scale*w,rz=last.scale*l
  k.box(theX,y+.051,s,rx*.89,.13,rz*.897,0x15233e,k.mat.ink)
  const height=Math.min(3.1,rx*.26)
  k.box(theX+rx*.04,y+height/2,s,rx*.56,height,rz*.53,0x101a3c,k.mat.ink)
  if(near){
    for(let j=0;j<4;j++) k.box(theX+rx*.044,y+height*(.26+.2*j),s,
      rx*.56+.07,.159,rz*.53+.082,0x253257,k.mat.ink)
    if(kind===1||kind===0) {
      const px=theX+d*rx*.16
      const rise=2.3+rand()*5.4
      for(const [x0,h] of [[px,rise],[px-.41*d,rise*.52],[px+.37*d,rise*.67]]){
        k.rod([x0,y+height,s],[x0,y+height+h,s],.074,0x58638e,k.mat.ink)
      }
      k.bulb(px,y+height+rise,s,.12,.17,.12,intense(P.red,2.4),k.mat.light,6)
    }
    if(b.sign&&kind===1){
      // A setback sign is kept just above the glass return.
      const slab=x-d*(w/2+.24)
      k.box(slab,y-3.1,s,.4,2.51,l*.87,0x09102a,k.mat.ink)
      k.card(slab-d*.205,y-3.1,s,l*.81,2.08,intense(0xffffff,.79),
        k.mat.decals,decal(d<0?DECAL.huntr:DECAL.city),0,-d*H)
    }
  }
}

function spire(k:Kit,x:number,s:number,roof:number) {
  const base=-21,h=roof-base,w=12.4
  const b={x,s,w,l:14,base,crown:roof,kind:0,sign:0}
  const profile=[[0,1.54],[.39,1.16],[.73,.86],[.93,.53],[1,.34]].map(([t,q])=>({y:base+h*t,scale:q,shift:0}))
  for(let i=1;i<profile.length;i++) {
    const low=profile[i-1],top=profile[i]
    façade(k,b,low,top,true)
    for(const d of [-1,1]){
      const fin=(l:Level):V3=>[x+d*w*l.scale*.433,l.y,s-5.3*l.scale]
      k.rail(fin(low),fin(top),.26,0x535aa1,k.mat.ink)
      const crest=(l:Level):V3=>[x+d*w*l.scale*.437,l.y,s-5.5*l.scale]
      k.rod(crest(low),crest(top),.081,intense(P.ice,1.82),k.mat.light,5)
    }
  }
  for(const d of [-1,1]){
    k.rail([x+1.67*d,roof-4.1,s],[x+2.32*d,roof+4.57,s],.42,0x31305d,k.mat.ink,3.8)
    k.rod([x+1.71*d,roof-4.26,s-1.95],[x+2.36*d,roof+4.53,s-1.95],.103,intense(0xff9bdd,2.42),k.mat.light)
    k.bulb(x+2.32*d,roof+4.77,s,.16,.14,.16,intense(P.red,3),k.mat.light,7)
  }
}
function pine(k:Kit,x:number,y:number,s:number,height:number,r:()=>number) {
  const branches:[V3,V3][]=[]
  const bark=0x10213a
  let trunk:V3=[x,y,s]
  for(let j=0;j<5;j++){
    const knot:V3=[x+(r()-.5)*.81,y+height*(.41+j*.135),s+(r()-.5)*.91]
    k.rod(trunk,knot,.31-j*.043,bark,k.mat.ink,6)
    const a=r()*TAU
    for(const d of [1,-1]){
      const radius=height*(.15+.142*r())*(1-j*.098)
      const tip:V3=[knot[0]+d*Math.sin(a)*radius,knot[1]+.9*r(),knot[2]+d*Math.cos(a)*radius]
      branches.push([knot,tip])
    }
    trunk=knot
  }
  for(const [a,b] of branches){
    k.rod(a,b,.127,bark,k.mat.ink,5)
    for(let l=0;l<3;l++){
      const colour=[0x081d2c,0x0b2b3d,0x134253][l]
      const radius=(.146+.084*r())*height*(1-l*.16)
      k.bulb(b[0]+r()-.5,b[1]+l*.296,b[2]+r()-.5,radius,.52,radius*.98,colour,k.mat.ink,5)
    }
  }
}

/** District-specific parallax directly outside the translucent upper bowl. */
export function city(f:Finishes,c:Course,parent:T.Object3D) {
  if(c.site===3)return
  const k=new Kit(f.roles,'City • '+c.district,parent)
  const rnd=createSeededRandom(348+39*c.id)
  const compact=f.optics.hardware.mobile||f.optics.hardware.low
  for(const d of [-1,1]){
    const spacing=c.id===0?16.8:c.id===1?36:24
    for(let s=-46; s<=c.length+73; s+=spacing) {
      const y=c.events.find(e=>e.end>s)?.y??c.events.at(-1)!.y
      const close=c.id===0
      const dist=close?29+rnd()*17:46+rnd()*21
      const base=y-22
      const crown=y+(close?8+rnd()**1.8*31:c.id===1?rnd()*11-2:rnd()*19-4)
      const kind=Math.floor(rnd()*4)
      const x=d*dist,w=7.8+rnd()*7.2,l=8.4+rnd()*6.48
      office(k,{x,s,w,l,base,crown,kind,sign:d},rnd,close&&dist<40)
      if(c.id===1){
        const z=s+18.7*rnd()
        pine(k,d*(23+rnd()*7),y+1,z,7+rnd()*8,rnd)
        if(!compact)pine(k,d*(27+rnd()*6),y+1,s+19,6+rnd()*8,rnd)
      }
    }
  }
  if(c.id===0){
    spire(k,-27,88,30)
    spire(k,43,c.length+35,43)
  }
  return k.bake(false,false)
}
