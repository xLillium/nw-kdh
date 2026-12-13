import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COURSES } from '../src/run/courses'
import { Run, STEP } from '../src/run/Run'
import { Carriage, freeGlider, glideZone, gliderAt, railY } from '../src/run/glider'
import { pace } from './pacer'

const section=COURSES[1].events.find(e=>e.kind==='glider')!

test('tucking on each descent adds real momentum, with no speed from button spam',()=>{
  for(const m of section.targets.slice(0,2)){
    const ride=(input:(step:number)=>boolean)=>{
      const trolley=new Carriage()
      trolley.start(.946)
      let last=m.s,steps=0
      while(trolley.progress<1&&steps<500){
        const g=trolley.advance(m,STEP,input(steps++))
        assert(g.gripS>=last&&g.gripS<=m.s+m.span+1e-8)
        assert(Math.abs(g.gripY-railY(m,(g.gripS-m.s)/m.span))<1e-9)
        assert(trolley.tuck>=0&&trolley.tuck<=1)
        last=g.gripS
      }
      assert.equal(last,m.s+m.span)
      return steps
    }
    const smooth=ride(()=>true)
    const tapping=ride(step=>step%3===0)
    const rest=ride(()=>false)
    assert(smooth<tapping&&tapping<rest)
    assert(rest-smooth>4)
  }
})

test('the first axle brakes after release while both hands reach for the second',()=>{
  const r=new Run(1,'practice',section.index)
  const [a,b]=section.targets
  let clicks=0,transfers=0,loaded=0
  for(let i=0;i<1200&&r.at===section.index&&!r.falls;i++){
    r.step(pace(r))
    if(r.status==='hold'){
      loaded++
      const {gripS,gripY}=gliderAt(r.mark!,r.carriage.progress)
      for(const grip of [r.pose.grips?.left,r.pose.grips?.right]){
        assert(grip)
        assert.equal(grip.z,-gripS)
        assert.equal(grip.y,gripY)
      }
    }
    if(r.flight?.index===1&&r.target===0){
      const off=r.releases.get(a)!
      const g=freeGlider(a,r.clock,off)
      assert(off&&g.gripS-gliderAt(a,off.time).gripS<.41)
      assert(!r.releases.has(b))
      if(r.flight.time===0)transfers++
      assert(!r.pose.grips)
      if(r.pose.exit)assert.equal(-r.pose.exit.z,g.gripS)
    }
    clicks+=r.queue.filter(x=>x.type==='rail').length
    r.queue.length=0
  }
  assert.equal(transfers,1)
  assert(loaded>120)
  assert(clicks>9)
  assert.equal(r.falls,0)
  assert.equal(r.at,section.index+1)
})

test('ignoring the gold curve or releasing too soon misses the next grip',()=>{
  for(const early of [false,true]){
    const r=new Run(1,'practice',section.index)
    while(!r.falls&&r.frame<900){
      const c=pace(r)
      if(r.status==='hold'){
        c.jump=early&&r.holdTime>=.25
        const range=glideZone(r.mark!)
        if(c.jump)assert(r.carriage.progress<range[0])
      }
      r.step(c)
    }
    assert.equal(r.falls,1)
    assert.equal(r.reason,early?'Wait for the gold curve':'Jump before the rail ends')
    assert.equal(r.status,'fall')
    assert(r.releases.has(section.targets[0]))
    while(r.fallState)r.step(pace(r))
    assert.equal(r.releases.size,0)
  }
})
