/** Build a mobile texture tier from the supplied GLB. The mesh, skin,
 * inverse bind matrices and original ascent take are copied byte for byte. */
import { strict as assert } from 'node:assert'
import { readFile,writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const root=new URL('../../public/hero/',import.meta.url)
const input=await readFile(new URL('rumi.glb',root))
const target=new URL('rumi-mobile.glb',root)
const chunk=(b,type,padding=0)=>{
  const size=(b.length+3)&~3
  const out=Buffer.alloc(8+size,padding)
  out.writeUInt32LE(size)
  out.writeUInt32LE(type,4)
  b.copy(out,8)
  return out
}
function parse(b) {
  assert.equal(b.toString('utf8',0,4),'glTF')
  assert.equal(b.readUInt32LE(4),2)
  assert.equal(b.readUInt32LE(8),b.length)
  const n=b.readUInt32LE(12)
  const doc=JSON.parse(b.toString('utf8',20,20+n))
  assert.equal(doc.buffers.length,1)
  const data=b.subarray(n+28)
  return {doc,parts:doc.bufferViews.map(view=>data.subarray(view.byteOffset,view.byteOffset+view.byteLength))}
}
const glb=parse(input)
const imageIds=new Set(glb.doc.images.map(t=>t.bufferView))
for(const im of glb.doc.images){
  assert.equal(im.mimeType,'image/jpeg')
  const payload=glb.parts[im.bufferView]
  const dst=im.name.startsWith('Color_')?2048:1024
  const {status,error,stderr,stdout}=spawnSync('ffmpeg',['-hide_banner','-loglevel','error',
    '-i','pipe:0','-vf','scale='+dst+':'+dst+':flags=lanczos+accurate_rnd',
    '-frames:v','1','-pix_fmt','yuvj444p','-q:v','3','-c:v','mjpeg','-f','image2pipe','pipe:1'
  ],{input:payload,maxBuffer:16000000})
  if(error)throw error
  if(status!==0)throw new Error(stderr.toString())
  glb.parts[im.bufferView]=stdout
}
const bin=[]
let offset=0
for(let i=0;i<glb.parts.length;i++){
  const section=glb.parts[i],pad=(4-section.length%4)%4
  const v=glb.doc.bufferViews[i]
  v.byteLength=section.length
  v.byteOffset=offset
  offset+=section.length+pad
  bin.push(section,Buffer.alloc(pad))
}
glb.doc.buffers[0].byteLength=offset
const bytes=Buffer.concat([input.subarray(0,12),chunk(Buffer.from(JSON.stringify(glb.doc)),0x4e4f534a,32),
  chunk(Buffer.concat(bin),0x004e4942)])
bytes.writeUInt32LE(bytes.length,8)
const original=parse(input),copy=parse(bytes)
for(let i=0;i<original.parts.length;i++){
  if(!imageIds.has(i))assert.equal(original.parts[i].equals(copy.parts[i]),true,'Changed block '+i)
}
for(const key of ['nodes','skins','animations','meshes','accessors','scenes','materials']){
  assert.deepEqual(original.doc[key],copy.doc[key],key+' changed')
}
await writeFile(target,bytes)
console.log(fileURLToPath(target),bytes.length+' bytes',original.parts.length-imageIds.size+' verified blocks')
