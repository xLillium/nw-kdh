import * as T from 'three/webgpu'
import { type Region, TAU } from './Kit'
import { createSeededRandom } from '../utils/random'
import { resource } from '../utils/resources'

export type Context=CanvasRenderingContext2D
export function surface(w:number,h:number,paint:(g:Context)=>void,colour=true,repeat=false) {
  const c=document.createElement('canvas')
  c.width=w;c.height=h
  const g=c.getContext('2d',{alpha:true})!
  paint(g)
  const tex=new T.CanvasTexture(c)
  if(colour)tex.colorSpace=T.SRGBColorSpace
  if(repeat)tex.wrapS=tex.wrapT=T.RepeatWrapping
  tex.anisotropy=4
  return tex
}

function backdrop(g:Context,c1:string,c2:string) {
  const grd=g.createLinearGradient(0,0,500,118)
  grd.addColorStop(0,c1);grd.addColorStop(1,c2)
  g.fillStyle=grd;g.fillRect(0,0,512,128)
  g.fillStyle='#10102944'
  for(let i=0;i<512;i+=12)for(let y=0;y<129;y+=8){
    g.beginPath();g.arc(i+y%16,y,1.9,0,TAU);g.fill()
  }
  g.save();g.transform(1,0,-.55,1,62,0)
  for(const x of [0,18,40,436,470]){g.fillStyle='#fff4';g.fillRect(x,0,x===436?27:9,128)}
  g.restore()
}
function burst(g:Context,x:number,y:number,r:number,c:string) {
  g.fillStyle=c
  g.beginPath();g.moveTo(x,y-r)
  for(let i=1;i<=4;i++)g.quadraticCurveTo(x,y,x+Math.sin(i*Math.PI/2)*r,y-Math.cos(i*Math.PI/2)*r)
  g.fill()
}
function type(g:Context,text:string,x:number,y:number,size:number,width:number,color='#ffffff',hangul=false) {
  g.font=hangul?size+'px Hangul':'italic 800 '+size+'px Sprint, sans-serif'
  g.textAlign='center';g.textBaseline='middle'
  g.fillStyle=color;g.fillText(text,x,y,width)
}
function wordmark(g:Context,name:string,colour='#ffffff'){
  type(g,name,252,65,112,409,'#131034')
  type(g,name,248,60,112,409,colour)
  burst(g,460,35,18,'#fff686')
}
export const DECAL={
  rush:0,huntr:1,city:2,cheer:3,seoul:4,rumi:5,live:6,tower:7,logo:8,flash:9,
  line:10,arrows:11,danger:12,launch:13,finish:14,brand:15,num:16,
  step:24,fan:25,door:26,run:27,night:28,smile:29,pattern:30,grip:31,
  stepIcon:32,seal:33,flame:34,drop:35,wall:36,mega:37,gold:38,high:39,
  banner:40,photo:42,nightPhoto:44,star:46,
}
export function decal(i:number,w=1,h=1):Region {
  return [(i%4)*.25+.001,1-(Math.floor(i/4)+h)*.0625+.001,w*.25-.002,h*.0625-.002]
}

export function paintGraphics(art:HTMLImageElement,logo:HTMLImageElement) {
  return surface(2048,2048,g=>{
    for(let i=0;i<40;i++) {
      g.save();g.translate((i%4)*512,Math.floor(i/4)*128)
      g.beginPath();g.rect(0,0,512,128);g.clip()
      if(i<10) {
        const txt=['NINJA RUSH','HUNTR/X','SEOUL','루미  화이팅','서울','RUMI','ON AIR','NAMSAN','NINJA RUSH','HUNTR/X'][i]
        const dark=['#720735','#251486','#0b1c42','#9b1246','#08186b','#371164','#891031','#090029','#3a1341','#0d0a30'][i]
        const light=['#fa116f','#a935ed','#0087a1','#f4448e','#4564ff','#de2065','#ff6018','#4b0690','#ff2734','#2783af'][i]
        backdrop(g,dark,light)
        if(i===3||i===4)type(g,txt,256,76,92,415,'#fff5fb',true)
        else wordmark(g,txt,i===6||i===9?'#ffeb69':'#ffffff')
      } else if(i===10||i===12||i===30) {
        const c=i===12?'#ffbb19':'#ffffff'
        g.transform(1,0,-.48,1,22,0);g.fillStyle=c
        for(let x=-32;x<600;x+=55)g.fillRect(x,6,i===30?6:25,115)
      } else if(i===11||i===13||i===15) {
        g.strokeStyle='#fff';g.lineJoin='miter';g.lineWidth=i===15?6:18
        for(let j=0;j<3;j++){
          g.beginPath();g.moveTo(40,56+j*30);g.lineTo(256,11+j*30);g.lineTo(472,56+j*30);g.stroke()
        }
      } else if(i===14) {
        for(let x=0;x<16;x++)for(let y=0;y<4;y++)if((x+y)%2){g.fillStyle='#fff';g.fillRect(x*32,y*32,32,32)}
      } else if(i>=16&&i<24) {
        type(g,'0'+(i-15),256,61,154,200)
      } else if(i>=24&&i<32){
        const txt=['RUN   /   01','팬  •  라이트','HUNTR/X','NINJA RUSH','SEOUL','RUMI','', 'GRIP'][i-24]
        type(g,txt,256,66,119,479,'#fff',i===25)
      } else {
        const color='#fff'
        if(i===32){
          // Engraved cloud bands keep the traverse panels readable
          // behind an extended arm and turn in the direction of travel.
          g.strokeStyle=color
          for(let j=0;j<14;j++){
            g.lineWidth=j%4===0?2.36:1.04
            g.beginPath()
            g.moveTo(5,104-j*6.9)
            g.bezierCurveTo(83,101-j*8.46,111,12+j*4,198,28+j*4)
            g.bezierCurveTo(268,47+j*6,246,97-j*1.52,314,93-j*4.5)
            g.bezierCurveTo(381,89-j*5.25,428,12+j*7.82,508,22+j*6.47)
            g.stroke()
          }
        }else if(i===33){
          g.translate(256,64)
          for(const d of [1,-1]){
            g.save();g.scale(d,1)
            g.strokeStyle=color;g.lineWidth=5
            g.beginPath();g.moveTo(62,0);g.lineTo(196,0);g.stroke()
            g.fillStyle=color
            for(let j=0;j<3;j++){
              const s=186+j*16
              g.beginPath();g.moveTo(s,-12);g.lineTo(s+9,-12);g.lineTo(s-1,12);g.lineTo(s-10,12);g.closePath();g.fill()
            }
            g.restore()
          }
          for(let j=0;j<8;j++){
            g.rotate(TAU/8)
            g.beginPath();g.moveTo(0,-12);g.quadraticCurveTo(-15,-27,0,j%2?-44:-55)
            g.quadraticCurveTo(15,-27,0,-12)
            g.lineWidth=3.63;g.stroke()
          }
          burst(g,0,0,14,color)
        } else {
          const label=['','','FLOW','DROP','4.25 M','MEGA','GOLDEN','5.64 M'][i-32]
          type(g,label,256,65,132,425,color)
        }
      }
      g.restore()
    }
    function board(x:number,y:number,face:boolean,reverse:boolean) {
      g.save();g.translate(x,y)
      g.beginPath();g.rect(0,0,1024,384);g.clip()
      const a=reverse?'#0c1144':'#260842',b=reverse?'#16bcdf':'#f50a77'
      const grad=g.createLinearGradient(50,380,763,0)
      grad.addColorStop(0,a);grad.addColorStop(1,b)
      g.fillStyle=grad;g.fillRect(0,0,1024,384)
      if(face) {
        const w=art.naturalWidth,h=art.naturalHeight
        g.drawImage(art,.355*w,.09*h,.61*w,.57*h,0,0,1024,540)
        const fade=g.createLinearGradient(0,0,545,0)
        fade.addColorStop(0,a);fade.addColorStop(1,'#11103300')
        g.fillStyle=fade;g.fillRect(0,0,590,384)
      }
      for(let j=0;j<8;j++){
        g.fillStyle=reverse?'#02ebff55':'#f0188955'
        g.beginPath();g.moveTo(988-j*22,0);g.lineTo(1050-j*22,0);g.lineTo(882-j*26,384);g.lineTo(858-j*26,384);g.fill()
      }
      if(face) {
        g.save();g.translate(261,191);g.rotate(-.07)
        type(g,'HUNTR/X',-86,-95,54,203,'#ffe876')
        type(g,'RUMI',0,14,251,487,'#ffffff')
        type(g,'루미',164,118,63,124,'#ffbade',true)
        burst(g,210,-85,41,'#ffe64c');g.restore()
      } else {
        for(let j=0;j<5;j++) {
          g.strokeStyle='#e7eaff33';g.lineWidth=5;g.beginPath();g.ellipse(517,172,425,126+j*9,-.26,0,TAU);g.stroke()
        }
        const w=logo.naturalWidth/logo.naturalHeight*395
        g.drawImage(logo,512-w/2,-5,w,395)
        burst(g,158,237,42,'#e1fcff')
        burst(g,850,122,53,'#fff67e')
      }
      g.fillStyle='#07092147'
      for(let i=0;i<384;i+=4)g.fillRect(0,i,1024,1)
      g.restore()
    }
    board(0,1280,false,false);board(1024,1280,true,false)
    board(0,1664,true,true);board(1024,1664,false,true)
  })
}

/** Layered microtexture for woven vinyl surfaces and rain ripples.
 * A power-of-two torus lets both normal maps repeat without a seam. */
export function detailMap(seed:number,noise=false) {
  const rng=createSeededRandom(seed),n=256
  const data=new Uint8Array(n*n*4)
  const f=new Float32Array(n*n)
  for(let k=4;k<=n;k*=2){
    const grid=Float32Array.from({length:k*k},()=>rng()-.5)
    const w=1/Math.pow(k,.83)
    for(let y=0;y<n;y++)for(let x=0;x<n;x++){
      const dx=x*k/n,dy=y*k/n,ix=dx|0,iy=dy|0,fx=dx-ix,fy=dy-iy
      const a=iy*k,b=(iy+1)%k*k,ip=(ix+1)%k
      const u=fx*fx*(3-2*fx),v=fy*fy*(3-2*fy)
      f[y*n+x]+=w*((grid[a+ix]*(1-u)+grid[a+ip]*u)*(1-v)+(grid[b+ix]*(1-u)+grid[b+ip]*u)*v)
    }
  }
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x, at=4*i
    if(noise){
      const v=Math.max(0,Math.min(255,123+f[i]*465+(rng()-.5)*8))
      data[at]=data[at+1]=data[at+2]=v
    } else {
      const dx=(f[i]-f[y*n+(x+1)%n])*28,dy=(f[i]-f[((y+1)%n)*n+x])*28
      const r=1/Math.sqrt(1+dx*dx+dy*dy)
      data[at]=Math.round(127+126*dx*r);data[at+1]=Math.round(127+126*dy*r);data[at+2]=Math.round(127+126*r)
    }
    data[at+3]=255
  }
  const t=new T.DataTexture(data,n,n)
  t.wrapS=t.wrapT=T.RepeatWrapping;t.generateMipmaps=true;t.minFilter=T.LinearMipmapLinearFilter
  t.magFilter=T.LinearFilter;t.needsUpdate=true
  return t
}

/** Four curtain-wall constructions. Long reflections continue across storeys
 * but stop at the mullions. A lit floor has shared colour temperature, dark
 * service doors, railings and partial blinds instead of random lit texels. */
export function cityBlocks() {
  const rand=createSeededRandom(867)
  return surface(2048,1024,g=>{
    const tint=['#91bdf0','#a0d4f1','#f5cca1','#9ee4e3','#e587af','#838cef','#ffb984','#ffe6cf']
    const rect=(x:number,y:number,w:number,h:number,c:string,a=1)=>{
      g.globalAlpha=a;g.fillStyle=c;g.fillRect(x,y,w,h)
    }
    for(let i=0;i<4;i++){
      const n=[14,11,22,18][i],w=512/n,h=[29,41,33,24][i]
      const tintA=['#091731','#20162e','#152144','#0c1e39'][i]
      const tintB=['#375274','#543959','#374e7a','#385f7c'][i]
      g.save();g.translate(i*512,0);g.beginPath();g.rect(0,0,512,1024);g.clip()
      rect(0,0,512,1024,tintA)
      const grad=g.createLinearGradient(0,0,512,539)
      grad.addColorStop(0,tintB);grad.addColorStop(.24,tintA);grad.addColorStop(.53,tintB)
      grad.addColorStop(.59,tintA);grad.addColorStop(.92,tintB);grad.addColorStop(1,tintA)
      g.fillStyle=grad;g.globalAlpha=.54;g.fillRect(0,0,512,1024)
      // Broad silhouettes reflected in the windows.
      for(let j=0;j<23;j++){
        const x=rand()*506,y=rand()*814+91,width=rand()*99+28
        rect(x,y,width,1024-y,'#080d27',.07+rand()*.36)
        for(let l=y;l<1024;l+=16)if(rand()>.74)
          rect(x+2,l,width-5,rand()*8+1,rand()<.5?'#18d4ff':'#fa2380',.045+rand()*.169)
      }
      for(let row=0;row*h<1024;row++){
        const y=row*h,night=rand()>.42,band=rand()>.77
        const hue=tint[(rand()*tint.length)|0]
        const dark=rand()*5|0
        let occupied=false
        for(let j=0;j<n;j++){
          const x=j*w
          if(j===0||rand()>.61)occupied=rand()>(night?.863:.51)
          const light=occupied&&j!==dark
          const cols=light?rand()>.86?tint[rand()*tint.length|0]:hue:'#06102b'
          const value=light?.19+rand()*.61:rand()*.39
          rect(x+2,y+2,w-3,h*.69,cols,value)
          if(light) {
            rect(x+3,y+3,w-7,1.9,'#f9f8ff',value*.83+.16)
            rect(x+2,y+h*.63,w-4,h*.11,'#08132f',.39)
            if(rand()>.57)rect(x+3,y+h*.4,2+rand()*w*.36,h*.33,'#0c1730',.52)
            if(rand()>.75){
              const folds=rand()*4+2
              for(let b=0;b<folds;b++)rect(x+1.5,y+1+b*2.7,w-2,1.14,'#121831',.66)
            }
          }
        }
        rect(0,y+h*.727,512,h*.283,'#070d26',band?.82:.61)
        rect(0,y+h*.829,512,1.3,'#9b93c1',.35)
        if(i===1&&row%3===0)rect(0,y+h*.893,512,1.39,'#dca973',.63)
        if(band&&i!==1)rect(0,y+h*.914,512,1.6,'#7185d5',.34)
      }
      for(let x=0;x<512;x+=w){
        rect(x-.5,0,i===2?6.75:i===0?3.5:2,1024,'#070c21',.93)
        rect(x+1,0,1.05,1024,'#71a3d8',.36)
      }
      for(let j=0;j<4;j++){
        const x=rand()*512
        const gr=g.createLinearGradient(x-48,0,x+60,0)
        gr.addColorStop(0,'#00000000')
        gr.addColorStop(.45,j%2?'#fb4491':'#4d93ec')
        gr.addColorStop(1,'#00000000')
        g.globalAlpha=.12;g.fillStyle=gr;g.fillRect(x-48,0,108,1024)
      }
      rect(0,0,512,9,'#080f2b',.85)
      rect(0,0,6,1024,'#637ab4',.51);rect(507,0,5,1024,'#08102c',.76)
      g.restore()
    }
  })
}
export async function picture(src:string) {
  const img=new Image()
  img.src=resource(src)
  await img.decode()
  return img
}
