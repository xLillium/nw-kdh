import { test } from 'node:test'
import assert from 'node:assert/strict'
import { Run, STEP,neutral } from '../src/run/Run'
import { COURSES,logAngle,logRoll,LOG_RADIUS } from '../src/run/courses'
import { crossingQuality, glideQuality, jumpQuality, lift, onApproach, onTime, slideQuality,
  swingQuality, wallQuality, wheelQuality, zones, type Zone } from '../src/run/technique'
import { player } from './player'
import { pace } from './pacer'

function timed(stage:number,strategy:'target'|'early'|'rapid'|'boost'){
  const r=new Run(stage,'elimination')
  for(let i=0;i<18000&&!r.hasEnded;i++){
    const c=pace(r)
    if(strategy==='early')c.jump=r.timing.key==='jump'&&r.timing.hot
    if(strategy==='rapid')c.jump=r.frame%24===0
    if(strategy==='boost')c.boost=r.timing.key==='run'&&r.speed>1&&r.status==='ground'
    r.step(c)
    r.queue.length=0
  }
  return r
}

for(const c of COURSES){
  test(c.name+' gives clean timing a real speed advantage and rejects repeated taps',()=>{
    const clean=timed(c.id,'target'),first=timed(c.id,'early'),fast=timed(c.id,'boost')
    for(const trial of [clean,first,fast])assert(trial.reached)
    assert(clean.resultTime<first.resultTime)
    assert(fast.resultTime<clean.resultTime)
    assert(clean.perfects>first.perfects)
    assert.equal(clean.perfects,clean.nActions)
    assert.equal(clean.falls,0)
    assert.equal(timed(c.id,'rapid').reached,false)
  })
  test(c.name+' can be played from visible cues with delayed inputs and imperfect steering',()=>{
    let successes=0
    for(let i=0;i<16;i++){
      const r=new Run(c.id,'elimination')
      const next=player({delay:.24,jitter:.054,hz:[30,60,90,120][i%4],seed:232*i,
        balance:i%2?'keys':'axis',steerToNext:i%3===0?.73:0})
      while(!r.hasEnded&&r.frame<18000){r.step(next(r));r.queue.length=0}
      if(r.reached)successes++
    }
    assert(successes>=14,successes+' of 16 cleared')
  })
}

test('rotating sleeve and lateral force share angular speed independent of entry phase',()=>{
  for(const dt of [1/30,STEP,1/144]){
    let shift=0
    for(let i=0;i<375;i++)shift+=logRoll(3+(i+1)*dt,dt)*dt
    assert(Math.abs(shift-LOG_RADIUS*(logAngle(3)-logAngle(3+375*dt)))<1e-10)
  }
  let noInput=0,corrected=0
  for(let i=0;i<40;i++){
    for(const active of [false,true]){
      const r=new Run(0,'practice',1)
      const next=player({delay:.24,hz:[30,60,90,120][i%4],balance:active?'alert':'none',seed:i,jitter:.047})
      r.frame=Math.round(24.77*i/40/STEP);r.clock=r.frame*STEP
      r.step({...neutral(),run:1})
      for(let j=0;j<800&&r.at===1&&!r.fallState;j++)r.step(next(r))
      if(r.at>1){if(active)corrected++;else noInput++}
    }
  }
  assert(noInput<5)
  assert(corrected>34)
})

test('the small white region always represents a perfect grade',()=>{
  function inside(p:number,interval:Zone){return p>interval[0]&&p<interval[1]}
  for(let i=0;i<997;i++){
    const u=(i+.337)/997
    assert.equal(inside(u,zones.side),onTime(wallQuality(u)))
    assert.equal(inside(u,zones.swing),onTime(swingQuality(u)))
    assert.equal(inside(u,zones.glider),onTime(glideQuality(u)))
    assert.equal(inside(u,zones.wheel),onTime(wheelQuality(u)))
    assert.equal(inside(u,zones.slide),onTime(slideQuality(u)))
    assert.equal(inside(u,zones.transfer),onTime(crossingQuality(u)))
    for(const wide of [1.32,2.52,3.15,4.2,5.408]){
      assert.equal(inside(onApproach(u*wide,wide),zones.takeoff(wide)),onTime(jumpQuality(u*wide,wide)))
    }
  }
})
test('jump arcs keep a consistent vertical acceleration across ordinary transfer times',()=>{
  for(const time of [.42,.47,.54,.67,.75,.86]){
    const g=8*lift(time,.17,false,true)/(time*time)
    assert(g>=15.7&&g<16)
  }
})
