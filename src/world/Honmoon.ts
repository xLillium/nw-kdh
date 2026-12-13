import * as T from 'three/webgpu'
import { color, cos, dot, float, fract, fwidth, length, max, mix, normalize, positionLocal,
  pow, sin, smoothstep, texture, vec2, vec3 } from 'three/tsl'
import type { Course } from '../run/courses'
import type { Finishes } from './Finishes'
import { TAU, PI } from './Kit'
import { surface } from './Art'

/** Ink separations for an eight-petal dancheong ceiling. Each channel is a
 * different thread. Pigment, gilding, movement and the travelling light front
 * are evaluated in the sky shader, so the distance stays crisp at every zoom. */
export function flowerMask(){
  return surface(2048,2048,g=>{
    g.fillStyle='black';g.fillRect(0,0,2048,2048)
    g.translate(1024,1024)
    g.globalCompositeOperation='lighter'
    const ink=['#ff0000','#00ff00','#0000ff']
    const stroke=(c:number,w=3,opacity=1)=>{
      g.globalAlpha=opacity;g.strokeStyle=ink[c];g.lineWidth=w;g.stroke();g.globalAlpha=1
    }
    const circle=(r:number,c:number,w=2.8,x=0,y=0)=>{
      g.beginPath();g.arc(x,y,r,0,TAU);stroke(c,w)
    }
    const jewel=(r:number,w:number,h:number,c:number,n=3)=>{
      g.beginPath();g.moveTo(0,r-h)
      g.quadraticCurveTo(0,r-h*.13,w,r)
      g.quadraticCurveTo(0,r+h*.13,0,r+h)
      g.quadraticCurveTo(0,r+h*.13,-w,r)
      g.quadraticCurveTo(0,r-h*.13,0,r-h)
      stroke(c,n)
    }
    function repeat(n:number,f:()=>void,phase=0){
      g.save();g.rotate(phase)
      for(let j=0;j<n;j++){f();g.rotate(TAU/n)}
      g.restore()
    }
    const petal=(base:number,tip:number,r:number,c:number,w:number,opacity=1)=>{
      const h=tip-base
      g.beginPath();g.moveTo(0,base)
      g.bezierCurveTo(-r*.34,base+h*.21,-r,base+h*.27,-r,base+h*.51)
      g.bezierCurveTo(-r,base+h*.8,-r*.33,tip-h*.25,0,tip)
      g.bezierCurveTo(r*.33,tip-h*.25,r,base+h*.8,r,base+h*.51)
      g.bezierCurveTo(r,base+h*.27,r*.34,base+h*.21,0,base)
      stroke(c,w,opacity)
    }
    g.lineJoin='round'
    circle(54,1,6);circle(67,2);circle(80,0)
    repeat(8,()=>{
      petal(80,160,40,2,4.7);petal(93,143,24,0,2.4)
      jewel(118,9,14,1)
    })
    repeat(8,()=>{
      jewel(161,23,37,0,3.8)
      circle(7.5,2,2.5,0,165)
    },PI/8)
    repeat(8,()=>{
      // A folded edge over a double-lobed lotus.
      g.beginPath();g.moveTo(-72,171)
      g.bezierCurveTo(-132,239,-81,308,-42,307)
      g.quadraticCurveTo(-14,310,0,343)
      g.quadraticCurveTo(14,310,42,307)
      g.bezierCurveTo(81,308,132,239,72,171)
      stroke(1,4.6)
      petal(171,314,63,0,3.3)
      jewel(244,30,54,2)
      const side=()=>{
        g.beginPath();g.moveTo(22,169);g.bezierCurveTo(97,207,14,277,49,288);stroke(1,2.8)
      }
      side();g.save();g.scale(-1,1);side();g.restore()
    })
    repeat(8,()=>{
      circle(101,2,3.8,0,363)
      circle(89,0,2.4,0,363)
      petal(281,442,44,1,3.7)
      jewel(361,25,48,1,2)
      for(const d of [-1,1]){
        g.save();g.scale(d,1)
        g.beginPath();g.moveTo(0,467)
        g.bezierCurveTo(47,557,187,479,194,365)
        g.bezierCurveTo(182,350,157,353,122,386);stroke(2,3.5)
        g.restore()
      }
    },PI/8)
    repeat(8,()=>{
      petal(355,726,162,0,4)
      petal(393,692,127,1,2.7)
      jewel(522,38,78,2)
      for(let i=0;i<5;i++){
        for(const d of [-1,1]){
          g.beginPath();g.moveTo(36*d,380+19*i)
          g.bezierCurveTo((228-i*12)*d,505,(-10+i*20)*d,555,0,805+i*14)
          stroke(i%2,1.9,.68-i*.083)
        }
      }
      circle(10,1,4,0,727)
      jewel(809,27,53,0)
    })
    repeat(8,()=>{
      petal(476,935,191,2,3.1)
      petal(511,909,143,1,2.5)
      jewel(676,78,141,1,3)
      jewel(676,39,77,2,2.1)
      for(let i=0;i<9;i++){
        const w=i*6
        g.beginPath();g.moveTo(0,898+i*11)
        g.bezierCurveTo(63+w,918,204+w,654-w,273+w,632)
        stroke(i%3,1.85,.56-i*.04)
        g.beginPath();g.moveTo(0,898+i*11)
        g.bezierCurveTo(-63-w,918,-204-w,654-w,-273-w,632)
        stroke(i%3,1.85,.56-i*.04)
      }
    },PI/8)
  },false)
}

/** The sky is a hemisphere, moving with the camera. The rosette is projected
 * onto it in a tilted tangent plane. The second layer consists of contour lines
 * of an evolving continuous 3D field, with no equirectangular seam overhead. */
export function honmoon(f:Finishes,c:Course,parent:T.Object3D) {
  const {flow,gold,now}=f.optics
  const p=normalize(positionLocal)
  const altitude=[.348,.435,.346,.417][c.site]
  const bearing=[-.335,-.294,.014,-.238][c.site]
  const reveal=smoothstep(.11,1.56,f.sealAge)
  const portrait=smoothstep(1.8,2.93,f.sealAge)
  const heading=mix(float(bearing),portrait.mul(.08).sub(.159),reveal)
  const rise=mix(float(altitude),float(.346).sub(portrait.mul(.244)),reveal)
  const az=sin(heading),cz=cos(heading)
  const ca=cos(rise),sa=sin(rise)
  const centre=vec3(az.mul(ca),sa,cz.negate().mul(ca))
  const h=vec3(cz,0,az)
  const v=vec3(az.negate().mul(sa),ca,cz.mul(sa))
  const z=dot(p,centre)
  const scale=mix(float([.985,.703,.671,.745][c.site]),float(1.04),reveal)
  const u=dot(p,h).mul(scale)
  const a=dot(p,v).mul(scale).mul(mix(float(1.52),float(1),reveal))
    .add(u.mul(.157).mul(reveal.oneMinus()))
  const t=now.mul(.019)
  const coords=vec2(u.mul(cos(t)).sub(a.mul(sin(t))),u.mul(sin(t)).add(a.mul(cos(t))))
  const st=coords.add(.5)
  const radius=length(coords)
  const flower=texture(f.lotus,st).rgb
  const soft=texture(f.lotus,st).level(float(3.4)).rgb
  const s=flower.add(soft.mul(1.15))
  const ring=smoothstep(.89,1,cos(radius.mul(25.1).sub(now.mul(1.53))))
  const bright=color(0x7dffff).mul(s.y)
  const magenta=color(c.site===2?0xff1563:0xff37c5).mul(s.x)
  const indigo=color(0x9861ff).mul(s.z)
  const repaired=smoothstep(.03,1.08,f.sealAge)
  const colour=c.site===2?gold.mul(.52).add(repaired.mul(.48)):gold
  const pearl=mix(magenta.add(bright).add(indigo),
    s.x.mul(vec3(1,.26,.038)).add(s.y.mul(vec3(1,.9,.42))).add(s.z.mul(vec3(.94,.49,.089))),colour)
  const edge=smoothstep(.26,.473,radius).oneMinus()
  const strength=smoothstep(.53,.86,z).mul(edge.mul(.68).add(.32))
  const heart=pow(max(float(.0001),float(1).sub(radius.mul(3.55))),4)
  const heat=vec3(.045,.15,.22).mul(edge).add(vec3(.21,.85,1.24).mul(heart))
  const aura=mix(heat,heat.bgr.mul(vec3(1.33,.68,.39)),gold)
  const primary=pearl.mul(ring.mul(.37).add(.73)).mul(edge.add(.4))
    .add(aura).mul(strength).mul(flow.mul(.25).add(.34))
  const x=p.x,y=p.y,w=p.z
  const warp=sin(y.mul(8.7).add(x.mul(7.6)).add(w.mul(9)).add(t.mul(3))).mul(1.62)
  const transverse=sin(w.mul(11).add(x.mul(4)).sub(y.mul(8.5)).add(warp))
  const line=cos(x.mul(11).add(w.mul(9.46)).sub(y.mul(4.32)).add(transverse.mul(.91)))
    .add(sin(y.mul(9.11).add(w.mul(9)).sub(transverse.mul(1.37))).mul(.79))
    .add(warp.mul(.21)).mul(4.56).sub(t.mul(2.59))
  const width=fwidth(line).clamp(.015,.38)
  const dist=fract(line).sub(.5).abs()
  const pulse=smoothstep(.54,.91,sin(line.mul(.48).add(now.mul(.27))))
  const core=smoothstep(.017,width.mul(.83).add(.066),dist).oneMinus().div(width.mul(6).add(.85))
  const rainbow=mix(color(0x6a52ff),color(0xff1467),warp.mul(.289).add(.5))
  const band=mix(mix(rainbow,color(0x21fffb),pulse),color(0xffc33e),gold)
  const silk=band.mul(core).mul(pulse.mul(.17).add(.084)).mul(flow.mul(.46).add(.64))
  // The gold advances over the dome from the centre of the blossom. The
  // trailing line stays hair-thin and no full-frame flash is required.
  const travel=f.sealAge.mul(.67)
  const front=travel.sub(radius)
  const gate=smoothstep(.024,.18,f.sealAge).mul(smoothstep(1.13,1.66,f.sealAge).oneMinus())
  const ribbon=smoothstep(.003,.026,front.abs()).oneMinus().mul(.79)
    .add(smoothstep(.002,.009,front.sub(.055).abs()).oneMinus().mul(.47))
    .add(smoothstep(.006,.176,front.abs()).oneMinus().mul(.18))
  const wave=gate.mul(ribbon).mul(smoothstep(-.76,.41,z))
  const pulseLight=vec3(1.9,1.36,.355).mul(wave).mul(c.site===2?1:.53)
  // Let the middle of the flower fall into shadow during the salute. The
  // arcing contour catches the five-colour light while the face stays clear.
  const arc=smoothstep(.015,.205,p.y)
  const halo=smoothstep(.061,.235,radius)
  const goldDust=vec3(1,.534,.061).mul(smoothstep(.012,.029,radius.sub(.285).abs()).oneMinus())
    .mul(reveal).mul(.094)
  const lilac=c.site===3?vec3(.813,.226,1.635):c.site===0?vec3(.83,.28,1.61):c.site===1?vec3(.115,1.23,.94):vec3(1,.317,.062)
  const filigree=flower.r.mul(vec3(1.57,.79,.112))
    .add(flower.g.mul(vec3(1.83,1.34,.297))).add(flower.b.mul(lilac))
    .add(soft.r.mul(vec3(.58,.266,.036))).mul(halo).add(goldDust)
    .mul(strength).mul(smoothstep(.395,.49,radius).oneMinus()).mul(.87)
  const lit=mix(primary.mul([.78,.44,.89,.53][c.site]),filigree,reveal)
  const m=new T.MeshBasicNodeMaterial({side:T.BackSide,transparent:true,blending:T.AdditiveBlending,depthWrite:false,fog:false})
  m.name='Honmoon • lotus and iridescent contours'
  m.colorNode=lit.add(silk.mul([.62,.39,.87,.41][c.site]).mul(reveal.mul(.77).oneMinus()))
    .add(pulseLight).mul(arc)
  const dome=new T.Mesh(new T.SphereGeometry(189,72,25,0,TAU,0,Math.PI*.499),m)
  dome.name='Heavenly seal'
  dome.frustumCulled=false
  dome.renderOrder=-2
  parent.add(dome)
  return m
}
