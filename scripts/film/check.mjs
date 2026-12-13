/** Decode every delivered picture to catch accidental holds, black frames,
 * unexpected silent tracks, wrong dimensions and incomplete exports. */
import { spawnSync } from 'node:child_process'
import { readFile,writeFile } from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
import { createHash } from 'node:crypto'
const run=(bin,args)=>{
  const x=spawnSync(bin,args,{maxBuffer:36*1024*1024,windowsHide:true})
  if(x.status!==0)throw new Error((x.error?.message||'')+x.stderr?.toString()?.slice(-1000))
  return x
}
const round=n=>+n.toFixed(3)
const social=process.argv.includes('--social')
for(const tag of process.argv.slice(2).filter(s=>s!=='--social')){
  const dir=path.resolve('artifacts/film',tag)
  const sequence=JSON.parse(await readFile(path.join(dir,social?'social.json':'sequence.json'),'utf8'))
  const {width,height,n,fps}=sequence
  const portrait=width<height
  const file=sequence.filename??path.join(dir,portrait?'Ninja-Rush-Portrait.mp4':'Ninja-Rush.mp4')
  const {streams,format}=JSON.parse(run('ffprobe',['-v','error','-show_format','-show_streams','-of','json',file]).stdout.toString())
  const video=streams.find(s=>s.codec_type==='video')
  const audio=streams.find(s=>s.codec_type==='audio')
  for(const [key,value] of Object.entries({codec_name:'h264',width,height,pix_fmt:'yuv420p',r_frame_rate:fps+'/1',nb_frames:String(n)})){
    assert.equal(video[key],value,'Unexpected video '+key)
  }
  assert.equal(audio.codec_name,'aac')
  assert.equal(audio.channels,2)
  assert.equal(Number(audio.sample_rate),48000)
  assert(Math.abs(+audio.duration-+video.duration)<.023,'A/V mismatch')
  const levels=run('ffmpeg',['-hide_banner','-nostats','-i',file,'-vn','-af','ebur128=peak=true','-f','null','-']).stderr.toString().split('Summary:').at(-1)
  const lufs=Number(levels.match(/I:\s+(-?\d+\.\d+) LUFS/)?.[1])
  const peak=Number(levels.match(/Peak:\s+(-?\d+\.\d+) dBFS/)?.[1])
  assert(lufs>-22&&lufs<-11&&peak<-.48,'Audio level '+lufs+' '+peak)
  const frames=run('ffmpeg',['-threads','3','-v','error','-i',file,'-an','-vf','scale='+(portrait?'54:96':'96:54')+':flags=area,format=gray','-f','rawvideo','-']).stdout
  const stride=54*96
  assert.equal(frames.length,stride*n)
  const differences=[],averages=[]
  let hold=0,longest=0
  for(let f=0;f<n;f++){
    let total=0,delta=0
    for(let i=0;i<stride;i++){
      const index=stride*f+i
      const value=frames[index]
      total+=value
      if(f)delta+=Math.abs(value-frames[index-stride])
    }
    const change=delta/stride
    hold=change<.18?hold+1:0
    longest=Math.max(hold,longest)
    if(f)differences.push([f,round(change)])
    averages.push(round(total/stride))
  }
  const changes=differences.sort((a,b)=>a[1]-b[1])
  const darkest=Math.min(...averages),brightest=Math.max(...averages)
  const cuts=sequence.edit.slice(1).map(s=>Math.round(s.at*fps/2.4))
  const top=changes.slice(-23).reverse().filter(([x])=>!cuts.some(f=>Math.abs(x-f)<=1))
  const result={width,height,fps,n,duration:+format.duration,bytes:+format.size,lufs,peak,longest,darkest,brightest,
    typical:changes[Math.floor(n/2)][1],largestWithinShot:top,sha256:createHash('sha256').update(await readFile(file)).digest('hex')}
  console.log(path.basename(file),result)
  await writeFile(path.join(dir,social?'social-check.json':'delivery.json'),JSON.stringify(result,null,2))
  assert(darkest>8&&brightest<225,'Range of exposures')
  assert(longest<.16*fps,'Unexpected hold')
}
