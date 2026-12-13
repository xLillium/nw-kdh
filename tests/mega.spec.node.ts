import assert from 'node:assert/strict'
import { test } from 'node:test'
import { CLIMB, climbPath } from '../src/hero/climb'
import { Run, STEP, type RunMode } from '../src/run/Run'
import { Playback, Recorder, Records, readTape } from '../src/run/records'
import { COURSES } from '../src/run/courses'
import { MEGA, driveQuality, driveSweet, driveWindow, mergeLane, wallPath } from '../src/run/mega'
import { onTime } from '../src/run/technique'
import { pace } from './pacer'

const at=COURSES[0].events.findIndex(e=>e.kind==='wall')
const near=(x:number,y:number,tol=1e-8)=>assert(Math.abs(x-y)<tol,`${x} vs ${y}`)
const record=(mode:RunMode='standard',mega=true,drive=.46,delay=0)=>{
  const r=new Run(0,mode,at)
  const rec=new Recorder(r)
  let fired=false,peel=false,peak=0,passed=false
  while(!r.hasEnded&&r.frame<16000){
    const c=pace(r,0,false,false,mega&&r.timeInSection>=delay)
    if(r.wallPrompt){
      c.jump=!fired&&r.stageTime>=drive
      if(c.jump)fired=true
    }
    const last=r.x
    rec.tick(c)
    if(r.e.kind==='wall'){
      if(!r.fallState&&r.status!=='ground')near(r.x,r.lane)
      if(!r.fallState&&r.status==='ground'&&r.timeInSection>0&&r.falls===0)peak=Math.max(peak,Math.abs(last-r.x))
      if(r.pose.wallRebound!==undefined){
        peel=true
        assert(r.y>=r.e.y)
        if(r.pose.grounded){near(r.y,r.e.y);passed=true}
      }
    }
    r.queue.length=0
  }
  return {r,tape:rec.finish(),peak,peel,passed}
}

test('the 5.64 m run changes height only between toe-off and lip contact',()=>{
  let last=-1
  for(let i=0;i<900;i++){
    const t=i/240
    const base=wallPath(t,false),high=wallPath(t,true)
    assert(high.phase>=last);last=high.phase
    const original=climbPath(high.phase)
    near(high.s,original.s)
    if(t<MEGA.lift)assert.deepEqual(high,base)
    if(t>=MEGA.catch+MEGA.extraTime)near(high.y-original.y,MEGA.extra)
  }
  for(const join of [MEGA.lift,MEGA.catch+MEGA.extraTime]){
    const p=(t:number)=>wallPath(t,true)
    const h=1e-6
    for(const k of ['y','s','phase'] as const){
      const inV=(p(join)[k]-p(join-h)[k])/h,outV=(p(join+h)[k]-p(join)[k])/h
      near(inV,outV,.003)
    }
  }
  near(wallPath(CLIMB.duration+MEGA.extraTime,true).y,5.64)
})

test('lane change preserves lateral velocity, settles on the selected mat and keeps the original lane available',()=>{
  for(const distance of [6.9,8.52,12.432])for(const x of [-.853,-1.23]){
    const path={x,distance,slope:-.389}
    near(mergeLane(path,distance),x)
    near((mergeLane(path,distance-.0001)-x)/.0001,path.slope,1e-4)
    near(mergeLane(path,.4),MEGA.x)
    near(mergeLane(path,.4,0),0)
  }
  const quick=record('standard'),late=record('standard',true,.62,.443),plain=record('standard',false)
  for(const {r,peak,tape} of [quick,late,plain]){
    assert(peak<.085)
    assert.equal(r.falls,0)
    assert.equal(r.status,'done')
    const p=new Playback(tape)
    p.seek(150)
    assert.equal(p.race.clearMega,r.clearMega)
    assert.deepEqual(p.race.splits,r.splits)
  }
  assert(quick.r.clearMega&&late.r.clearMega&&!plain.r.clearMega)
  near(quick.r.total-plain.r.total,MEGA.extraTime,STEP)
})

test('extra kick uses the white window and accepts a 140 ms buffered tap',()=>{
  for(let t=0;t<MEGA.lift;t+=.0013){
    const p=t/MEGA.lift
    assert.equal(onTime(driveQuality(t)),p>driveSweet[0]&&p<driveSweet[1])
    assert.equal(t>MEGA.open&&t<MEGA.close,p>driveWindow[0]&&p<driveWindow[1])
  }
  for(const t of [.151,.263,.53,.711]){
    const {r}=record('elimination',true,t)
    assert.equal(r.clearMega,true)
    assert.equal(r.status,'done')
  }
})

test('missing the last push returns to the mat, closes the lane and applies the correct rule',()=>{
  for(const mode of ['standard','elimination'] as const){
    const {r,peel,passed}=record(mode,true,1)
    assert(peel&&passed)
    assert.equal(r.falls,1)
    assert(!r.clearMega&&!r.megaOpen)
    assert.equal(r.status,mode==='standard'?'done':'out')
    if(mode==='standard'){near(r.bonus,1.75);near(r.y,r.e.top)}
    else assert.match(r.reason,/Jump again/)
  }
  assert(record('practice',true).r.clearMega)
})

test('qualification uses actual checkpoint time and a clean run',()=>{
  for(const [clock,falls,eligible] of [[31.999,0,true],[32,0,true],[32.01,0,false],[25,1,false]] as const){
    const r=new Run(0)
    while(r.at<at&&!r.hasEnded)r.step(pace(r))
    const atWall=r.splits.at(-1)!
    atWall.time=clock;r.falls=falls
    assert.equal(r.megaOpen,eligible)
  }
})

test('a late qualifier steering into the locked gate gently merges onto the open approach',()=>{
  const r=new Run(0)
  let lowest=0
  while(r.at<at&&!r.hasEnded)r.step(pace(r))
  r.splits.at(-1)!.time=MEGA.cutoff+.01
  while(!r.hasEnded&&r.frame<16000){
    const c=pace(r)
    const last=r.x
    c.steer=-1
    r.step(c)
    assert(Math.abs(r.x-last)<.08)
    lowest=Math.min(lowest,r.x)
  }
  assert(lowest<MEGA.threshold&&lowest>-2.25)
  assert.equal(r.status,'done')
  assert(!r.clearMega&&!r.falls)
})

test('a faster regular run preserves the Mega Wall record and its verified input tape',()=>{
  const data=new Map<string,string>()
  const open=()=>new Records(()=>({getItem:k=>data.get(k)??null,setItem:(k,v)=>{data.set(k,v)}}))
  const high=record().tape,fast=record('standard',false).tape
  assert(open().keep(high))
  assert(open().keep(fast))
  assert.deepEqual(open().best(0),fast)
  assert.deepEqual(open().best(0,'standard',true),high)
  assert.equal(open().best(0,'practice',true),undefined)
  assert.equal(readTape(JSON.stringify({...fast,mega:true}),0,'standard'),undefined)
  assert.equal(readTape(JSON.stringify({...high,mega:false}),0,'standard'),undefined)
  data.set([...data.keys()].find(k=>k.endsWith('/mega'))!,JSON.stringify(fast))
  assert.equal(open().best(0,'standard',true),undefined)
})
