import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Run, STEP } from '../src/run/Run'
import { COURSES, freeSwing, isSwing, swingAt } from '../src/run/courses'
import { Playback, Recorder } from '../src/run/records'
import { ROPE_LINKS, ropeLaunch, SummitLine } from '../src/run/rope'
import { pace } from './pacer'

const near=(a:number,b:number,tolerance=1e-8)=>assert(Math.abs(a-b)<tolerance,`${a} is not within ${tolerance} of ${b}`)
const summit=COURSES[2].events.find(e=>e.kind==='rope')!.targets[0]

test('a released prop starts at the loaded grip and keeps an unstretched cable',()=>{
  let count=0
  for(const c of COURSES)for(const e of c.events)for(const m of e.targets){
    if(!isSwing(m))continue
    for(const phase of [.274,.38,.42,.585,1.441]){
      const time=phase*swingAt(m,0).period
      const hit=swingAt(m,time)
      const off={clock:32,time}
      const g=freeSwing(m,off.clock,off)
      near(g.gripS,hit.gripS)
      near(g.gripY,hit.gripY)
      near(g.gripX,hit.gripX)
      for(let n=0;n<680;n++){
        const d=freeSwing(m,off.clock+n*STEP,off)
        const axle=m.y+1.77+hit.length*Math.cos(.76)
        near(Math.hypot(d.gripS-hit.pivot,axle-d.gripY),hit.length)
      }
      count++
    }
  }
  assert(count>=45)
})

test('crossing from the pendulum to the catch preserves the original grip, velocity and arrival',()=>{
  let transfers=0
  for(const c of COURSES){
    const r=new Run(c.id,'elimination')
    while(!r.hasEnded&&r.frame<18000){
      const inFlight=r.flight
      r.step(pace(r))
      if(r.flight&&!r.flight.carry&&r.pose.reach==='bar'){
        const {to}=r.flight
        assert.deepEqual(r.pose.arrival,{x:to.x,y:to.y,z:-to.s})
      }
      if(inFlight&&!r.flight)assert.equal(r.pose.arrival,undefined)
      const {exit}=r.pose
      const m=r.mark
      if(!exit||!m||!isSwing(m))continue
      const d=freeSwing(m,r.clock,r.releases.get(m))
      near(d.gripS,-exit.z)
      near(d.gripX,exit.x)
      near(d.gripY,exit.y)
      if(!r.flight?.time){
        const ahead=freeSwing(m,r.clock+STEP,r.releases.get(m))
        const v=(ahead.gripS-d.gripS)/STEP
        const push=r.flight!.releaseSpeed!-v
        assert(push>=.409&&push<=1.491)
        transfers++
      }
    }
    assert.equal(r.status,'done')
  }
  assert(transfers>=8)
})

test('a buffered tap on the last pull waits for the Salmon Ladder bar to settle',()=>{
  const r=new Run(1,'practice',COURSES[1].events.findIndex(e=>e.kind==='ladder'))
  let time=-1
  for(let n=0;n<1800;n++){
    const c=pace(r)
    if(r.status==='hold'&&r.mark?.hold==='ladder'&&r.rung===r.mark.rise){
      c.jump=time<0&&r.pull<.123
      if(c.jump)time=r.clock
    }
    r.step(c)
    if(time>=0&&r.flight)break
  }
  assert(time>=0)
  assert(r.clock-time>.08&&r.clock-time<.15)
  assert.equal(r.pull,0)
  assert.equal(r.status,'air')
  assert(r.pose.exit?.bar)
  near(r.pose.exit.y,r.mark!.y+1.76+r.barLift)
  near(r.pose.exit.z,-r.mark!.s)
})

test('summit throw fixes the shackle, preserves every rope link and propagates toward the tail',()=>{
  const line=new SummitLine(summit)
  for(const side of [-1,1]){
    const off={clock:12,time:summit.rise-.26,side}
    for(let i=0;i<640;i++){
      line.update(off.clock+i*STEP,off)
      near(line.x[0],summit.x)
      near(line.y[0],line.top)
      for(let j=1;j<=ROPE_LINKS;j++){
        near(Math.hypot(line.x[j]-line.x[j-1],line.y[j]-line.y[j-1]),line.link)
        assert(line.y[j]<line.y[j-1])
      }
      if(i===21){
        assert((line.x[29]-summit.x)*side<-.23)
        near(line.x[ROPE_LINKS],summit.x)
      }
    }
    line.update(0)
    near(line.y[ROPE_LINKS],summit.y+.18)
    near(line.x[ROPE_LINKS],summit.x)
  }
  for(const t of [.6,.749,.993]){
    near(ropeLaunch(0,t,5).advance,0)
    near(ropeLaunch(t,t,5).advance,5)
    near(ropeLaunch(t,t,5).side,0)
  }
})

test('steering the dismount around either side of the rope survives recording and playback',()=>{
  for(const side of [-1,1]){
    const race=new Run(2,'standard'),rec=new Recorder(race)
    let push=0
    while(!race.hasEnded&&race.frame<18000){
      const c=pace(race)
      if(c.jump&&race.status==='hold'&&race.mark===summit&&race.raised>=summit.rise-.68)c.steer=side
      rec.tick(c)
      if(race.pose.ropeExit){
        assert.equal(race.pose.ropeExit.side,side)
        push=Math.max(push,side*(race.x-summit.x))
      }
    }
    assert(push>.32)
    assert.equal(race.status,'done')
    const tape=rec.finish(),replay=new Playback(tape)
    replay.seek(tape.frames*STEP)
    assert.equal(replay.race.releases.get(summit)?.side,side)
    assert.deepEqual(replay.race.splits,race.splits)
    assert.equal(replay.race.resultTime,race.resultTime)
  }
})
