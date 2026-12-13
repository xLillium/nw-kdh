import assert from 'node:assert/strict'
import {test} from 'node:test'
import {COURSES} from '../src/run/courses'
import {CLIFF,isTurn,ledgeLevel,ledgeSide,turnBeat,turnQuality,turnSweet} from '../src/run/cliff'
import {neutral,Run,STEP} from '../src/run/Run'
import {onTime} from '../src/run/technique'
import {pace} from './pacer'

const section=COURSES[2].events.find(e=>e.kind==='dimension')!
const bars=section.targets.slice(0,-1)

test('the turn cue predicts the height of both moving fingertip rails at the instant of the catch',()=>{
  let turns=0
  for(const [i,m] of bars.entries()){
    const next=section.targets[i+1]
    if(!isTurn(m,next))continue
    turns++
    let open=0
    for(let n=0;n<800;n++){
      const t=STEP*n
      const gain=ledgeLevel(next,t+CLIFF.flight)-ledgeLevel(m,t)
      const beat=turnBeat(m,next,t,CLIFF.period)
      assert.equal(beat.aligned,gain<=CLIFF.maxReach)
      assert.equal(beat.hot,beat.aligned)
      assert.equal(beat.phase>turnSweet[0]&&beat.phase<turnSweet[1],onTime(turnQuality(beat.phase)))
      if(beat.hot)open++
    }
    assert(open>360&&open<720)
  }
  assert.equal(turns,2)
})

test('the athlete faces each catch, keeps a planted hand and turns only in flight',()=>{
  const r=new Run(2,'practice',section.index)
  const hands=new Set<string>()
  let count=0,lastX=0,lastY=0,lastSign=1,planted=0,flight=0
  for(let n=0;n<3800&&r.at===section.index&&!r.falls;n++){
    const c=pace(r)
    if(r.status==='hold'&&r.turning)c.jump=r.timing.key==='jump'&&r.timing.hot
    const before=r.yaw
    r.step(c)
    if(r.status==='hold'){
      const m=r.mark!,side=ledgeSide(m)
      assert.equal(r.pose.action,'ledge')
      assert.equal(r.pose.side,side)
      assert.equal(r.yaw,-side*Math.PI/2)
      const left=r.pose.grips?.left,right=r.pose.grips?.right
      assert(left&&right)
      assert.equal(left.y,ledgeLevel(m,r.clock)+1.72)
      assert.equal(left.y,right.y)
      assert.equal(left.x,m.x+.205*side)
      assert.equal(left.x,right.x)
      assert( (right.z-left.z)*side>0 )
      hands.add(side<0?'right':'left')
      if(planted===r.target+1)assert(Math.min(Math.abs(left.z-lastX),Math.abs(right.z-lastY))<1e-6)
      planted=r.target+1;lastX=left.z;lastY=right.z
      lastSign=side
    }else if(r.turning&&r.flight){
      if(r.flight.time===0)count++
      flight++
      assert.equal(r.pose.reach,'ledge')
      assert.equal(r.pose.catchSide,-lastSign)
      assert.equal(r.pose.side,lastSign)
      assert.equal(r.pose.grips,undefined)
      assert(Math.abs(before-r.yaw)<.11)
      assert((r.yaw-before)*lastSign>=-1e-10)
    }
  }
  assert.equal(count,2)
  assert(flight>137)
  assert.equal(hands.size,2)
  assert.equal(r.at,section.index+1)
  assert.equal(r.falls,0)
})

test('jumping too high falls short of a grip, waiting for the next descent recovers',()=>{
  for(const wait of [false,true]){
    const r=new Run(2,'practice',section.index)
    let held=false,released=false
    for(let n=0;n<4200&&r.at===section.index&&!r.falls;n++){
      const c=pace(r)
      if(r.turning&&r.status==='hold'&&r.target===1){
        c.jump=false
        if(r.timing.key==='jump'){
          if(!held){
            const h=turnBeat(r.mark!,r.next,r.clock,r.holdTime)
            if(h.phase>.9||h.phase<.052)held=true
          }
          if(held&&(!wait||r.timing.hot)){c.jump=true;released=true}
        }
      }
      r.step(c)
    }
    assert(held&&released)
    assert.equal(r.falls,wait?0:1)
    if(!wait)assert.equal(r.reason,'Jump when the rail drops')
    else assert.equal(r.at,section.index+1)
  }
})

test('staying on a moving ledge costs grip even while forward movement is released',()=>{
  const r=new Run(2,'practice',section.index)
  while(r.frame<2400&&r.target!==2&&!r.falls)r.step(pace(r))
  assert.equal(r.target,2)
  const x=r.s
  let low=Infinity,high=-Infinity
  while(!r.falls&&r.frame<3550){
    r.step(neutral())
    if(!r.falls)assert.equal(r.s,x)
    low=Math.min(low,r.y);high=Math.max(high,r.y)
  }
  assert(high-low>.84)
  assert.equal(r.reason,'Grip lost')
})
