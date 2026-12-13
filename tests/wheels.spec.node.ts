import assert from 'node:assert/strict'
import {test} from 'node:test'
import {COURSES} from '../src/run/courses'
import {neutral,Run,STEP} from '../src/run/Run'
import {crossingPhase,hitSpoke,openCycle,WHEEL,wheelAngle,wheelPlane,wheelTime,wheelWindow} from '../src/run/wheels'
import {pace} from './pacer'
import {Recorder,Playback} from '../src/run/records'

const section=COURSES[2].events.find(e=>e.kind==='fishbone')!
const posts=section.targets.slice(0,-1)

test('Burst can take a shortcut across two moving arms and replays the same route',()=>{
  const full=(fast:boolean)=>{
    const r=new Run(2),tape=new Recorder(r)
    let vaults=0,start=0
    while(!r.hasEnded&&!r.falls&&r.frame<9000){
      tape.tick(pace(r,0,fast),false)
      if(r.pose.action==='dash'&&r.flight?.time===0){
        vaults++
        assert(r.mark?.hold==='post')
        assert.equal(r.flight.index,r.target+2)
        assert(r.energy<.6)
      }
      if(r.at===section.index&&!start)start=r.frame
    }
    assert.equal(r.falls,0)
    assert.equal(r.status,'done')
    if(fast){
      assert(vaults>=1)
      const saved=tape.finish()
      const replay=new Playback(saved)
      while(replay.frame<saved.frames)replay.tick()
      assert.deepEqual(replay.race.splits,r.splits)
      assert.equal(replay.race.resultTime,r.resultTime)
    }else assert.equal(vaults,0)
    return r.splits[section.index].time-start*STEP
  }
  assert(full(true)<full(false)-.7)
})

test('Burst never skips a wheel when pressed outside the cyan band',()=>{
  const r=new Run(2,'practice',section.index)
  let pressed=0
  while(!r.falls&&r.at===section.index&&r.frame<2800){
    const c=pace(r)
    if(r.canSkip&&r.timing.progress>.47){
      c.boost=true;pressed++
    }
    r.step(c)
    assert.notEqual(r.pose.action,'dash')
  }
  assert(pressed>=2)
  assert.equal(r.falls,0)
  assert.equal(r.at,section.index+1)
})

test('each crossing predicts the position of its own rotor at the time of arrival',()=>{
  let reversed=0
  for(const [i,m] of posts.entries()){
    if(m.rise<0)reversed++
    const next=section.targets[i+1]
    const center=wheelPlane(m,next)
    for(let j=0;j<320;j++){
      const now=j*STEP
      const phase=crossingPhase(m,next,now)
      const t=now+wheelTime(next)/2
      const angle=Math.abs(wheelAngle(m,t)/Math.PI)
      assert(Math.abs(angle%1-phase)<1e-8)
      const pad={s:center,x:0,y:section.y+.715}
      if(phase<.038||phase>.962)assert(hitSpoke(section,m,next,pad,t))
      if(phase>=wheelWindow[0]&&phase<=wheelWindow[1])assert(!hitSpoke(section,m,next,pad,t))
      assert(!hitSpoke(section,m,next,{...pad,s:m.s},t))
    }
  }
  assert.equal(reversed,3)
})

test('crossing at the first flash, the white mark and the closing edge works at varied starting phases',()=>{
  for(const target of [.247,.5,.732]){
    for(let offset=0;offset<134;offset+=7){
      const r=new Run(2,'practice',section.index)
      let catches=0,steps=0
      for(let j=0;j<offset;j++)r.step(neutral())
      while(r.at===section.index&&!r.falls&&steps++<2300){
        const c=pace(r),h=r.timing
        if(r.status==='hold'){
          const m=r.mark!
          assert.equal(m.hold,'post')
          if(!r.holdTime)catches++
          assert.equal(r.pose.action,'poise')
          assert.equal(r.pose.side,r.target%2?1:-1)
          assert.equal(r.pose.grounded,true)
          assert.equal(r.pose.grips,undefined)
          assert.equal(h.hot,openCycle(m,r.next,r.clock,r.holdTime))
          c.jump=h.hot&&h.progress>=target
        }
        r.step(c)
      }
      assert.equal(r.falls,0,'offset '+offset+' at '+target+' / '+r.reason)
      assert.equal(catches,posts.length)
      assert.equal(r.at,section.index+1)
    }
  }
})

test('a late arrival with no reaction time can wait for a fresh gold signal',()=>{
  const [m,next]=section.targets
  const late=(.642-m.seed)*m.rise-wheelTime(next)/2
  assert(!openCycle(m,next,late,0))
  assert(!openCycle(m,next,late+.03,.03))
  assert(openCycle(m,next,late+.8,.8))
  const r=new Run(2,'practice',section.index)
  while(r.status!=='hold'&&r.frame<600)r.step(pace(r))
  while(r.holdTime<1.37&&!r.falls)r.step(neutral())
  assert.equal(r.falls,0)
  assert(r.grip>.45)
  while(!r.falls&&r.at===section.index&&r.frame<2000)r.step(pace(r))
  assert.equal(r.falls,0)
  assert.equal(r.at,section.index+1)
})

test('an early press is buffered but running into a moving arm or waiting too long is a fall',()=>{
  for(const action of ['early','unsafe','wait']){
    const r=new Run(2,'practice',section.index)
    let pressed=false,impact=false,held=0
    while(!r.falls&&r.target<1&&r.frame<1200){
      const c=pace(r)
      if(r.status==='hold'){
        held=r.holdTime
        const u=r.timing.progress
        c.jump=!pressed&&(action==='early'?u>.155&&u<.164:action==='unsafe'&&u>.974&&u<.983)
        if(c.jump)pressed=true
      }
      r.step(c)
      if(r.fallState&&r.fallOrigin==='air'){
        const [m,next]=posts
        impact=hitSpoke(section,m,next,r,r.clock)
      }
    }
    if(action==='early'){
      assert(pressed)
      assert.equal(r.falls,0)
      assert.equal(r.target,1)
    }else if(action==='unsafe'){
      assert(pressed)
      assert.equal(r.falls,1)
      assert(impact)
      assert.equal(r.reason,'Wait for a gap in the spokes')
    }else{
      assert(held>=WHEEL.limit-STEP)
      assert.equal(r.reason,'Jump before you lose balance')
    }
  }
})
