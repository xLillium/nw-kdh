import assert from 'node:assert/strict'
import { test } from 'node:test'
import { neutral, Run, STEP } from '../src/run/Run'
import { CIRCUITS, COURSES, LADDER_STEP, SHAFT_HEIGHT, SKY_RUNGS, TOWER, TOWER_HEIGHT } from '../src/run/courses'
import { ClimbBeat, PRESS_SWEET } from '../src/run/climbBeat'
import { catchPath,slip } from '../src/run/belay'
import { Playback, Recorder } from '../src/run/records'
import { pace } from './pacer'
import { player } from './player'

function advanceTo(r:Run,at:number) {
  while((r.at<at||r.status!=='hold')&&!r.hasEnded&&r.frame<6000)r.step(pace(r))
  assert.equal(r.at,at)
  assert.equal(r.status,'hold')
}

function runClimb(usePower:boolean) {
  const r=new Run(TOWER.id)
  const rec=new Recorder(r)
  for(let i=0;i<57;i++)rec.tick(neutral())
  assert.equal(r.elapsed,0)
  const count:Record<string,number>={}
  while(!r.hasEnded&&r.frame<6400){
    const c=pace(r)
    if(!usePower&&(r.mark?.hold==='chimney'&&!r.climbBeat.peak||r.mark?.hold==='rope'&&!r.ropeReady))c.jump=false
    const meters=r.altitude,at=r.at
    rec.tick(c)
    for(const sig of r.queue)count[sig.type]=(count[sig.type]||0)+1
    r.queue.length=0
    assert(r.altitude>=meters-1e-8,'height meter fell at tick '+r.frame)
    assert(r.altitude-meters<.04,'stair step in height meter at tick '+r.frame)
    assert(r.altitude>=0&&r.altitude<=25)
    if(r.at>at){
      assert.equal(r.splits.length,r.at)
      assert.equal(r.status,'hold')
      assert.equal(r.mark,r.e.targets[0])
      assert.equal(r.y,r.e.y)
      assert.equal(r.pose.grounded,false)
      assert(r.pose.grips?.left&&r.pose.grips.right)
      assert.equal(r.stageTime,0)
    }
  }
  assert.equal(r.status,'done')
  assert.equal(r.altitude,TOWER_HEIGHT)
  assert.equal(count.rung,15)
  assert.equal(count.seal,1)
  assert.equal(count.checkpoint,2)
  assert.equal(count.buzzer,1)
  assert.equal(r.splits.length,3)
  assert.equal(r.splits[2].time,r.resultTime)
  assert.equal(r.falls,0)
  assert.equal(r.climbBeat.pushes,usePower?13:0)
  assert.equal(r.climbBeat.accurate,r.climbBeat.pushes)
  return rec.finish()
}

test('the 25 m encore is independent from the three-round cup with continuous geometry',()=>{
  assert.equal(COURSES.length,3)
  assert.equal(CIRCUITS[TOWER.id],TOWER)
  assert(TOWER.vertical)
  const [shaft,ladder,line]=TOWER.events
  assert.equal(shaft.top,SHAFT_HEIGHT)
  assert.equal(shaft.targets.at(-1),ladder.targets[0])
  assert.equal(ladder.targets.at(-1),line.targets[0])
  assert.equal(ladder.top,SHAFT_HEIGHT+LADDER_STEP*SKY_RUNGS)
  assert.equal(line.top,TOWER_HEIGHT)
  assert.equal(TOWER_HEIGHT,25)
  assert(TOWER.limit>TOWER.par)
})

test('height is monotonic on the clean line, drives save time, all three splits survive replay',()=>{
  const fast=runClimb(true),steady=runClimb(false)
  assert(steady.time-fast.time>4.5)
  assert(fast.time<TOWER.par)
  assert(steady.time<TOWER.limit)
  assert(fast.perfects>steady.perfects)
  for(const tape of [fast,steady]){
    assert.equal(tape.origin,57)
    const p=new Playback(tape)
    for(const split of tape.splits){
      p.seek(split.time)
      assert.deepEqual(p.race.splits.at(-1),split)
    }
    p.seek(tape.frames*STEP)
    assert.equal(p.race.resultTime,tape.time)
    assert.equal(p.race.status,'done')
    assert.deepEqual(p.race.splits,tape.splits)
    assert.equal(p.race.perfects,tape.perfects)
  }
})

test('each diagonal stance accepts a single drive, including at the frame boundary',()=>{
  for(const early of [false,true]){
    const beat=new ClimbBeat()
    let last=-1
    for(let i=0;i<1800&&!beat.peak;i++){
      if(beat.open&&(early||beat.phase>=PRESS_SWEET[0])){
        assert(Math.floor(beat.step)>last);last=Math.floor(beat.step)
        beat.drive()
        assert(!beat.open)
      }
      const s=beat.speed,h=beat.height
      beat.tick(STEP,1)
      assert(beat.height>=h&&beat.height-h<.012)
      if(!beat.peak)assert(Math.abs(beat.speed-s)<.13)
    }
    assert.equal(beat.height,SHAFT_HEIGHT)
    assert.equal(beat.speed,0)
    assert.equal(beat.pushes,13)
    assert.equal(beat.accurate,early?0:13)
    beat.reset()
    assert.equal(beat.step,0)
    assert.equal(beat.pushes,0)
    assert.equal(beat.accurate,0)
  }
})

test('jump and hold do not burn grip while waiting to start at a high checkpoint',()=>{
  for(const at of [1,2]){
    const r=new Run(3,'practice',at)
    const before=structuredClone(r.pose.grips)
    assert(before?.left&&before.right)
    for(let i=0;i<475;i++)r.step(neutral())
    assert.equal(r.grip,1)
    assert.equal(r.status,'ready')
    assert.equal(r.altitude,TOWER.events[at].y)
    assert.equal(r.total,0)
    assert.deepEqual(before,r.pose.grips)
    r.step({...neutral(),jump:true})
    assert.equal(r.status,'hold')
    assert.equal(r.rung,0)
    assert.equal(r.pose.grounded,false)
    assert.equal(r.pose.action,at===1?'hang':'rope')
    assert.equal(r.falls,0)
  }
})

test('retry mid-rung or mid-rope resumes hanging, charging one penalty on the correct split',()=>{
  for(const at of [1,2]){
    const r=new Run(3)
    advanceTo(r,at)
    const splits=r.splits.slice()
    for(let i=0;i<210;i++)r.step(pace(r))
    assert(r.altitude>r.e.y)
    r.retry();r.retry()
    let wait=0
    while(r.fallState&&wait<60){wait++;r.step(neutral())}
    assert(wait*STEP<.25)
    assert.equal(r.falls,1)
    assert.equal(r.at,at)
    assert.equal(r.bonus,1.75)
    assert.equal(r.status,'hold')
    assert.equal(r.altitude,r.e.y)
    assert.equal(r.rung,0)
    assert.equal(r.raised,0)
    assert.equal(r.pose.grounded,false)
    assert.deepEqual(r.splits,splits)
    while(!r.hasEnded&&r.frame<6300)r.step(pace(r))
    assert.equal(r.status,'done')
    assert.equal(r.splits[at].falls,1)
    assert.equal(r.falls,1)
  }
})

test('readable from just the cues at 30, 60 and 120 Hz with varied reaction and jitter',()=>{
  for(const hz of [30,60,120])for(const delay of [.12,.22,.29,.34,.4])for(let seed=0;seed<6;seed++){
    const r=new Run(TOWER.id,'elimination')
    const thumb=player({delay,jitter:.052,hz,seed})
    while(!r.hasEnded&&r.frame<6200){r.step(thumb(r));r.queue.length=0}
    assert.equal(r.status,'done',JSON.stringify({hz,delay,seed,event:r.eventName,reason:r.reason}))
    assert.equal(r.falls,0)
    assert(r.resultTime<TOWER.limit)
  }
})

test('belay tension is continuous at the changeover, with one damped recovery',()=>{
  for(const speed of [-6.25,-2.14,-.27,0,.62,1.52]) {
    const b=slip({x:0,y:9,s:20},speed,true)
    const a=catchPath(b,b.engage-1e-6),c=catchPath(b,b.engage),d=catchPath(b,b.engage+1e-6)
    assert(Math.abs(d.vy-a.vy)<.00025)
    assert(Math.abs((d.y-a.y)/2e-6-c.vy)<.0002)
    assert(Math.abs(c.y-(9-b.slack))<1e-8)
    assert.equal(c.contact,0)
    let quicker=false,slower=false
    for(let i=1;i<=88;i++){
      const state=catchPath(b,i*STEP)
      assert(state.y>8.34)
      if(state.contact>0&&state.vy<-.34)quicker=true
      if(state.contact>0&&state.vy>.112)slower=true
    }
    assert(quicker&&slower)
    assert(Math.abs(catchPath(b,1).vy)<.004)
  }
})

test('an actual grip loss uses the overhead line, never water, and rolls back only this hold',()=>{
  for(const at of [0,1,2])for(const mode of ['practice','elimination'] as const){
    const r=new Run(3,mode,mode==='practice'?at:0)
    advanceTo(r,at)
    while(r.holdTime<2.74)r.step(pace(r))
    const height=r.y
    const cleared=r.splits.slice()
    r.queue.length=0
    let latches=0,bailout=-1,reset=-1
    for(let i=0;i<2400&&!r.hasEnded;i++){
      r.step(neutral())
      for(const {type} of r.queue){
        assert.notEqual(type,'splash')
        if(type==='belay'){latches++;assert((r.pose.belay??-1)>=0)}
        if(type==='respawn')reset=i
      }
      if(r.status==='splash'&&bailout<0)bailout=i
      if(r.belay)assert(r.y>height-.65)
      r.queue.length=0
      if(reset>=0)break
    }
    assert.equal(latches,1)
    assert.equal(r.falls,1)
    assert.equal(r.reason,'Grip lost')
    assert.equal(r.at,at)
    assert.deepEqual(r.splits,cleared)
    if(mode==='practice'){
      assert(reset>bailout&&bailout>0)
      assert((reset-bailout)*STEP<.25)
      assert(!r.belay&&r.pose.belay===undefined)
      assert.equal(r.status,at===0?'ground':'hold')
      assert.equal(r.altitude,r.e.y)
      assert.equal(r.bonus,0)
    }else{
      assert.equal(r.status,'out')
      assert.equal(reset,-1)
    }
  }
})
