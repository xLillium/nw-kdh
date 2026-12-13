import * as T from 'three/webgpu'
import { surface, type Context } from './Art'
import { TAU, type Region } from './Kit'
import { gateMass } from '../run/station'

/** One shared print and LED sheet for the river invitational. The fan UV
 * follows the radius of the actual folding surface, with one rib per pleat. */
function frame(x:number,y:number,w:number,h:number):Region{
  return [(x+2)/2048,1-(y+h-2)/1024,(w-4)/2048,(h-4)/1024]
}
export const STAMP={
  fan:frame(0,0,1024,640),
  mass:(i:number)=>frame(1024,128*i,512,128),
  train:frame(1536,0,512,128),station:frame(1536,128,512,128),
  word:frame(1536,256,512,128),departure:frame(1024,384,1024,256),
  lights:frame(0,640,1024,384),car:frame(1024,640,512,256),sticker:frame(1536,640,512,256),
  route:frame(1024,896,1024,128),
}
function label(g:Context,word:string,x:number,y:number,h:number,w:number,col:string,korean=false){
  g.font=korean?h+'px Hangul':'italic 800 '+h+'px Sprint'
  g.textAlign='center';g.textBaseline='middle'
  g.fillStyle=col;g.fillText(word,x,y,w)
}
function peony(g:Context,x:number,y:number,scale:number){
  g.save()
  g.translate(x,y);g.scale(scale,scale*1.235)
  for(let i=0;i<17;i++){
    g.rotate(TAU/17)
    const length=107+17*Math.sin(i*25.43)
    g.fillStyle=i%3?'#00716c':'#074259'
    g.beginPath();g.moveTo(-26,35);g.quadraticCurveTo(-31,81,-13,length)
    g.bezierCurveTo(6,84,38,86,17,13);g.closePath();g.fill()
    g.strokeStyle=i%3?'#7fe7ae':'#67aea9';g.lineWidth=2
    g.beginPath();g.moveTo(-13,length);g.lineTo(5,59);g.stroke()
  }
  for(let n=0;n<5;n++){
    const count=11-n
    for(let i=0;i<count;i++){
      g.rotate(TAU/count)
      const height=(90-14*n)*(1+Math.sin(i*17.64+n)*.094)
      const rad=height*.51
      const gradient=g.createLinearGradient(0,-height*.42,0,-height)
      gradient.addColorStop(0,'#c10a5e');gradient.addColorStop(.71,n%2?'#ff3e86':'#ff699f')
      gradient.addColorStop(1,'#ffd3c4')
      g.fillStyle=gradient;g.strokeStyle='#8c0c5a';g.lineWidth=2.1
      g.beginPath();g.moveTo(0,-height*.21)
      g.bezierCurveTo(-rad,-height*.51,-rad,-height*1.13,0,-height*.934)
      g.bezierCurveTo(rad*.42,-height*1.079,rad*.96,-height*.68,0,-height*.21)
      g.stroke();g.fill()
    }
    g.rotate(.215)
  }
  for(let i=0;i<13;i++){
    g.rotate(TAU/13);g.fillStyle='#ffcb62'
    g.beginPath();g.arc(i%2?7:13,0,3.8,0,TAU);g.fill()
  }
  g.restore()
}
function fabric(g:Context){
  const dye=g.createLinearGradient(0,0,0,640)
  dye.addColorStop(0,'#b62862');dye.addColorStop(.043,'#ff278b');dye.addColorStop(.174,'#ff5fac')
  dye.addColorStop(.175,'#ffc898');dye.addColorStop(.19,'#ffedcb');dye.addColorStop(.45,'#f3d9bb')
  dye.addColorStop(.666,'#c8d0b1');dye.addColorStop(.77,'#7db3a3');dye.addColorStop(1,'#133246')
  g.fillStyle=dye;g.fillRect(0,0,1024,640)
  for(let i=0;i<70;i++){
    g.strokeStyle=i%3?'#ffdf9a97':'#b1156297';g.lineWidth=3.54
    g.beginPath();g.moveTo(15*i,110);g.quadraticCurveTo(3+15*i,59,15*i-13,12+Math.sin(i*13.9)*11);g.stroke()
  }
  peony(g,213,268,1.14);peony(g,809,268,1.14);peony(g,512,279,1.428)
  for(let i=0;i<24;i++){
    g.fillStyle=i%2?'#391b452f':'#faf2ba23';g.fillRect(i*1024/24,0,1024/24,640)
    g.fillStyle='#af824266';g.fillRect(i*1024/24,91,3,548)
    g.fillStyle='#fffde698';g.fillRect(i*1024/24+3,91,1,548)
    g.fillStyle='#152a3a';g.fillRect(i*1024/24,455+31*(i%2),9,185)
  }
  g.strokeStyle='#f8c662';g.lineWidth=5
  g.beginPath();g.moveTo(0,442);g.lineTo(1024,442);g.stroke()
}
function signage(g:Context){
  for(let i=0;i<3;i++){
    label(g,gateMass(i)+' KG',1280,68+128*i,118,419,'#ffffff')
  }
  for(const [i,name] of ['급 행','청 담','한강'].entries()){
    g.save();g.translate(1536,128*i)
    g.fillStyle=i===1?'#e7ebf2':'#101a2d';g.fillRect(0,0,512,128)
    const color=i===0?'#ffbc47':i===1?'#202737':'#91ffce'
    label(g,name,117,69,76,184,color,true)
    label(g,['EXPRESS','CHEONGDAM','HANGANG'][i],357,68,61,243,color)
    if(i!==1){
      for(let x=0;x<512;x+=4)for(let y=0;y<128;y+=4){g.fillStyle='#08091698';g.fillRect(x,y,2,2)}
    }
    g.restore()
  }
  g.save();g.translate(1024,384)
  g.fillStyle='#101731';g.fillRect(0,0,1024,256)
  g.fillStyle='#929c0c';g.fillRect(0,99,1024,67)
  g.fillStyle='#e2f1e7';g.beginPath();g.roundRect(231,14,562,228,104);g.fill()
  label(g,'청담',512,102,120,350,'#102046',true)
  label(g,'CHEONGDAM',512,194,44,395,'#102046')
  for(const x of [115,909]){
    g.fillStyle='#eefae1';g.beginPath();g.arc(x,133,83,0,TAU);g.fill()
    g.fillStyle='#829517';g.beginPath();g.arc(x,133,76,0,TAU);g.fill()
    label(g,'7',x,136,107,79,'white')
  }
  g.restore()
  // Light through two layers of windows, with grab straps and a route strip.
  g.save();g.translate(0,640)
  const grad=g.createLinearGradient(0,0,0,384)
  grad.addColorStop(0,'#586384');grad.addColorStop(.16,'#e3daad');grad.addColorStop(.205,'#fffada')
  grad.addColorStop(.3,'#e6bba1');grad.addColorStop(.79,'#99799b');grad.addColorStop(1,'#393354')
  g.fillStyle=grad;g.fillRect(0,0,1024,384)
  for(let i=0;i<5;i++){
    g.fillStyle='#3d516b';g.beginPath();g.roundRect(-42+i*226,188,194,257,22);g.fill()
    g.fillStyle='#202e57';g.beginPath();g.roundRect(-36+i*226,193,182,242,22);g.fill()
    g.fillStyle='#bb9e86';g.fillRect(94+i*226,0,12,386)
    g.fillStyle='#f4ddc6';g.fillRect(94+i*226,0,4,386)
  }
  g.fillStyle='#2c3d53';g.fillRect(0,36,1024,7)
  for(let i=0;i<8;i++){
    const x=58+i*132;g.lineWidth=8
    g.strokeStyle='#47506a';g.beginPath();g.moveTo(x,38);g.lineTo(x,102);g.lineTo(x-25,142)
    g.lineTo(x+25,142);g.lineTo(x,102);g.stroke()
  }
  g.fillStyle='#777fac58'
  for(let x=-403;x<1300;x+=435){
    g.beginPath();g.moveTo(x,0);g.lineTo(x+265,0);g.lineTo(x+60,384);g.lineTo(x-205,384);g.fill()
  }
  g.restore()
  label(g,'7025',1280,772,187,372,'#132747')
  label(g,'HANGANG',1792,721,104,475,'#ffd957')
  label(g,'EXPRESS',1792,827,101,454,'white')
  g.fillStyle='#152139';g.fillRect(1024,896,1024,128)
  label(g,'07     /     HANGANG     EXPRESS',1536,964,67,912,'#deff9c')
}
export function prints(){
  const ink=surface(2048,1024,g=>{fabric(g);signage(g)})
  const sheet=new T.MeshBasicNodeMaterial({map:ink,vertexColors:true,alphaTest:.47,polygonOffset:true,
    polygonOffsetFactor:-.51,polygonOffsetUnits:-1})
  sheet.name='Express • screen print'
  return {sheet,dispose(){ink.dispose();sheet.dispose()}}
}
