import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CIRCUITS,COURSES,EXPRESS,TOWER,padAt } from '../src/run/courses'
import { Run,STEP,neutral,type Control } from '../src/run/Run'
import { trainAt,finishLine,HEAD_START,serviceTime } from '../src/run/express'
import { GATE,Shutter,turnPlane } from '../src/run/station'
import { TANK,STAIR_SEGMENTS,BOARD_SEGMENTS,tankTravel } from '../src/run/rail'
import { Recorder,readTape,Playback } from '../src/run/records'
import { pace } from './pacer'
import { drill } from './player'

const id=EXPRESS.id
function verifyClock(r:Run,prior:number){
  const delta=serviceTime(r)-prior
  // The final sample is clamped to the end of the victory clip, even
  // when floating-point summation crosses it on the next judge tick.
  if(r.status==='done')assert(delta>=-1e-8&&delta<=STEP+1e-8)
  else assert(Math.abs(delta-STEP)<1e-7)
}
const advance=(r:Run,whileTrue:(r:Run)=>boolean,input:(r:Run)=>Control=pace)=>{
  const limit=r.frame+15000
  while(!r.hasEnded&&whileTrue(r)){
    assert(r.frame<limit,'Timed out on '+r.eventName)
    r.step(input(r))
    r.queue.length=0
  }
}
function attempt(at:number,edit:(r:Run,c:Control)=>void){
  const r=new Run(id,'practice',at)
  advance(r,v=>!v.falls&&v.at===at&&!v.reached,v=>{
    const c=pace(v);edit(v,c);return c
  })
  return r
}

test('the invitational is distinct from the cup and the continuous tower',()=>{
  assert.equal(CIRCUITS[id],EXPRESS)
  assert.equal(CIRCUITS[TOWER.id],TOWER)
  assert(!COURSES.includes(EXPRESS))
  assert.equal(COURSES.length,3)
  assert.deepEqual(EXPRESS.events.map(e=>e.kind),['fans','tank','stairs','turnstiles','boards','pipe','shutters'])
})

test('the train starts ahead, crosses the buzzer plane on schedule and brakes continuously',()=>{
  const line=finishLine(EXPRESS)
  assert.equal(trainAt(EXPRESS,0).head,HEAD_START)
  let prior=trainAt(EXPRESS,0)
  for(let i=1;i<=6100;i++){
    const current=trainAt(EXPRESS,i*STEP)
    assert(current.head>=prior.head-1e-8)
    assert(Math.abs((current.head-prior.head)/STEP-.5*(current.speed+prior.speed))<.003)
    prior=current
  }
  assert(Math.abs(trainAt(EXPRESS,EXPRESS.par).head-line)<1e-7)
  assert.equal(prior.speed,0)
})

test('practice starts the train at the chosen deck and never resets it across splits',()=>{
  const r=new Run(id,'practice',2)
  const start=serviceTime(r)
  assert(start>0)
  for(let i=0;i<60;i++)r.step(neutral())
  assert.equal(serviceTime(r),start)
  while(!r.hasEnded&&r.clock<57){
    const t=serviceTime(r)
    r.step(pace(r))
    verifyClock(r,t)
  }
  assert.equal(r.status,'done')
  assert.equal(r.falls,0)
})

test('fanned landings are independent, and a late departure drops the runner',()=>{
  const r=attempt(0,(v,c)=>{if(v.onPad){c.run=0;c.jump=false}})
  const fans=r.e.targets
  assert.equal(r.falls,1)
  assert.equal(r.fanLandings.size,1)
  assert(r.fanLandings.has(fans[0]))
  assert(padAt(fans[0],r.clock,.78).y<fans[0].y-1)
  assert.equal(padAt(fans[1],r.clock,0).y,fans[1].y)
})

test('the tank rolls without slipping and punishes feet that stop moving',()=>{
  const m=EXPRESS.events[1].targets[0]
  for(let i=0;i<258;i++){
    const a=tankTravel(m,i*STEP,.82)
    assert(Math.abs(a.turn*TANK.radius+Math.hypot(a.y-m.y,a.s-m.s))<1e-6)
  }
  const r=attempt(1,(v,c)=>{if(v.ride)c.run=0})
  assert.match(r.reason,/match the barrel/)
  assert.match(attempt(1,(v,c)=>{if(v.ride)c.steer=1}).reason,/white band/)
})

test('power pulls shorten the climb, both hands settle before each transfer',()=>{
  const climb=(pump:boolean)=>{
    const r=new Run(id,'practice',2)
    const launches:number[]=[]
    advance(r,v=>v.at===2&&!v.fallState,v=>{
      const c=pace(v,0,false,pump)
      if(v.status==='hold'&&v.timing.label!=='Power pull'&&c.jump){
        const {left,right}=v.pose.grips!
        assert(left&&right)
        assert(Math.abs(left.z-right.z)<.00001)
        launches.push(v.ride!.stroke)
      }
      return c
    })
    assert.deepEqual(launches,[STAIR_SEGMENTS+1,STAIR_SEGMENTS+1])
    assert.equal(r.at,3)
    return r.total
  }
  assert(climb(false)-climb(true)>.54)
})

test('a roll needs active counterweight on the two-chain board',()=>{
  const off=attempt(4,(_,c)=>{c.steer=0})
  assert.match(off.reason,/Counter the roll/)
  assert.equal(off.target,1)
  const controlled=attempt(4,(v,c)=>{
    if(v.status==='hold'&&c.jump)assert(v.ride!.stroke>=BOARD_SEGMENTS+.98)
  })
  assert.equal(controlled.at,5)
  assert.equal(controlled.falls,0)
})

test('the sweeping bars require both a hurdle and a slide',()=>{
  assert.notEqual(turnPlane(0,-1,.1),turnPlane(0,1,.1))
  assert.match(attempt(3,(_,c)=>{c.jump=false}).reason,/Jump over/)
  assert.match(attempt(3,(_,c)=>{c.slide=false}).reason,/Slide under/)
  assert.equal(attempt(3,()=>{}).at,4)
})

test('the pipe accepts a buffered forward swing, waiting on the bar drains grip',()=>{
  let press=false
  const clear=attempt(5,(r,c)=>{
    if(!r.ride)return
    c.jump=!press&&r.timing.key==='jump'&&r.timing.progress>.209
    if(c.jump)press=true
  })
  assert(press)
  assert.equal(clear.at,6)
  assert.match(attempt(5,(r,c)=>{if(r.ride)c.jump=false}).reason,/forward swing/)
})

test('each shutter waits for the grip, finishes the lift and releases before sliding',()=>{
  const durations:number[]=[]
  for(const mark of EXPRESS.events[6].targets.slice(0,3)){
    const gate=new Shutter(mark,0)
    assert(!gate.advance(GATE.seat-.01,STEP,true,true).start)
    assert(gate.advance(.275,STEP,true,true).start)
    let t=.275
    while(!gate.clear&&t<2){
      t+=STEP
      const result=gate.advance(t,STEP,false,true)
      if(result.done)assert.equal(gate.position(t).peel,1)
    }
    assert(gate.clear)
    assert.equal(gate.phase(t),1)
    assert(gate.height(t)>1.11)
    assert(gate.height(t+1.4)<.001)
    durations.push(t)
  }
  assert(durations[0]<durations[1]&&durations[1]<durations[2])
})

test('the train race can be read from HUD cues at 30, 60 and 120 Hz',()=>{
  for(const hz of [30,60,120])for(const e of EXPRESS.events){
    const attempt=drill(id,e.index,{delay:.225,balance:'alert',jitter:.031,seed:455,hz})
    assert(attempt.cleared,e.name+' '+hz+' '+attempt.label)
  }
})

test('every obstacle saves a split and the train result survives a replay',()=>{
  const race=new Run(id),rec=new Recorder(race)
  let passed=0
  while(!race.hasEnded&&race.clock<60){
    const t=serviceTime(race)
    rec.tick(pace(race,0,false,true))
    if(race.reached&&!passed)passed=race.resultTime
    verifyClock(race,t)
  }
  assert.equal(race.status,'done')
  assert(passed>0&&passed<EXPRESS.par)
  const tape=rec.finish()
  assert.equal(tape.falls,0)
  assert.equal(tape.splits.length,7)
  assert(readTape(JSON.stringify(tape),id,'standard'))
  assert(!readTape(JSON.stringify(tape),TOWER.id,'standard'))
  const replay=new Playback(tape)
  replay.seek(tape.frames*STEP)
  assert.equal(serviceTime(replay.race),serviceTime(race))
  assert.equal(replay.race.resultTime,passed)
})
