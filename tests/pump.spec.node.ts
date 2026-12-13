import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Run, STEP } from '../src/run/Run'
import { COURSES, isSwing, swingAt, swingPeriod, freeSwing, type Mark } from '../src/run/courses'
import { Pump, TUCK_END } from '../src/run/swing'
import { Playback, Recorder } from '../src/run/records'
import { pace } from './pacer'

const grips=COURSES.flatMap(c=>c.events.flatMap(e=>e.targets.filter(isSwing)))

function arc(m:Mark,stop:number,rate=120) {
  const pump=new Pump(),period=swingPeriod(m)
  let frames=0
  while(pump.time<period*.422){
    pump.advance(m,1/rate,pump.time<period*stop)
    frames++
  }
  return {pump,elapsed:frames/rate}
}

test('untouched grips have their original period and a timed tuck beats holding slide',()=>{
  assert.equal(new Set(grips.map(m=>m.hold)).size,4)
  for(const m of grips){
    const base=arc(m,0),power=arc(m,TUCK_END),late=arc(m,.52)
    assert(Math.abs(base.elapsed-base.pump.time)<1e-8)
    assert(power.elapsed<base.elapsed-.12)
    assert(late.elapsed>=base.elapsed)
    assert(power.pump.clean&&!late.pump.clean&&!base.pump.clean)
    for(const hz of [30,60,90,120,240]){
      const other=arc(m,TUCK_END,hz)
      assert(other.pump.clean)
      assert(Math.abs(other.elapsed-power.elapsed)<=.054)
    }
  }
})

test('pump never accumulates beyond one stroke, even if slide is mashed',()=>{
  const pump=new Pump()
  for(const m of grips){
    pump.reset()
    assert.equal(pump.time,0)
    assert.equal(pump.tuck,0)
    assert.equal(pump.extension,0)
    for(let i=0;i<966;i++){
      pump.advance(m,STEP,(i%7)<4)
      assert(pump.extension>=0&&pump.extension<=1.00001)
      assert(pump.rate>=.713&&pump.rate<1.53)
      assert(pump.tuck>=0&&pump.tuck<=1)
    }
  }
})

test('damped cables and props preserve position and velocity at a power release',()=>{
  const h=1e-5
  for(const m of grips){
    const {pump}=arc(m,TUCK_END)
    for(const phase of [.274,.345,.422,.563]){
      const off={clock:12,time:phase*swingPeriod(m),rate:pump.rate}
      const held=swingAt(m,off.time),before=swingAt(m,off.time-h*off.rate)
      const now=freeSwing(m,off.clock,off),after=freeSwing(m,off.clock+h,off)
      for(const field of ['gripX','gripY','gripS'] as const){
        assert(Math.abs(now[field]-held[field])<1e-9)
        const a=(held[field]-before[field])/h,b=(after[field]-now[field])/h
        assert(Math.abs(a-b)<.001,`${field} changes from ${a} to ${b}${m.hold}`)
      }
    }
  }
})

test('full power swing runs keep their release frames in the saved replay',()=>{
  for(const course of COURSES){
    const r=new Run(course.id,'standard'),rec=new Recorder(r)
    const beats:[number,number,number][]=[]
    while(!r.hasEnded&&r.frame<18000){
      const winding=r.swinging
      rec.tick(pace(r,0,false,true))
      if(winding&&r.status==='air'){
        assert(r.pump.clean)
        beats.push([r.frame,r.s,r.y])
      }
      r.queue.length=0
    }
    assert.equal(r.falls,0)
    assert.equal(r.status,'done')
    assert.equal(beats.length,course.events.flatMap(e=>e.targets.filter(isSwing)).length)
    const replay=new Playback(rec.finish())
    for(const [frame,s,y] of beats){
      replay.seek(frame*STEP)
      assert.equal(replay.race.s,s)
      assert.equal(replay.race.y,y)
      assert.equal(replay.race.pump.clean,true)
    }
    replay.seek(150)
    assert.equal(replay.race.resultTime,r.resultTime)
    assert.deepEqual(replay.race.splits,r.splits)
  }
})
