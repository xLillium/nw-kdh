import assert from 'node:assert/strict'
import { test } from 'node:test'
import { MotionFrame } from '../src/render/MotionFrame'
import { Run,STEP,neutral } from '../src/run/Run'
import { Recorder } from '../src/run/records'
import { COURSES } from '../src/run/courses'
import { pace } from './pacer'

function deviation(samples:number[]) {
  const mean=samples.reduce((n,x)=>n+x,0)/samples.length
  return Math.sqrt(samples.reduce((n,x)=>n+(x-mean)**2,0)/samples.length)
}
test('144 Hz and 240 Hz displays get a new, evenly spaced position between physics ticks',()=>{
  for(const hz of [144,165,240]){
    const r=new Run(),sample=new MotionFrame()
    let remaining=0,t=0,lastPosition=0,held=0
    const rawDeltas:number[]=[],deltas:number[]=[]
    for(let i=1;i<=hz;i++) {
      const dt=1/hz
      remaining+=dt
      while(remaining>=STEP){
        sample.capture(r);r.step({...neutral(),run:1});remaining-=STEP
      }
      const frame=sample.sample(r,remaining/STEP)
      if(t>.688){
        rawDeltas.push(r.s-held);deltas.push(frame.s-lastPosition)
        assert(frame.s>lastPosition)
        assert(Math.abs(frame.clock-(t+dt-STEP))<1e-8)
      }
      t+=dt;lastPosition=frame.s;held=r.s
    }
    const ratio=deviation(deltas)/deviation(rawDeltas)
    assert(ratio<.045,'movement jitter still high '+ratio)
    console.log(hz+' Hz, standard deviation of frame travel in mm',
      (deviation(rawDeltas)*1000).toFixed(2),'→',(deviation(deltas)*1000).toFixed(2))
  }
})

test('interpolation leaves judgment, times, grip positions and tapes deterministic',()=>{
  for(const stage of COURSES){
    const r=new Run(stage.id),base=new Run(stage.id)
    const shown=new MotionFrame(),tape=new Recorder(r),expected=new Recorder(base)
    let carried=0
    for(let n=0;n<15000&&!r.hasEnded;n++) {
      const control=pace(r)
      shown.capture(r)
      tape.tick(control)
      expected.tick(pace(base))
      const here=r.s
      const pose=r.pose
      for(const ratio of [.2,.7]){
        const view=shown.sample(r,ratio)
        assert(Number.isFinite(view.s)&&Number.isFinite(view.y)&&Number.isFinite(view.pose.phase))
        assert.equal(view.e,r.e)
        if(view.pose.grips?.left&&view.flight?.carry){
          assert(Math.abs(view.pose.grips.left.y-view.pose.grips.right!.y)<1e-6)
          carried++
        }
      }
      assert.equal(r.pose,pose);assert.equal(r.s,here)
      assert.equal(r.y,base.y);assert.equal(r.s,base.s)
      r.queue.length=base.queue.length=0
    }
    assert(r.reached)
    if(stage.id!==1)assert(carried>80)
    assert.deepEqual(tape.finish(),expected.finish())
  }
})

test('neither a splash nor a wrapped stride contaminates the next motion frame',()=>{
  const r=new Run(),m=new MotionFrame(),c={...neutral(),run:1}
  let wraps=0
  for(let n=0;n<660;n++){
    const a=r.pose.phase
    m.capture(r)
    r.step(c)
    const v=m.sample(r,.5)
    if(v.pose.action==='run'&&a-r.pose.phase>.5&&r.s>2){
      assert(v.pose.phase>.88||v.pose.phase<.12)
      wraps++
    }
    if(r.falls&&!r.fallState){
      assert(!v.pose.missed)
      assert(v.s>=r.checkpoint-.001)
      if(r.speed>1)break
    }
  }
  assert(r.falls===1&&wraps>4)
})
