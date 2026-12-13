import assert from 'node:assert/strict'
import { test } from 'node:test'
import { COURSES,CIRCUITS } from '../src/run/courses'
import { Practice,nextPace } from '../src/run/Practice'
import { neutral,Run,STEP } from '../src/run/Run'
import { demos } from '../src/run/demos'
import { pace } from './pacer'

function demo(p:Practice,route:number){
  const r=new Run(p.stage,'practice',p.at)
  p.route=route;p.reset(true)
  let result
  const actions:string[]=[]
  while(!result&&r.frame<3000){
    result=p.step(r)
    if(p.call&&p.call!==actions.at(-1))actions.push(p.call)
    r.queue.length=0
  }
  assert.equal(result,'loop',p.scene.name)
  const a=p.attempt!
  assert.equal(r.falls,0,p.scene.name)
  assert.equal(r.splits.length,1)
  assert.equal(Math.round(a.time/STEP),p.guide.frames,p.scene.name+' '+p.guide.name)
  assert.equal(a.perfects,a.total,p.scene.name+' '+p.guide.name)
  assert.equal(a.mega,p.guide.name==='Mega Wall')
  if(p.guide.inputs.length>2)assert(actions.length>0)
  return a.time
}

test('every obstacle has an input-only demonstration with a perfect clear, including all optional routes',()=>{
  let count=0
  assert.equal(CIRCUITS.length,demos.length)
  for(const c of CIRCUITS){
    assert.equal(demos[c.id].length,c.events.length)
    for(const [at,e] of c.events.entries()){
      const p=new Practice(c.id,at)
      assert.equal(p.scene,e)
      assert(p.choices.length>0)
      let base
      for(const [i,tape] of p.choices.entries()){
        assert.equal(tape.inputs.length%2,0)
        let jump=-100,boost=-100
        for(let j=0;j<tape.inputs.length;j+=2){
          const t=tape.inputs[j],bits=tape.inputs[j+1]
          assert(t>=0&&t<tape.frames)
          assert(j===0||t>tape.inputs[j-2])
          if(bits&1){assert(t-jump>=18);jump=t}
          if(bits&4){assert(t-boost>=24);boost=t}
        }
        const time=demo(p,i)
        if(base&&tape.name!=='Mega Wall')assert(time<base)
        if(!i)base=time
        assert.equal(p.clears,0)
        assert.equal(p.streak,0)
        assert.equal(p.misses,0)
        assert.equal(p.attempt?.best,undefined)
        count++
      }
    }
  }
  assert(count>=31)
})

test('demonstrations loop without leaking phase or a held jump and playing consumes only actual controls',()=>{
  const p=new Practice(0,0)
  const t=demo(p,0)
  const markers=p.attempt!.presses
  assert.equal(markers.length,5)
  assert(markers.every(m=>m.delta===0&&m.key==='jump'))
  p.demoRate=nextPace(p.demoRate)
  assert.equal(demo(p,0),t)
  assert.deepEqual(p.attempt!.presses,markers)
  p.reset(false)
  const r=new Run(0,'practice',0)
  for(let i=0;i<80;i++)p.step(r)
  assert.equal(r.total,0)
  let action
  while(!action&&r.frame<1400)action=p.step(r,{...neutral(),run:1})
  assert.equal(action,'again')
  assert.equal(p.misses,1)
  assert.equal(p.streak,0)
  assert(!p.attempt)
})

function play(p:Practice,bias:number){
  const r=new Run(p.stage,'practice',p.at)
  p.reset(false)
  let action
  while(!action&&r.frame<3000){
    action=p.step(r,pace(r,bias))
    r.queue.length=0
  }
  assert.equal(action,'clear')
  return p.attempt!
}

test('timing feedback scores the press in its own band, separates slow practice and keeps a local streak',()=>{
  const p=new Practice(0,0)
  const clean=play(p,0)
  assert.equal(clean.best,clean.time)
  assert.equal(clean.streak,1)
  assert(clean.presses.length>=5)
  const delayed=play(p,-.63)
  assert.equal(delayed.streak,2)
  assert.equal(delayed.best,Math.min(clean.time,delayed.time))
  assert(delayed.presses.some(m=>m.delta>0))
  p.speed=nextPace(p.speed)
  assert.equal(p.speed,.5)
  const slow=play(p,.95)
  assert(slow.presses.some(m=>m.delta<0))
  assert.equal(slow.best,slow.time)
  assert.equal(slow.streak,3)
  assert.equal(slow.speed,.5)
  demo(p,0)
  assert.equal(p.clears,3)
  p.reset(false)
  const r=new Run(p.stage,'practice',p.at)
  p.step(r,{...neutral(),run:1})
  r.retry()
  let action
  while(!action&&r.frame<600)action=p.step(r)
  assert.equal(action,'again')
  assert.equal(p.streak,0)
  assert.equal(p.clears,3)
  assert.equal(p.misses,1)
})

test('a drill stops at the next split, advances between venues and cannot roll into another stage',()=>{
  let current:Practice|undefined=new Practice(0,0)
  for(const c of COURSES)for(const [at,e] of c.events.entries()){
    assert(current)
    assert.equal(current.scene,e)
    assert.equal(current.stage,c.id)
    assert.equal(current.at,at)
    const result=play(current,.04)
    assert.equal(result.best,result.time)
    const loc:{stage:number,at:number}|undefined=current.next
    current=loc?new Practice(loc.stage,loc.at):undefined
  }
  assert.equal(current,undefined)
})

test('the scorecard reports real movement on the apparatus rather than total course time or raw taps',()=>{
  const report=(stage:number,at:number,route=0)=>{
    const p=new Practice(stage,at)
    demo(p,route)
    const detail=p.attempt!.detail!
    assert.ok(detail,p.scene.name)
    return Object.fromEntries(detail.items)
  }
  const rope=report(2,6)
  assert(+rope['Power pulls']>=10)
  assert(parseFloat(rope['Climb rate'])>1.3)
  assert(parseFloat(rope['On gold'])<.35)
  assert.equal(report(1,4).Rungs,'5')
  const ladder=report(2,4)
  assert.equal(ladder.Rungs,'8')
  assert(parseFloat(ladder['Per step'])>=.35&&parseFloat(ladder['Per step'])<=.46)
  assert.equal(report(0,4)['Power swings'],'0/3')
  assert.equal(report(0,4,1)['Power swings'],'3/3')
  assert.equal(report(1,5)['In tuck'],'0%')
  assert(parseFloat(report(1,5,1)['In tuck'])>70)
  assert(parseFloat(report(0,1)['In center'])>60)
  assert(parseFloat(report(1,1)['Peak speed'])>30)
})
