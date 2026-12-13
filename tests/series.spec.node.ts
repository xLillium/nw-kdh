import assert from 'node:assert/strict'
import { test } from 'node:test'
import { Run, neutral, type RunMode } from '../src/run/Run'
import { COURSES } from '../src/run/courses'
import { Recorder, readTape, type Tape } from '../src/run/records'
import { Series, seriesKey, combined, seriesGold } from '../src/run/series'
import { pace } from './pacer'

function testStore(){
  const data=new Map<string,string>()
  const port=()=>({getItem:(key:string)=>data.get(key)??null,
    setItem:(key:string,val:string)=>{data.set(key,val)},removeItem:(key:string)=>{data.delete(key)}})
  const open=(mode:'standard'|'elimination'='standard')=>new Series(mode,port)
  return {data,open}
}
function play(rec:Recorder,high=true,wait=0) {
  const r=rec.race
  while(!r.hasEnded&&r.frame<18000){
    const c=pace(r,.03,true,true,high)
    if(wait>0&&r.status==='ground'&&r.at===0&&r.timeInSection<wait)c.run=0
    rec.tick(c);r.queue.length=0
  }
  assert.equal(r.status,'done')
  return rec.finish()
}
function run(id:number,mode:RunMode='standard',delay=0){
  const rec=new Recorder(new Run(id,mode))
  if(delay>0)rec.tick({ ...neutral(),run:.04 })
  return play(rec,true,delay)
}

test('rebuilding an interrupted input stream preserves exact taps, moving apparatus and the final record',()=>{
  let snapshots=0
  for(const id of [0,1,2]){
    const entire=new Recorder(new Run(id)),original=entire.race
    const saved:ReturnType<Recorder['snapshot']>[]=[]
    let visited=''
    // The device sat on the start line before any input. Moving wheels use
    // this origin even though the official race timer has not started yet.
    for(let i=0;i<163;i++)entire.tick(neutral())
    while(!original.hasEnded&&original.frame<18000){
      const c=pace(original,.03,true,true,true)
      entire.tick(c)
      original.queue.length=0
      const tag=original.at+'-'+original.status
      if(tag!==visited&&!original.hasEnded&&original.status!=='ready'){
        saved.push(entire.snapshot());visited=tag
      }
    }
    const expected=entire.finish()
    assert.equal(expected.origin,163)
    assert.equal(original.falls,0)
    for(const step of saved){
      const resumed=Recorder.resume(step,id,'standard')
      assert(resumed)
      assert.deepEqual(resumed.snapshot(),step)
      assert.deepEqual(play(resumed),expected)
      snapshots++
    }
  }
  assert(snapshots>64)
})

test('the record belongs to the fastest complete series, including its slower individual rounds',()=>{
  const {open}=testStore()
  const fast=COURSES.map(c=>run(c.id))
  const series1=[run(0,'standard',2.03),fast[1],fast[2]]
  const series2=[fast[0],run(1,'standard',.42),fast[2]]
  assert(combined(series1)>combined(series2))
  for(const list of [series1,series2,series1]){
    for(const lap of list){
      const book=open()
      assert.equal(book.rounds.length,lap.id)
      assert.equal(book.pending,lap.id!==0)
      const result=book.finish(lap)
      assert.equal(result.lost,false)
      assert.equal(result.personal,lap.id===2&&(!result.best||combined(result.best)>combined(list)))
    }
  }
  assert.deepEqual(open().best,series2)
  assert.equal(open().active,false)
  assert.equal(open('elimination').best,undefined)
  assert(seriesGold(fast))
  assert(!seriesGold(fast.slice(0,2)))
  assert(!seriesGold([{...fast[0],falls:1},...fast.slice(1)]))
  assert(!seriesGold([...fast.slice(0,2),{...fast[2],time:COURSES[2].par+.01}]))
})

test('pause, reload and continue partway through a round, including penalties and a manual restart',()=>{
  const {open}=testStore()
  const qualifier=run(0)
  open().finish(qualifier)
  const rec=new Recorder(new Run(1)),r=rec.race
  while(r.frame<1200){rec.tick(pace(r,.03,true,true),r.frame===181);r.queue.length=0}
  assert(r.falls>0&&r.bonus>0)
  open().suspend(rec)
  const s=open()
  assert(s.pending)
  assert.equal(s.rounds.length,1)
  assert.equal(s.checkpoint?.time,r.total)
  assert.equal(s.checkpoint?.falls,r.falls)
  const next=s.start()
  assert(next)
  assert.equal(next.race.clock,r.clock)
  assert.equal(next.race.status,r.status)
  assert.equal(next.race.bonus,r.bonus)
  const complete=play(next)
  assert.deepEqual(complete,play(rec))
  assert.deepEqual(readTape(JSON.stringify(complete),1,'standard'),complete)
  s.finish(complete)
  assert.equal(open().checkpoint,undefined)
  assert.equal(open().rounds.length,2)
  assert.equal(open().start(),undefined)
  open().clear()
  assert(!open().pending)
})

test('a fall in One Life ends the entire series even if interrupted before the splash',()=>{
  const {open}=testStore()
  const s=open('elimination')
  s.finish(run(0,'elimination'))
  const rec=new Recorder(new Run(1,'elimination'))
  while(!rec.race.fallState&&rec.race.frame<1000)rec.tick({...neutral(),run:1})
  assert(rec.race.fallState)
  s.suspend(rec)
  const live=open('elimination')
  const rejoin=live.start()!
  assert(rejoin.race.fallState)
  while(!rejoin.race.hasEnded&&rejoin.race.frame<18000)rejoin.tick(pace(rejoin.race))
  assert.equal(rejoin.race.status,'out')
  const failed=live.finish()
  assert(failed.lost)
  assert.equal(failed.rounds.length,1)
  assert(!open('elimination').pending)
  assert(!open('elimination').best)
})

test('corrupt saves cannot masquerade as legal times, cross modes or poison the other slot',()=>{
  const {data,open}=testStore()
  const laps=COURSES.map(c=>run(c.id))
  laps.forEach(t=>open().finish(t))
  const slot=seriesKey('standard')+'/active'
  const rec=new Recorder(new Run(1))
  for(let i=0;i<9;i++)rec.tick(pace(rec.race))
  const draft=rec.snapshot()
  const normal={v:1,rounds:[laps[0]],live:draft}
  for(const invalid of [{...draft,origin:-1},{...draft,frames:5000000},{...draft,controls:[0,126]},
    {...draft,controls:[0,2**24]},{...draft,controls:[0,0,0,1]},{...draft,route:'older'},
    {...draft,mode:'elimination'},{...draft,id:2},{}]){
    data.set(slot,JSON.stringify({...normal,live:invalid}))
    assert.equal(open().active,false)
    assert.deepEqual(open().best,laps)
    assert.match(open().notice,/damaged/)
  }
  data.set(slot,JSON.stringify({...normal,v:5}))
  open().clear()
  assert.equal(JSON.parse(data.get(slot)!).v,5)
  assert.match(open().notice,/newer/)
  assert.throws(()=>open().finish(laps[1]),/Unexpected/)
  data.set(slot,JSON.stringify({v:1,rounds:[{...laps[0],perfects:0}]}))
  assert.equal(open().rounds.length,0)
  data.set(slot,JSON.stringify(normal))
  data.set(seriesKey('standard')+'/best','{"v":1')
  assert.equal(open().rounds.length,1)
  assert.equal(open().best,undefined)
  assert.equal(open().start()!.race.course.id,1)
})

test('a guest can finish, resume and improve a series within one visit without storage',()=>{
  const transient=new Series('standard',()=>{throw new Error('disabled')})
  const laps:Tape[]=COURSES.map(c=>run(c.id))
  transient.finish(laps[0])
  assert(transient.pending)
  const rec=new Recorder(new Run(1))
  rec.tick(pace(rec.race))
  transient.suspend(rec)
  assert(transient.start())
  transient.finish(laps[1]);transient.finish(laps[2])
  assert.deepEqual(transient.best,laps)
  assert.match(transient.notice,/visit/)
})
