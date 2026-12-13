import { surface } from './Art'
import { TAU, type Region } from './Kit'

/** One shared sheet. A translucent lantern sleeve above, a paper lattice
 * window and the channels of a glazed tile roof below. */
export const LAMP:Region=[.005,.506,.99,.488]
export const HANJI:Region=[.005,.01,.238,.48]
export const TILES:Region=[.255,.008,.74,.482]

export function paperAndTile(){
  return surface(1024,512,g=>{
    let gradient=g.createLinearGradient(0,0,0,256)
    for(const [p,c] of [[0,'#74223f'],[.11,'#dd4642'],[.31,'#ff994a'],[.5,'#ffdaa2'],[.69,'#ff9b4e'],[.93,'#c94136'],[1,'#4d1832']] as const){
      gradient.addColorStop(p,c)
    }
    g.fillStyle=gradient;g.fillRect(0,0,1024,256)
    for(let i=0;i<32;i++) {
      const x=i*32
      g.fillStyle='#ffae7250';g.fillRect(x,3,2,250)
      g.fillStyle='#75172032';g.fillRect(x+2,3,2,250)
    }
    for(let i=0;i<13;i++){
      const y=16+i*18.6
      g.fillStyle='#761735d2';g.fillRect(0,y,1024,2.4)
      g.fillStyle='#ffcd7552';g.fillRect(0,y+3,1024,1.3)
    }
    for(let i=0;i<4;i++){
      g.save();g.translate(128+256*i,128)
      g.strokeStyle='#942238b0';g.lineWidth=3.1
      g.beginPath();g.arc(0,0,44,0,TAU);g.stroke()
      for(let j=0;j<8;j++){
        g.beginPath()
        g.moveTo(6,0)
        g.bezierCurveTo(13,-6,26,-13,36,0)
        g.bezierCurveTo(26,13,13,6,6,0)
        g.stroke();g.rotate(TAU/8)
      }
      g.restore()
    }
    gradient=g.createLinearGradient(0,256,0,512)
    gradient.addColorStop(0,'#54243b')
    gradient.addColorStop(.24,'#ed803c')
    gradient.addColorStop(.65,'#ffcf76')
    gradient.addColorStop(1,'#c2542d')
    g.fillStyle=gradient;g.fillRect(0,256,256,256)
    const timber=(x:number,y:number,w:number,h:number)=>{
      g.fillStyle='#4b0d27aa';g.fillRect(x-2,y+255,w+5,h+5)
      g.fillStyle='#39152b';g.fillRect(x,y+256,w,h)
      g.fillStyle='#9f4f3e';g.fillRect(x,y+256,1,h)
    }
    for(let j=0;j<=8;j++)timber(6+j*30,2,j===4?8:4,250)
    for(const y of [5,36,69,178,211,243])timber(2,y,250,5)
    for(let j=0;j<4;j++)for(const y of [22,197]){
      g.save();g.translate(38+j*60,y+256)
      g.rotate(TAU/8);g.lineWidth=4;g.strokeStyle='#491936';g.strokeRect(-10,-10,20,20)
      g.restore()
    }

    // Deep blue troughs with glancing light along each high edge.
    const cols=32,dx=768/cols
    for(let i=0;i<cols;i++){
      const x=256+i*dx
      const tile=g.createLinearGradient(x,0,x+dx,0)
      for(const [p,c] of [[0,'#2c415f'],[.065,'#54869d'],[.14,'#33567c'],[.25,'#14223e'],
        [.39,'#0e1a34'],[.64,'#152743'],[.82,'#1c3551'],[.845,'#121932'],[1,'#253c59']] as const)tile.addColorStop(p,c)
      g.fillStyle=tile;g.fillRect(x,256,dx,256)
      for(let j=0;j<=7;j++){
        const y=264+j*34+(i%2)*2
        g.fillStyle='#060b248e';g.fillRect(x,y,dx,3.8)
        g.fillStyle='#78bdde4a';g.fillRect(x+2,y,dx-2,1.8)
      }
    }
    const rain=g.createLinearGradient(270,284,1014,466)
    for(const [p,c] of [[0,'#04112763'],[.31,'#07739342'],[.72,'#07153322'],[1,'#03081977']] as const)rain.addColorStop(p,c)
    g.fillStyle=rain;g.fillRect(256,256,768,256)
  })
}
