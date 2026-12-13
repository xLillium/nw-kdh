import * as T from 'three/webgpu'
import { color, cos, float, mix, pow, smoothstep, texture, uv, vec3 } from 'three/tsl'
import type { Course } from '../run/courses'
import type { Finishes } from './Finishes'
import { H, Kit, P, TAU, intense } from './Kit'
import { surface } from './Art'
import { pavilion } from './Architecture'

/** Ink separation for a five-peak performance backdrop. Red stores the
 * gilded edges, green the folded hills, blue the sun and moon. */
function ridges() {
  return surface(1536,384,g=>{
    g.fillStyle='black';g.fillRect(0,0,1536,384)
    g.lineJoin='round';g.lineCap='round'
    const line=(t:string,w:number)=>{g.lineWidth=w;g.strokeStyle=t;g.stroke()}
    for(const dir of [-1,1]){
      g.save();g.translate(768+dir*399,81)
      g.beginPath();g.arc(0,0,41,0,TAU)
      g.fillStyle='#0000ff';g.fill()
      for(const r of [52,58]){g.beginPath();g.arc(0,0,r,0,TAU);line('#b40000',2)}
      g.restore()
    }
    const mountain=(x:number,y:number,d:number,dy:number,w:number)=>{
      g.save();g.translate(x,y)
      g.scale(d*dy,dy)
      const curve=(q:number)=>{
        g.beginPath()
        const k=1-q/353
        g.moveTo(-w*k,357)
        g.bezierCurveTo(-w*.86*k,286*k+q,-129*k,158*k+q,-101*k,127*k+q)
        g.bezierCurveTo(-79*k,101*k+q,-48*k,q,-4*k,q)
        g.bezierCurveTo(45*k,q,56*k,51*k+q,103*k,117*k+q)
        g.bezierCurveTo(135*k,161*k+q,w*.73*k,327*k+q,w*k,357)
      }
      curve(0);g.fillStyle='#006100';g.fill()
      line('#ff3400',6.5)
      for(const p of [22,62,107,165]){
        curve(p)
        g.fillStyle=p===62?'#003400':p===165?'#009100':'#004000';g.fill()
        line(p===107?'#d14800':'#952c00',p===22?2.3:4.7)
      }
      g.restore()
    }
    for(const d of [-1,1]){
      mountain(768+d*555,91,d,1,297)
      mountain(768+d*250,63,d,1.05,299)
    }
    mountain(768,15,1,1.13,245)
    // River scallops break the base into four rows of folded ripples.
    for(let i=0;i<4;i++){
      const y=340+18*i
      for(let j=0;j<=14;j++){
        const x=122*j-(i%2)*61
        for(let l=0;l<3;l++){
          g.beginPath()
          g.moveTo(x-79,y+46+l*9)
          g.quadraticCurveTo(x,y-48+l*9,x+79,y+46+l*9)
          g.fillStyle='#004300';g.fill()
          line(l?'#8f2600':'#ef5100',l?2.2:3.2)
        }
      }
    }
    // Narrow, curling cloud banks at the outer edges.
    for(const d of [1,-1]){
      g.save();g.translate(d===1?0:1536,0);g.scale(d,1)
      for(let i=0;i<4;i++){
        g.beginPath()
        const y=139+i*44
        g.moveTo(0,y)
        g.lineTo(99+i*27,y)
        g.bezierCurveTo(121+i*27,y,121+i*27,y-23,99+i*27,y-23)
        g.lineTo(78+i*17,y-23)
        line(i%2?'#ee5100':'#804a00',3.3)
      }
      g.restore()
    }
  },false)
}

/** A recessed six-leaf LED screen with a tiled eave and lacquered
 * sides. The print stays legible at distance and catches light in beats. */
export function peakHall(f:Finishes,course:Course,compact:boolean) {
  const panel=new T.MeshBasicNodeMaterial()
  panel.name='Namsan • five peaks'
  const ink=ridges()
  const st=uv(),{beat,show,gold}=f.optics
  const image=texture(ink,st)
  const crest=st.x.sub(.5).abs().mul(13.45).add(st.y.mul(1.34))
  const pass=smoothstep(.35,.984,cos(crest.sub(beat.mul(TAU/6))))
  const sweep=pass.mul(show.mul(.92)).add(.69)
  const tint=mix(color(0x102038),color(0x401a2c),gold)
  const copper=mix(color(0x175e6b),color(0xb0590f),gold)
  const base=tint.add(copper.mul(image.g).mul(.81))
  const glint=mix(color(0xffbe55),color(0xffc124),gold).mul(image.r).mul(sweep).mul(1.41)
  const stars=mix(vec3(1.73,2.25,2.33),vec3(2.33,.16,.054),smoothstep(.41,.6,st.x)).mul(image.b)
  const shimmer=pow(st.y.oneMinus().max(.0001),4.6).mul(sweep)
  const joint=smoothstep(.993,.99992,cos(st.x.mul(TAU*6))).mul(.38)
  panel.colorNode=base.add(glint).add(stars).add(vec3(.71,.28,.041).mul(shimmer)).mul(float(1).sub(joint))
  const hall=new Kit(f.roles,'Sun and moon gallery')
  const {paint,metal,light,ink:trim}=f.roles
  const z=-3.985
  pavilion(hall,0,.98,0,18.3,9.37,course,!compact,true)
  hall.box(0,1.76,z+.188,16.75,4.14,.36,0x331933,trim)
  hall.card(0,1.787,z-.013,16.39,4.096,P.white,panel,[0,0,1,1])
  hall.light(0,-.268,z-.126,17.41,.108,.174,0xffb930,3.54)
  hall.light(0,3.877,z-.028,16.89,.062,.105,0xff9349,1.1)
  for(const d of [-1,1]){
    const x=d*8.331
    hall.cylinder(x,1.831,z-.116,.146,4.38,0xad1932,paint,10)
    hall.cylinder(x,-.103,z-.116,.22,.52,0x785775,metal,8)
    for(const y of [.177,3.355,3.53])hall.cylinder(x,y,z-.116,.166,.119,intense(0xffb329,1.42),light,8)
    for(const y of [.49,3.14]){
      hall.box(x,y,z-.282,.314,.314,.034,0xe29d3f,metal,0,H*.5)
      hall.box(x,y,z-.312,.217,.217,.035,0x236664,trim,0,H*.5)
      hall.box(x,y,z-.335,.088,.088,.035,intense(0xffc124,2.8),light,0,H*.5)
    }
  }
  return {hall,dispose(){panel.dispose();ink.dispose()}}
}
