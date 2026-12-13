import assert from 'node:assert/strict'
import { test } from 'node:test'
import { BALL, BRIDGE, ballAt, bridgeQuality, bridgeSweet, bridgeProgress, seat } from '../src/run/bridge'
import { COURSES } from '../src/run/courses'
import { Run, STEP } from '../src/run/Run'
import { onTime } from '../src/run/technique'
import { pace } from './pacer'
import { drill } from './player'

const at=COURSES[0].events.findIndex(e=>e.kind==='bridge')

test('bridge bearings swing at constant cable length and never intersect',()=>{
  const delta=BALL.pitch/8.32
  const rest=ballAt(0,0)
  assert.equal(rest.spin,0)
  assert.equal(rest.d,BALL.first)
  for(let n=0;n<960;n++){
    let last=-2
    for(let i=0;i<4;i++){
      const time=n*STEP,hit={at:i*delta,force:1.35}
      const {d,y,spin}=ballAt(i,time,hit)
      const length=Math.hypot(d-seat(i),BALL.length-BALL.radius-y)
      assert(Math.abs(length-BALL.length)<1e-8)
      assert(d-last>BALL.radius*2+.048)
      if(time<hit.at)assert.equal(spin,0)
      if(time>hit.at+2)assert(spin>3)
      last=d
    }
  }
})

function cross(technique:'three'|'four'|'long'|'passive'|'stall'|'side'){
  const r=new Run(0,'practice',at)
  for(let n=0;n<600&&r.at===at&&!r.falls;n++){
    const c=pace(r)
    if(r.status==='ground'){
      const d=-r.distance
      c.jump=technique==='three'?r.timing.perfect===true:technique==='four'?d>=seat(3)-.36:false
      c.boost=technique==='long'&&r.skipOpen&&d>=1.8
      if(technique==='stall'&&d>-.55)c.run=0
      if(technique==='side'&&d>-.18)c.steer=.96
    }
    r.step(c)
  }
  return r
}

test('standard, late and long dismounts leave on different balls with honest timings',()=>{
  const base=cross('three'),late=cross('four'),fast=cross('long')
  for(const [r,count] of [[base,3],[late,4],[fast,2]] as const){
    assert.equal(r.falls,0)
    assert.equal(r.at,at+1)
    assert.equal(r.bridge.hits.length,count)
    for(let i=1;i<count;i++){
      const dt=r.bridge.hits[i].at-r.bridge.hits[i-1].at
      assert(dt>.192&&dt<.292)
    }
  }
  assert(fast.total<base.total&&base.total<late.total)
  assert(fast.bridge.long)
  assert.equal(late.perfects,0)
})

test('balance, momentum and a deliberate dismount are necessary over the balls',()=>{
  for(const [route,pattern] of [['passive',/Jump off/],['stall',/Keep running/],['side',/tops/]] as const){
    const r=cross(route)
    assert.equal(r.falls,1)
    assert.match(r.reason,pattern)
    for(let i=0;i<230&&r.fallState;i++)r.step(pace(r))
    assert.equal(r.bridge.hits.length,0)
    assert.equal(r.bridge.leaving,false)
    assert.equal(r.at,at)
  }
})

test('white stripe matches score and the gold zone allows human reaction time',()=>{
  for(let d=BRIDGE.open;d<BRIDGE.close;d+=.0147){
    const p=bridgeProgress(d)
    assert.equal(onTime(bridgeQuality(d)),p>bridgeSweet[0]&&p<bridgeSweet[1])
  }
  for(const hz of [30,60,90,120]){
    for(let i=0;i<12;i++){
      const trial=drill(0,at,{delay:.296,jitter:.095,seed:411+i,hz})
      assert(trial.cleared)
    }
  }
})
