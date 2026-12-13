import type { Course } from '../run/courses'
import { Kit, H, PI, TAU, P, intense, type V3, type Roles } from './Kit'
import { DECAL, decal } from './Art'
import { LAMP, HANJI, TILES } from './Paper'

/** One square stage truss with four rolled chords and a Warren web.
 * Coordinates are in the simulator's forward-positive space. */
export function truss(k:Kit,a:V3,b:V3,width=.42,colour=0x94a2c2,density=1) {
  const v:V3=[b[0]-a[0],b[1]-a[1],b[2]-a[2]]
  const len=Math.hypot(...v),r=width*.5
  const side=Math.abs(v[1])>len*.94?0:1,depth=Math.abs(v[2])>len*.94?0:2
  const at=(u:number,i:number,j:number):V3=>{
    const p:V3=[a[0]+u*v[0],a[1]+u*v[1],a[2]+u*v[2]]
    p[side]+=i*r
    p[depth]+=j*r
    return p
  }
  const n=Math.max(2,Math.round(len/(width*1.72*density)))
  for(const i of [-1,1]){
    for(const j of [-1,1]){
      k.rod(at(0,i,j),at(1,i,j),width*.068,colour,k.mat.metal,6)
    }
    for(let j=0;j<n;j++){
      const d=(j%2?1:-1)*i
      k.rod(at(j/n,i,d),at((j+1)/n,i,-d),width*.034,colour,k.mat.metal,4)
      k.rod(at(j/n,d,i),at((j+1)/n,-d,i),width*.034,colour,k.mat.metal,4)
    }
    for(const u of [0,1]){
      k.rod(at(u,i,-1),at(u,i,1),width*.069,P.steel,k.mat.metal,5)
      k.rod(at(u,-1,i),at(u,1,i),width*.069,P.steel,k.mat.metal,5)
    }
  }
}

export function pier(k:Kit,x:number,y:number,s:number,h:number,tint:number,base=-1.52) {
  truss(k,[x,y+base,s],[x,y+h,s],.42)
  k.pad(x,y-.42,s,.88,2.1,.89,.075,P.ink)
  k.box(x,y+.34,s,.91,.26,.92,tint)
  k.light(x,y+.46,s,.92,.035,.92,tint,2.6)
  k.box(x,y+h,s,.57,.53,.58,0x353853,k.mat.metal)
  k.light(x,y+h,s-.296,.43,.115,.016,tint,3.8)
  for(const a of [-1,1])k.light(x+a*.216,y+h/2+.24,s-.222,.032,h-.6,.035,tint,1.75)
}

export function gantry(k:Kit,s:number,y:number,h:number,tint:number,w=3.65,center=0) {
  for(const d of [-1,1])pier(k,center+w*d,y,s,h,tint)
  truss(k,[center-w,y+h,s],[center+w,y+h,s],.42)
  for(const d of [-1,1]) {
    const x=center+d*w
    k.rail([x-d*.21,y+h-.94,s],[x-d*1.06,y+h-.19,s],.106,P.steel,k.mat.metal)
    k.light(center+d*w*.68,y+h-.255,s,.62*w,.044,.058,tint,2.42)
    for(const dx of [.36,.58,.8]){
      k.cylinder(center+d*(w-dx),y+h-.39,s,.081,.235,P.ink,k.mat.metal,10)
      k.cylinder(center+d*(w-dx),y+h-.524,s,.072,.036,intense(P.white,3.8),k.mat.light,10)
    }
  }
}

export function casing(k:Kit,x:number,y:number,s:number,w:number,h:number,d:number,tint:number) {
  k.box(x,y,s,w,h,d,P.ink,k.mat.metal)
  k.box(x,y+h*.45,s,w+.065,.085,d+.058,tint)
  k.box(x,y-h*.45,s,w+.065,.085,d+.058,tint)
}

export function railPocket(k:Kit,s:number,y:number,w:number,colour:number){
  // The slot under the bar leaves just enough room for the four finger pads.
  k.box(0,y-.139,s+.064,w,.098,.128,P.ink,k.mat.metal)
  k.box(0,y-.62,s+.16,w,1.055,.31,0x263061,k.mat.paint)
  k.cylinder(0,y-.028,s-.051,.041,w+.1,0xfc345b,k.mat.paint,32,0,H)
  for(const d of [-1,1]) {
    k.cylinder(d*(w/2+.03),y-.028,s-.051,.059,.11,P.black,k.mat.metal,20,0,H)
    for(let i=0;i<5;i++){
      k.cylinder(d*(.49+i*.279),y-.028,s-.051,.0417,.011,P.ink,k.mat.metal,20,0,H)
    }
    k.light(d*(w*.5-.43),y-.15,s-.024,.72,.034,.045,colour,2.25)
  }
}

export function lantern(k:Kit,x:number,y:number,s:number,r=.26,tint=0xffdcc6) {
  const c=y-r*1.28
  k.bulb(x,c,s,r,r*1.24,r,intense(tint,2.63),k.mat.paper,r>.3?10:8,LAMP)
  for(const a of [-1,1])k.cylinder(x,c+a*r*1.15,s,r*.43,r*.303,0x43203a,k.mat.ink,6)
  k.rod([x,c-r*1.24,s],[x,c-r*2.35,s],r*.057,0xfbc330,k.mat.light,4)
  k.cone(x,c-r*2.03,s,.018,r*.14,r*.59,P.red,k.mat.ink,4)
}

/** A hipped, concave pavilion roof with swept corners, ridge caps, lotus
 * paint, exposed rafters, corbels, paper-screen windows and pendant lamps. */
export function pavilion(k:Kit,x:number,y:number,s:number,w:number,depth:number,course:Course,near=false,stage=false) {
  const eave=y+3.46,ridge=eave+1.79
  const mat=k.mat, cols=Math.max(3,Math.round(w/2.5))
  k.box(x,y-.37,s,w-.65,.73,depth-(stage?1.88:.4),0x1b2440)
  k.box(x,y+1.43,s,w-2.43,2.78,depth-2.42,0x31182e)
  k.box(x,y+.21,s,w-2.08,.54,depth-2.15,0x491c34,mat.ink)
  for(const d of [-1,1]){
    const px=x+d*(w/2-1.11)
    for(let i=0;i<4;i++){
      const gap=(depth-2.2)/4,sc=s+(i-1.5)*gap
      k.box(px,y+1.4,sc,.12,2.13,gap-.16,0x511f3c)
      k.card(px+d*.126,y+1.64,sc,gap-.27,1.31,intense(0xffac80,.88),mat.paper,HANJI,0,d*H)
      k.cylinder(px,y+1.65,sc-gap*.5,.111,3.33,0x80203a,mat.paint,7)
    }
    k.box(px,y+2.86,s,.32,.11,depth-1.82,0x1b655c)
  }
  // These two gallery models are placed facing the lane. The audience
  // never sees the back wall behind their hipped roof.
  for(const sign of [-1]) {
    for(let i=0;i<=cols;i++){
      const px=x+(i/cols-.5)*(w-2.14),ps=s+sign*(depth/2-1.1)
      k.cylinder(px,y+1.65,ps,.132,3.32,0xb73442,mat.paint,8)
      k.cylinder(px,y+2.63,ps,.137,.084,0xd9993f,mat.light,8)
      k.cylinder(px,y+.18,ps,.177,.36,0x8796a2,mat.metal,8)
      k.box(px,y+2.86,ps,.46,.12,.58,0x38806e)
      k.box(px,y+2.99,ps,.73,.11,.73,0xde4a30)
      k.box(px,y+3.115,ps,.91,.1,.91,0x387f77)
      if(i===cols)continue
      const cell=(w-2.14)/cols
      const shade=intense(i%3===1?0xffefd7:0xffc7a6,i%4===0?.73:1.41)
      k.card(px+cell/2,y+1.56,ps-.05,cell-.256,2.1,shade,mat.paper,HANJI)
      k.box(px+cell/2,y+.46,ps+sign*.21,cell,.12,.12,0x661936,mat.paint)
      for(let j=0;j<4;j++)k.box(px+cell*(j+.5)/4,y+.23,ps+sign*.21,.062,.5,.062,0x661936)
    }
    for(const [dy,c] of [[-.31,0xab233c],[-.17,0x299e80],[-.04,0xbd5e31]]){
      k.box(x,eave+dy,s+sign*(depth/2-.63),w-1.26,.14,.23,c)
    }
    if(near){
      for(let i=-9;i<=9;i++) {
        const px=x+i*(w-1.8)/18, ps=s+sign*(depth/2-.43)
        const shade=i%2===0?0xfdc866:0x7ae2db
        k.box(px,eave-.27,ps,.146,.146,.057,shade,mat.light,0,.785)
        k.box(px,eave-.27,ps+sign*.034,.081,.081,.039,0x7d3148,mat.ink,0,.785)
      }
    }
    for(const d of [-1,1]){
      const px=x+d*(w/2-1.27),ps=s+sign*(depth/2-.41)
      lantern(k,px,eave-.15,ps,near?.34:.24)
    }
  }
  const rise=(a:number,b:number) => .99*Math.pow(Math.abs(a),4.3)*b*b+.175*Math.pow(Math.abs(a),2.6)
  const point=(a:number,b:number,d:number):V3=>[x+a*(w*.5-(1-b)*1.42),ridge-1.79*(1-(1-b)**1.92)+rise(a,b),s+d*b*depth/2]
  for(const d of [-1,1]){
    const grid=d===1?10:near?32:16,divisions=d===1?3:near?6:5
    for(let i=0;i<divisions;i++) {
      const row:[V3,V3][]=[]
      for(let j=0;j<=grid;j++){
        const a=j/grid*2-1
        row.push([point(a,i/divisions,d),point(a,(i+1)/divisions,d)])
      }
      k.strip(row,intense(0xecfcff,1.36),mat.paper,d>0,
        [TILES[0],TILES[1]+(1-i/divisions)*TILES[3],TILES[2],-TILES[3]/divisions])
      // The deep overhang is visible from below on the stadium floor.
      // Seal the soffit and both triangular ends as well as the tiled face.
      k.strip(row,i===divisions-1?0x173345:0x17233c,mat.ink,d<0)
    }
    for(const edge of [1,-1]){
      const gable:[V3,V3][]=[]
      for(let j=0;j<=divisions;j++){
        const u=j/divisions
        const peak=point(edge,u,d)
        const base:V3=[x+edge*(w/2-1.09),eave-.33,peak[2]]
        gable.push([base,peak])
        if(j>0&&j<divisions)k.rod(base,peak,.055,0x552138,mat.ink,4)
      }
      k.strip(gable,0x26374a,mat.ink,d*edge>0)
      const foot=gable.at(-1)!
      const corner=foot[1]
      k.rod(foot[0],corner,.079,0x911f3a,mat.paint,5)
      k.rod([foot[0][0],foot[0][1]-.073,foot[0][2]],[corner[0],corner[1]-.073,corner[2]],.025,0xe9a64a,mat.light,4)
    }
    const fascia:[V3,V3][]=[]
    if(d===-1)for(let j=0;j<=grid;j++){
      const a=j/grid*2-1
      const pts=[0,.18,.47,.77,1].map(t=>point(a,t,d))
      if(near&&j%2===0)for(let i=1;i<pts.length;i++)k.rod(pts[i-1],pts[i],.04,i===4?0x6778a0:0x394975,mat.metal,4)
      const [rx,ry,rs]=pts[4]
      const base:V3=[x+a*(w*.5-.83),eave-.33,rs+.73]
      fascia.push([base,[rx,ry-.08,rs]])
      if(near&&j%2===0)k.rod([base[0],base[1]-.079,base[2]],[rx,ry-.128,rs],.057,0x29605e,mat.ink,5)
      if(j<grid) {
        const adj=point((j+1)/grid*2-1,1,d)
        k.rod([rx,ry-.08,rs],[adj[0],adj[1]-.08,adj[2]],.115,0x592b36,mat.paint,6)
        k.rod([rx,ry-.17,rs],[adj[0],adj[1]-.17,adj[2]],.026,intense(course.id===0?P.cyan:P.gold,1.31),mat.light,5)
      }
      if(near)k.cylinder(rx,ry,rs,.073,.105,0x667291,mat.metal,5,H)
    }
    if(fascia.length)k.strip(fascia,0x193449,mat.ink,true)
    for(const edge of [1,-1]){
      const a=point(edge,0,d),b=point(edge,.47,d),c=point(edge,1,d)
      k.strand([a,b,c,[c[0]+edge*.16,c[1]+.3,c[2]+d*.19]],.123,0x526987,mat.metal,7,5)
    }
  }
  const top:V3[]=[[-1,.32],[-.87,.13],[0,0],[.87,.13],[1,.32]].map(([u,dy])=>[x+u*(w/2-1.35),ridge+.12+dy,s])
  k.strand(top,.161,0x61688d,mat.metal,14,9)
}
/** Wraparound anamorphic LED corner, with highlights tracking the rolled edges. */
export function curvedScreen(k:Kit,d:number,x:number,y:number,s:number,w:number,h:number,id:number,feed?:Roles['decals']){
  const rows:[V3,V3][]=[],cabinet:[V3,V3][]=[]
  const colour=intense(d===1?P.rose:P.cyan,1.86)
  const n=28,arc=1.44,r=w/arc
  for(let j=0;j<=n;j++){
    const u=j/n,theta=(u-.5)*arc-.19
    const p=(dy:number,depth:number):V3=>[x+d*(r-(r-depth)*Math.cos(theta)),y+dy,s-d*(r-depth)*Math.sin(theta)]
    rows.push([p(-h/2,0),p(h/2,0)])
    cabinet.push([p(-h/2-.28,.2),p(h/2+.28,.2)])
    if(j){
      for(let e=0;e<2;e++){
        k.rod(rows[j-1][e],rows[j][e],.045,colour,k.mat.light,5)
        k.rod(cabinet[j-1][e],cabinet[j][e],.096,P.steel,k.mat.metal,5)
      }
    }
    if(j===0||j===n||j===n/2){
      const top=p(h/2+.33,.49),foot=p(-h/2-4,.49)
      k.rod(top,foot,.145,0x242748,k.mat.metal)
    }
  }
  if(feed)k.strip(rows,0xffffff,feed,true,[0,0,1,1])
  else k.strip(rows,intense(0xffffff,1.21),k.mat.decals,true,decal(id,2,3))
  k.strip(cabinet,P.ink,k.mat.ink,true)
}

export function board(k:Kit,d:number,x:number,y:number,s:number,w:number,h:number,id:number,glow:number) {
  const tint=d<0?P.cyan:P.pink
  k.box(x,y,s,.42,h+.42,w+.61,P.black,k.mat.metal)
  k.card(x-d*.222,y,s,w,h,intense(0xffffff,glow),k.mat.decals,decal(id,2,3),0,-d*H)
  for(const e of [-1,1]){
    k.light(x-d*.243,y+e*(h/2+.079),s,.082,.063,w+.29,tint,1.82)
    k.box(x,y,s+e*(w/2+.37),.19,h+.73,.16,P.steel,k.mat.metal)
    k.light(x,y,s+e*(w/2+.521),.19,h-.25,.075,tint,2.48)
  }
}

export function stadiumLights(k:Kit,d:number,x:number,y:number,s:number,tint:number) {
  k.box(x,y,s,.46,1.35,3.72,P.black,k.mat.metal)
  k.box(x,y,s,.5,1.1,3.47,0x372441,k.mat.ink)
  for(let i=-3;i<=3;i++)for(let row=0;row<2;row++) {
    const col=i%3?P.white:tint
    k.light(x-d*.264,y+(row-.5)*.49,s+i*.5,.051,.365,.36,col,i%3?3.29:2.17)
    k.light(x-d*.303,y+(row-.5)*.49,s+i*.5,.061,.215,.21,0xfff4fb,5.13)
  }
  k.light(x-d*.166,y-.784,s,.098,.074,3.2,tint,2)
}

export function yard(k:Kit,y:number,s:number,w:number,c:number) {
  k.box(0,y-.52,s,w,1.04,1,P.black)
  k.card(0,y+.016,s,w*.9,.55,intense(c,1.42),k.mat.decals,decal(DECAL.danger),-H)
}

export function weldWheel(k:Kit,x:number,y:number,s:number,r:number,tint:number) {
  k.cylinder(x,y,s,r,.13,P.black,k.mat.metal,18,0,H)
  k.cylinder(x,y,s,r*.6,.186,tint,k.mat.paint,14,0,H)
  k.cylinder(x,y,s,r*.26,.234,P.silver,k.mat.metal,8,0,H)
  for(const d of [-1,1]){
    k.ring(x+d*.069,y,s,r*.78,.023,tint,k.mat.light,0,H,17,TAU)
    for(let i=0;i<5;i++){
      const a=PI*.4*i
      k.cylinder(x+d*.094,y+r*.43*Math.cos(a),s+r*.43*Math.sin(a),.024,.015,P.white,k.mat.metal,6,0,H)
    }
  }
}
