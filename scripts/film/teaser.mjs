/** Reel for the repository header, cut from the production trailer frames.
 * After make.mjs, run node scripts/film/teaser.mjs launch. */
import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdir, readFile, stat } from 'node:fs/promises'
import path from 'node:path'
import assert from 'node:assert/strict'
const [reel='launch', destination='docs/media/trailer.gif', width='640', colors='124', dither='bayer:bayer_scale=4']=process.argv.slice(2)
const dir=path.resolve('artifacts/film',reel)
const seq=JSON.parse(await readFile(path.join(dir,'sequence.json'),'utf8'))
assert.equal(seq.fps,60)
assert.equal(seq.n,2400)
assert(seq.width>seq.height)
await mkdir(path.dirname(destination),{recursive:true})
// Keep each move at real speed, cutting on changes of direction.
const shots=[[12,9],[122,12],[635,12],[1150,12],[1324,12],[1871,17],[2033,12]]
const frames=shots.flatMap(([first,n])=>Array.from({length:n},(_,i)=>first+4*i))
const filter='crop=iw:iw/2:0:(ih-iw/2)/2,scale='+width+':-2:flags=lanczos+accurate_rnd,split[x][y];'+
  '[x]palettegen=stats_mode=single:max_colors='+colors+':reserve_transparent=0[p];'+
  '[y][p]paletteuse=new=1:dither='+dither
const ff=spawn('ffmpeg',['-hide_banner','-v','error','-y','-threads','3','-f','image2pipe',
  '-framerate','15','-vcodec','mjpeg','-i','-','-filter_complex_threads','3',
  '-filter_complex',filter,'-loop','0',destination],{windowsHide:true,stdio:['pipe','inherit','inherit']})
const closed=once(ff,'close')
for(const n of frames){
  const jpeg=await readFile(path.join(dir,'frames',String(n).padStart(6,'0')+'.jpg'))
  if(!ff.stdin.write(jpeg))await once(ff.stdin,'drain')
}
ff.stdin.end()
assert.equal((await closed)[0],0)
const bytes=(await stat(destination)).size
console.log(destination,frames.length+' frames',frames.length/15+' seconds',bytes+' bytes')
