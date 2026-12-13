import * as T from 'three/webgpu'
import { attribute, color, cos, mix, positionLocal, positionWorld, sin, smoothstep, texture, uv,
  vec3, vertexColor } from 'three/tsl'
import type { Course } from '../run/courses'
import type { Finishes } from './Finishes'
import { Kit, P, intense, type V3 } from './Kit'
import { LAMP } from './Paper'

/** These are staging marks in metres, not evenly spaced decorations.
 * Leave the rings, launch hints, the top rail and the runner's view clear. */
const bridges=[
  {s:19,angle:5.7,height:7.72,sag:3.52,count:14,colour:0xff9f9e},
  {s:64,angle:-7.19,height:8.61,sag:2.4,count:12,colour:0xffdb9f},
  {s:98,angle:-2.3,height:9.85,sag:3.65,count:11,colour:0xff989d},
  {s:125.7,angle:5.66,height:7.89,sag:3.23,count:14,colour:0xffdca9},
  {s:166.2,angle:-6.37,height:8.58,sag:2.63,count:14,colour:0xffb18f},
  {s:208.7,angle:3.4,height:10.73,sag:3.11,count:13,colour:0xffb67d},
  {s:217.8,angle:-6.1,height:12.68,sag:2.27,count:17,colour:0xff8a91},
]

function pendant(k:Kit,m:T.Material,p:V3,r:number,l:number,seed:number,tint:number,compact:boolean) {
  const [x,y,s]=p
  const mark=(flag:number)=>k.mark(m,'pendant',y,-s,seed,flag)
  const c=y-l-r*1.27
  mark(0)
  k.rod(p,[x,c+r*1.14,s],.015,0x603048,m,4)
  for(const d of [-1,1]){
    k.cylinder(x,c+d*r*1.14,s,r*.43,r*.27,0x421f36,m,6)
    if(!compact)k.cylinder(x,c+d*r*1.05,s,r*.475,r*.066,intense(0xffc054,1.53),m,6)
  }
  k.rod([x,c-r*1.21,s],[x,c-r*2.15,s],r*.036,0xe68c47,m,4)
  k.cone(x,c-r*2.32,s,.012,r*.163,r*.76,0xdc3243,m,4)
  if(!compact)k.bulb(x,c-r*1.68,s,.052,.066,.052,intense(0xffb726,2.1),m,5)
  mark(1)
  k.bulb(x,c,s,r,r*1.24,r,intense(tint,3.54),m,compact?7:10,LAMP)
}

/** The chain follows a catenary. The hanger rotates around the attachment
 * point so that its tassel, caps and paper move together in the breeze. */
export function procession(f:Finishes,c:Course){
  const compact=f.optics.hardware.mobile||f.optics.hardware.low
  const m=new T.MeshBasicNodeMaterial()
  m.name='Lantern procession'
  const {now,gold}=f.optics
  const j=attribute('pendant','vec4'),p=positionLocal
  const air=sin(now.mul(1.13).add(j.z)).mul(.091).add(sin(now.mul(2.27).add(j.z.mul(1.9))).mul(.029))
  const y=p.y.sub(j.x),z=p.z.sub(j.y),a=sin(air),b=cos(air)
  m.positionNode=vec3(p.x.add(y.mul(air).mul(.47)),j.x.add(y.mul(b)).sub(z.mul(a)),j.y.add(z.mul(b)).add(y.mul(a)))
  const heat=sin(positionWorld.x.mul(.734).add(now.mul(1.8))).mul(.142).add(.89)
  const ink=texture(f.paperSheet,uv())
  const lit=mix(ink.rgb,ink.rgb.mul(vec3(1.04,1.16,.85)).add(color(0xff9c2c).mul(.15)),gold)
  m.colorNode=vertexColor().rgb.mul(mix(vec3(1),lit.mul(heat),smoothstep(.2,.8,j.w)))
  return {
    add(k:Kit,start:number,end:number){
      for(const row of bridges){
        if(row.s<start||row.s>=end)continue
        const base=(c.events.find(e=>e.end>row.s)??c.events.at(-1)!).y
        const site=(u:number,offset=0):V3=>{
          const x=(u-.5)*2
          const sag=(Math.cosh(x*1.24)-1)/(Math.cosh(1.24)-1)
          return [x*14.27,base+row.height+sag*row.sag+x*.67+offset*(1-sag)*.92,row.s+x*row.angle+offset*.38]
        }
        for(const side of [0,1]){
          const [x,y,s]=site(side)
          k.cylinder(x,(base+y)/2,s,.105,y-base,0x51243c,k.mat.ink,8)
          k.cylinder(x,y-.185,s,.152,.39,0x2a4664,k.mat.ink,8)
          k.cylinder(x,y-.252,s,.154,.064,intense(P.gold,2.16),k.mat.light,8)
          k.bulb(x,y+.156,s,.143,.21,.143,intense(0xffb354,2.35),k.mat.light,6)
        }
        const count=row.count+1
        for(let i=1;i<=count;i++){
          const a=(i-1)/count,b=i/count
          k.rod(site(a),site(b),.036,0x432036,k.mat.ink,5)
          k.rod(site(a,1),site(b,1),.018,0x904137,k.mat.ink,4)
          if(i===count)continue
          const r=.224+(i%3===0?.104:.026)
          const light=i%3===0?0xffdda1:i%2?row.colour:0xff8681
          pendant(k,m,site(b),r,i%3===0?.365:.19,row.s*.083+i*.59,light,compact)
          const [x,y,s]=site(b,1)
          k.bulb(x,y,s,.045,.054,.045,intense(0xffc767,3.1),k.mat.light,5)
        }
      }
    },
    dispose(){m.dispose()},
  }
}
