import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Run,neutral,STEP } from '../src/run/Run'
import { CIRCUITS } from '../src/run/courses'
import { previews } from '../src/run/previews'
import { chapterTicks,nextCamera } from '../src/run/replay'
import { Recorder,Playback,readTape,type Tape } from '../src/run/records'
import { pace } from './pacer'

function check(t:Tape){
  const marks=chapterTicks(t),r=new Playback(t)
  assert.equal(marks.length,r.race.course.events.length)
  for(const [at,n] of marks.entries()){
    if(at){
      r.seek((n-1)*STEP)
      assert.equal(r.race.at,at-1)
    }
    r.seek(n*STEP)
    assert.equal(r.race.at,at)
    assert.equal(r.frame,n)
  }
  r.seek(t.frames*STEP)
  assert.equal(r.race.status,'done')
  assert.equal(r.race.resultTime,t.time)
}

for(const c of CIRCUITS){
  test(c.name+' TV preview clears on the same judge as a race and meets the chapter marks',()=>{
    const tape=previews[c.id]
    assert.ok(readTape(JSON.stringify(tape),c.id,'standard'))
    assert.equal(tape.falls,0)
    assert.ok(tape.time<c.par)
    assert.equal(!!tape.mega,c.id===0)
    check(tape)
  })
}

test('replay chapter times exclude idle time and accumulated penalties',()=>{
  const r=new Run(),recorder=new Recorder(r)
  for(let i=0;i<93;i++)recorder.tick(neutral())
  const retried=new Set([0,2,4,5])
  while(!r.hasEnded){
    const retry=r.status==='ground'&&r.s-r.e.start>4.5&&retried.delete(r.at)
    recorder.tick(pace(r),retry)
  }
  assert.equal(r.falls,4)
  const tape=recorder.finish()
  assert.equal(tape.origin,93)
  assert.ok(readTape(JSON.stringify(tape),0,'standard'))
  check(tape)
})

test('reduced motion omits automatic TV edits from the camera cycle',()=>{
  assert.equal(nextCamera('profile',false),'director')
  assert.equal(nextCamera('profile',true),'chase')
})
