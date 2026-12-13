import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Run, STEP, neutral } from '../src/run/Run'
import { COURSES, isSwing } from '../src/run/courses'
import { Recorder, Playback } from '../src/run/records'
import { pace } from './pacer'

for(const course of COURSES) {
  test(course.name+' is clearable without a fall and exactly replayable',()=>{
    for(const bias of [-.3,0,.58]) {
      const r=new Run(course.id,'elimination')
      const tape=new Recorder(r)
      for(let n=0;n<27;n++)tape.tick(neutral())
      const actions=new Set<string>()
      for(let i=0;i<18000&&!r.hasEnded;i++){
        tape.tick(pace(r,bias));actions.add(r.pose.action)
        assert([r.y,r.s,r.x,r.pose.phase,r.pose.time,r.speed,r.pose.vy,r.yaw,r.flow].every(Number.isFinite))
        if(r.status==='hold'&&isSwing(r.mark!))assert(r.pose.grips?.right)
        if(r.falls)assert.fail(r.e.name+' / '+r.reason+' at '+r.elapsed.toFixed(2)+'s '+r.s)
        r.queue.length=0
      }
      assert.equal(r.status,'done')
      assert.equal(r.splits.length,course.events.length)
      assert(r.flow>=.8)
      assert(actions.has('buzzer')&&actions.has('run')&&actions.has('jump'))
      const t=tape.finish()
      const ghost=new Playback(t)
      ghost.seek(t.frames*STEP)
      assert.equal(ghost.race.status,'done')
      assert.equal(ghost.race.resultTime,r.resultTime)
      assert.deepEqual(ghost.race.splits,r.splits)
      if(!bias)console.log(course.name,'time',r.total.toFixed(3),'flow',r.flow,'inputs',tape.controls.length/2,actions)
    }
  })
}
test('130 ms coyote allows a late jump and never a second free kick',()=>{
  const r=new Run(),c={...neutral(),run:1}
  while(r.distance>=0)r.step(c)
  for(let i=0;i<13;i++)r.step(c)
  assert(r.distance<-.6)
  r.step({...c,jump:true})
  assert.equal(r.status,'air')
  for(let i=0;i<7;i++) r.step({...c,jump:true})
  assert.equal(r.flight?.index,0)
})
test('140 ms buffer transfers a jump across a landing',()=>{
  const r=new Run()
  while(r.status!=='air')r.step(pace(r))
  while(r.flight&&r.flight.duration-r.flight.time>.046)r.step(pace(r))
  r.step({...neutral(),run:1,jump:true})
  for(let n=0;n<22;n++)r.step({...neutral(),run:1})
  assert.equal(r.flight?.index,1)
})
test('sub-250 ms reset after water contact, elimination and pre-run stationary clock',()=>{
  for(const mode of ['standard','elimination'] as const) {
    const r=new Run(0,mode)
    for(let i=0;i<120;i++)r.step(neutral())
    assert.equal(r.total,0)
    while(!r.falls)r.step({...neutral(),run:1})
    while(r.status==='fall')r.step(neutral())
    const t=r.clock
    while(r.fallState)r.step(neutral())
    assert(r.clock-t<.25)
    assert.equal(r.status,mode==='standard'?'ground':'out')
    if(mode==='standard'){assert.equal(r.s,r.checkpoint);assert.equal(r.bonus,1.75)}
  }
})
test('wrong release, no slide, no grip and missed launch all have distinct consequences',()=>{
  for(const [id,event,kind] of [[0,'rings','release'],[0,'rush','slide'],[1,'ladder','grip'],[1,'wall','wall']] as const){
    const r=new Run(id,'practice',COURSES[id].events.findIndex(e=>e.kind===event))
    for(let i=0;i<2800&&!r.falls;i++){
      const c=pace(r)
      if(kind==='release'&&r.holdTime>.252)c.jump=true
      if(kind==='slide')c.slide=false
      if(kind==='grip'&&r.status==='hold')c.jump=false
      if(kind==='wall')c.jump=false
      r.step(c)
    }
    assert.equal(r.falls,1,kind)
    assert(r.reason)
  }
})

test('one bar stays in both hands and lands on the next rack',()=>{
  for(const [id,event,count] of [[0,'bars',2],[2,'double',1]] as const) {
    const index=COURSES[id].events.findIndex(e=>e.kind===event)
    const r=new Run(id,'practice',index)
    let transfers=0,frames=0
    let last:{x:number,y:number,z:number}|undefined
    for(let i=0;i<1500&&r.at===index;i++) {
      const carrying=!!r.flight?.carry
      const c=pace(r)
      // Include a pull launched from inside the animation buffer.
      if(r.mark?.hold==='ladder'&&r.status==='hold'&&r.pull<.124)c.jump=true
      r.step(c)
      const g=r.pose.grips
      if(r.flight?.carry){
        if(!carrying)transfers++
        frames++
        assert(g?.left&&g?.right)
        const left=g.left,right=g.right
        assert.equal(left.y,right.y)
        assert.equal(left.z,right.z)
        assert(Math.abs((right.x-left.x)/2-r.flight.carry.gripWidth)<1e-6)
        if(last)assert(Math.hypot(last.x-left.x,last.y-left.y,last.z-left.z)<.105)
        last={...left}
      }else if(carrying){
        assert.equal(r.status,'hold')
        assert(g?.left&&last)
        assert(Math.abs(g.left.z+r.mark!.s)<.00001)
        assert(Math.abs(g.left.z-last.z)<.1)
        last=undefined
      }
    }
    assert.equal(r.falls,0)
    assert.equal(transfers,count)
    assert(frames>47*count)
    assert.equal(r.at,index+1)
  }
})
