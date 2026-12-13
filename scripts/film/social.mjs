/** Encode the captured frames for download. --launch preserves all 60 frames
 * per second in landscape. The default makes two 30 fps social cuts. */
import path from 'node:path'
import { mkdir,readFile,writeFile } from 'node:fs/promises'
import { spawnSync } from 'node:child_process'
import assert from 'node:assert/strict'
const launch=process.argv.includes('--launch')
const release=path.resolve('artifacts/release')
await mkdir(release,{recursive:true})
for(const take of process.argv.slice(2).filter(s=>s!=='--launch')){
  const dir=path.resolve('artifacts/film',take)
  const sequence=JSON.parse(await readFile(path.join(dir,'sequence.json'),'utf8'))
  const phone=sequence.height>sequence.width
  const w=phone?1008:1920,h=phone?1792:1080,fps=launch&&!phone?60:30
  const variant=launch?(phone?'Vertical':'Trailer'):(phone?'Vertical-X':'X')
  const filename=path.join(release,'Ninja-Rush-'+variant+'.mp4')
  const {duration}=sequence
  assert(sequence.fps===60&&sequence.n%2===0)
  const filter=(fps===30?"select='not(mod(n,2))',setpts=N/(30*TB),":"")+
    'scale='+w+':'+h+':flags=lanczos+accurate_rnd:out_color_matrix=bt709:out_range=tv,format=yuv420p'
  const result=spawnSync('ffmpeg',['-hide_banner','-y','-loglevel','error','-threads','3',
    '-framerate','60','-i',path.join(dir,'frames','%06d.jpg'),'-i',path.join(dir,'concert.wav'),
    '-t',String(duration),'-map','0:v:0','-map','1:a:0','-vf',filter,'-r',String(fps),
    '-c:v','libx264','-threads','5','-preset','medium','-profile:v','high','-level:v',fps===60?'4.2':'4.1',
    '-crf','17','-maxrate','19M','-bufsize','4900k','-g',String(fps*2),
    '-colorspace','bt709','-color_primaries','bt709','-color_trc','bt709',
    '-c:a','aac','-b:a','224k','-ar','48000','-af','volume=1.45dB,afade=t=out:st='+(duration-.27)+':d=0.26',
    '-metadata','title=Ninja Rush | Seoul Night Series','-movflags','+faststart',filename],
    {windowsHide:true,stdio:'inherit'})
  assert.equal(result.status,0)
  const packets=spawnSync('ffprobe',['-v','error','-show_entries','packet=dts_time,size','-of','json',filename],{windowsHide:true})
  const data=JSON.parse(packets.stdout.toString()).packets
  let max=0,k=0,size=0
  for(const entry of data){
    while(k<data.length&&Number(data[k].dts_time)<Number(entry.dts_time)-1+1e-6)size-=+data[k++].size
    size+=+entry.size;max=Math.max(size,max)
  }
  console.log(filename,'peak one second',Math.round(max*8/1e4)/100,'Mbps')
  assert(max*8<=25_000_000)
  const meta={...sequence,width:w,height:h,fps,n:sequence.n*fps/sequence.fps,peakBitrate:max*8,filename}
  await writeFile(path.join(dir,'social.json'),JSON.stringify(meta,null,2))
}
