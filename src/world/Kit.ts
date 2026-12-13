import * as T from 'three/webgpu'
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js'

export const PI=Math.PI, H=PI*.5, TAU=2*PI
export type V3=[number,number,number]
export type Tint=number | T.Color
export type Region=[number,number,number,number]
export type Roles={
  paint:T.Material, metal:T.Material, ink:T.Material, light:T.Material, cloth:T.Material,
  glass:T.Material, decals:T.Material, facades:T.Material, signals:T.Material, paper:T.Material, rotor:T.Material,
  runway:T.Material, summit:T.Material
}
export const P={
  black:0x101324,ink:0x1d2541,navy:0x182350,steel:0x69769c,silver:0xb5c6e1,
  white:0xe9f2ff,red:0xf42550,crimson:0xa60a35,pink:0xff156d,rose:0xff66b7,
  cyan:0x17edff,ice:0x9fffff,violet:0x806aff,blue:0x4272ff,gold:0xffc42c,jade:0x1aa3a3,
}
export const intense=(c:Tint,i:number)=>new T.Color(c).multiplyScalar(i)
const up=new T.Vector3(0,1,0), vec=new T.Vector3(), a=new T.Vector3(), b=new T.Vector3()
const q=new T.Quaternion(), euler=new T.Euler(), matrix=new T.Matrix4(), normal=new T.Matrix3()
const col=new T.Color(), pos=new T.Vector3(), size=new T.Vector3()
const shapes=new Map<string,T.BufferGeometry>()
const geom=(key:string,build:()=>T.BufferGeometry)=>{
  let g=shapes.get(key)
  if(!g){g=build();shapes.set(key,g)}
  return g
}
const box=new T.BoxGeometry()
const plane=new T.PlaneGeometry()
const pipe=(n:number,open=false)=>geom('pipe'+n+open,()=>new T.CylinderGeometry(1,1,1,n,1,open))
const ball=(n:number)=>geom('ball'+n,()=>new T.SphereGeometry(1,n,Math.max(4,n/2)))
const rot=(pitch:number,roll:number,yaw:number)=>q.setFromEuler(euler.set(pitch,yaw,roll,'YXZ'))
const unit=new T.Quaternion()

/** Static mesh consolidation with indexed positions, tint and an optional
 * subregion of the arena's graphics atlas. Each cell has one draw per finish. */
class Bake {
  p:number[]=[]; n:number[]=[]; c:number[]=[]; uv:number[]=[]; ix:number[]=[]
  readonly tags=new Map<string,{start:number,values:number[]}[]>()
  mark(name:string,values:number[]){
    let runs=this.tags.get(name)
    if(!runs)this.tags.set(name,runs=[])
    runs.push({start:this.p.length/3,values})
  }
  append(g:T.BufferGeometry,x:number,y:number,s:number,w:number,h:number,d:number,tint:Tint,
    orientation:T.Quaternion,rect?:Region) {
    const start=this.p.length/3, p=g.getAttribute('position'),n=g.getAttribute('normal'),uv=g.getAttribute('uv')
    col.set(tint)
    matrix.compose(pos.set(x,y,-s),orientation,size.set(w,h,d))
    normal.getNormalMatrix(matrix)
    const lm=matrix.elements,nm=normal.elements
    for(let i=0;i<p.count;i++){
      const ax=p.getX(i),ay=p.getY(i),az=p.getZ(i)
      this.p.push(lm[0]*ax+lm[4]*ay+lm[8]*az+lm[12],lm[1]*ax+lm[5]*ay+lm[9]*az+lm[13],
        lm[2]*ax+lm[6]*ay+lm[10]*az+lm[14])
      const nx=n?.getX(i)??0,ny=n?.getY(i)??1,nz=n?.getZ(i)??0
      const x=nm[0]*nx+nm[3]*ny+nm[6]*nz,y=nm[1]*nx+nm[4]*ny+nm[7]*nz,z=nm[2]*nx+nm[5]*ny+nm[8]*nz
      const k=1/(Math.sqrt(x*x+y*y+z*z)||1)
      this.n.push(x*k,y*k,z*k)
      this.c.push(col.r,col.g,col.b)
      const u=uv?.getX(i)??0,v=uv?.getY(i)??0
      if(rect)this.uv.push(rect[0]+u*rect[2],rect[1]+v*rect[3])
      else this.uv.push(u,v)
    }
    const idx=g.index
    if(idx)for(let i=0;i<idx.count;i++)this.ix.push(start+idx.getX(i))
    else for(let i=0;i<p.count;i++)this.ix.push(start+i)
  }
  finish(){
    const geo=new T.BufferGeometry()
    geo.setAttribute('position',new T.Float32BufferAttribute(this.p,3))
    geo.setAttribute('normal',new T.Float32BufferAttribute(this.n,3))
    geo.setAttribute('color',new T.Float32BufferAttribute(this.c,3))
    geo.setAttribute('uv',new T.Float32BufferAttribute(this.uv,2))
    for(const [key,runs] of this.tags){
      const dim=runs[0].values.length
      const entries=new Float32Array(this.p.length/3*dim)
      for(let j=0;j<runs.length;j++){
        const {start,values}=runs[j],end=runs[j+1]?.start??this.p.length/3
        for(let i=start;i<end;i++)entries.set(values,i*dim)
      }
      geo.setAttribute(key,new T.BufferAttribute(entries,dim))
    }
    geo.setIndex(this.ix)
    geo.computeBoundingSphere()
    return geo
  }
}

/** Input coordinates are x, height, course distance. Pitch tilts a lane
 * uphill and positive roll raises the right edge. All colours are sRGB
 * unless given as linear HDR Color objects. */
export class Kit {
  private bins=new Map<T.Material,Bake>()
  group=new T.Group()
  constructor(public mat:Roles, name:string,parent?:T.Object3D) {
    this.group.name=name
    parent?.add(this.group)
  }
  private batch(m:T.Material){
    let bucket=this.bins.get(m)
    if(!bucket){bucket=new Bake;this.bins.set(m,bucket)}
    return bucket
  }
  /** Apply per-part data to subsequent vertices using this finish. */
  mark(m:T.Material,name:string,...values:number[]) {
    this.batch(m).mark(name,values)
  }
  /** Place a repeated set piece without introducing extra draw calls. */
  include(part:Kit,x:number,y:number,s:number,yaw=0) {
    const c=Math.cos(yaw),a=Math.sin(yaw)
    for(const [mat,b] of part.bins){
      const out=this.batch(mat),off=out.p.length/3
      for(let j=0;j<b.p.length;j+=3){
        out.p.push(x+c*b.p[j]+a*b.p[j+2],y+b.p[j+1],-s+c*b.p[j+2]-a*b.p[j])
        out.n.push(c*b.n[j]+a*b.n[j+2],b.n[j+1],c*b.n[j+2]-a*b.n[j])
      }
      for(let j=0;j<b.c.length;j++)out.c.push(b.c[j])
      for(let j=0;j<b.uv.length;j++)out.uv.push(b.uv[j])
      for(let j=0;j<b.ix.length;j++)out.ix.push(off+b.ix[j])
    }
  }
  put(g:T.BufferGeometry,tint:Tint,m=this.mat.paint,x=0,y=0,s=0,pitch=0,roll=0,yaw=0) {
    this.batch(m).append(g,x,y,s,1,1,1,tint,rot(pitch,roll,yaw))
  }
  box(x:number,y:number,s:number,w:number,h:number,d:number,tint:Tint,m=this.mat.paint,
    pitch=0,roll=0,yaw=0) {
    this.batch(m).append(box,x,y,s,w,h,d,tint,rot(pitch,roll,yaw))
  }
  pad(x:number,y:number,s:number,w:number,h:number,d:number,r:number,tint:Tint,
    m=this.mat.paint,pitch=0,roll=0,yaw=0) {
    const g=geom('rounded/'+[w,h,d,r].join('/'),()=>new RoundedBoxGeometry(w,h,d,1,r))
    this.put(g,tint,m,x,y,s,pitch,roll,yaw)
  }
  bulb(x:number,y:number,s:number,w:number,h:number,d:number,tint:Tint,m=this.mat.light,n=10,rect?:Region){
    this.batch(m).append(ball(n),x,y,s,w,h,d,tint,unit,rect)
  }
  cylinder(x:number,y:number,s:number,r:number,len:number,tint:Tint,m=this.mat.metal,n=12,pitch=0,roll=0){
    this.batch(m).append(pipe(n),x,y,s,r,len,r,tint,rot(pitch,roll,0))
  }
  cone(x:number,y:number,s:number,rt:number,rb:number,len:number,tint:Tint,m=this.mat.metal,n=12,pitch=0,roll=0){
    const g=geom('frustum'+[rt,rb,n].join('/'),()=>new T.CylinderGeometry(rt,rb,1,n))
    this.batch(m).append(g,x,y,s,1,len,1,tint,rot(pitch,roll,0))
  }
  ring(x:number,y:number,s:number,r:number,tube:number,tint:Tint,m=this.mat.metal,pitch=0,yaw=0,n=28,arc=TAU,roll=0) {
    const g=geom('torus'+[r,tube,n,arc].join('/'),()=>new T.TorusGeometry(r,tube,7,n,arc))
    this.put(g,tint,m,x,y,s,pitch,roll,yaw)
  }
  rod(p:V3,to:V3,r:number,tint:Tint,m=this.mat.metal,n=7,capped=false) {
    a.set(p[0],p[1],-p[2]);b.set(to[0],to[1],-to[2]);vec.subVectors(b,a)
    const len=vec.length()
    if(len<.00001)return
    q.setFromUnitVectors(up,vec.normalize())
    this.batch(m).append(pipe(n,!capped),(a.x+b.x)*.5,(a.y+b.y)*.5,-(a.z+b.z)*.5,r,len,r,tint,q)
  }
  rail(p:V3,to:V3,w:number,tint:Tint,m=this.mat.metal,d=w) {
    a.set(p[0],p[1],-p[2]);b.set(to[0],to[1],-to[2]);vec.subVectors(b,a)
    const len=vec.length()
    if(len<.00001)return
    q.setFromUnitVectors(up,vec.normalize())
    this.batch(m).append(box,(a.x+b.x)*.5,(a.y+b.y)*.5,-(a.z+b.z)*.5,w,len,d,tint,q)
  }
  strand(points:V3[],r:number,tint:Tint,m=this.mat.metal,n=24,count=6){
    const curve=new T.CatmullRomCurve3(points.map(([x,y,s])=>new T.Vector3(x,y,-s)))
    this.put(new T.TubeGeometry(curve,n,r,count),tint,m)
  }
  card(x:number,y:number,s:number,w:number,h:number,tint:Tint,m=this.mat.decals,rect?:Region,
    pitch=0,yaw=0,roll=0) {
    this.batch(m).append(plane,x,y,s,w,h,1,tint,rot(pitch,roll,yaw),rect)
  }
  light(x:number,y:number,s:number,w:number,h:number,d:number,tint:Tint,power=2,pitch=0,roll=0,yaw=0) {
    this.box(x,y,s,w,h,d,intense(tint,power),this.mat.light,pitch,roll,yaw)
  }
  /** Flat faceted custom shells. Points grouped by rows. */
  strip(rows:[V3,V3][],tint:Tint,m=this.mat.paint,flip=false,rect?:Region) {
    const g=new T.BufferGeometry(),p:number[]=[],uv:number[]=[],indices:number[]=[]
    for(let i=0;i<rows.length;i++){
      for(const [x,y,s] of rows[i])p.push(x,y,-s)
      const u=i/(rows.length-1)
      if(rect)uv.push(rect[0]+u*rect[2],rect[1],rect[0]+u*rect[2],rect[1]+rect[3])
      else uv.push(0,u,1,u)
      const k=i*2
      if(i)indices.push(...(flip?[k-2,k,k-1,k-1,k,k+1]:[k-2,k-1,k,k,k-1,k+1]))
    }
    g.setAttribute('position',new T.Float32BufferAttribute(p,3))
    g.setAttribute('uv',new T.Float32BufferAttribute(uv,2))
    g.setIndex(indices);g.computeVertexNormals();this.put(g,tint,m)
  }
  bake(shadow=false,receives=true) {
    for(const [mat,b] of this.bins){
      const o=new T.Mesh(b.finish(),mat)
      o.name=this.group.name+' • '+mat.name
      const contributes=mat===this.mat.paint||mat===this.mat.metal||mat===this.mat.cloth||mat===this.mat.rotor||mat===this.mat.runway||mat===this.mat.summit
      o.castShadow=shadow&&contributes
      o.receiveShadow=receives&&contributes
      if(mat===this.mat.decals)o.renderOrder=2
      this.group.add(o)
    }
    this.bins.clear()
    return this.group
  }
}
export function disposeGeometry(root:T.Object3D) {
  const unique=new Set<T.BufferGeometry>()
  root.traverse(o=>{if(o instanceof T.Mesh||o instanceof T.Line||o instanceof T.Points)unique.add(o.geometry)})
  for(const geo of unique)geo.dispose()
}
