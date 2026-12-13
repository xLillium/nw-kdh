import assert from 'node:assert/strict'
import { test } from 'node:test'
import { readFileSync } from 'node:fs'
import { Run, STEP, neutral, type RunMode } from '../src/run/Run'
import { Playback, Recorder, Records, readTape, recordKey } from '../src/run/records'
import { COURSES } from '../src/run/courses'
import { pace } from './pacer'

function record(id=0,mode:RunMode='standard',retry=false){
  const r=new Run(id,mode),rec=new Recorder(r)
  for(let i=0;i<37;i++)rec.tick(neutral())
  while(!r.hasEnded&&r.frame<18000){
    rec.tick(pace(r),retry&&r.frame===150)
    r.queue.length=0
  }
  assert.equal(r.status,'done')
  return rec.finish()
}
function memory(){
  const data=new Map<string,string>()
  const access={getItem:(k:string)=>data.get(k)??null,setItem:(k:string,v:string)=>{data.set(k,v)}}
  const reload=()=>new Records(()=>access)
  return {data,reload,access}
}

test('relaunch verifies a complete input tape including the last split, retries and different modes',()=>{
  const {reload}=memory()
  for(const c of COURSES){
    for(const mode of ['standard','elimination'] as const){
      const tape=record(c.id,mode,mode==='standard')
      const library=reload()
      assert.equal(tape.falls,mode==='standard'?1:0)
      assert.equal(library.keep(tape),true)
      const best=reload().best(c.id,mode)
      assert.deepEqual(best,tape)
      assert.equal(reload().keep(tape),false)
      const p=new Playback(best!)
      p.seek(Infinity)
      assert.equal(p.frame,tape.frames)
      assert.equal(p.race.status,'done')
      assert.equal(p.tick(),false)
      assert.equal(p.race.resultTime,tape.time)
    }
    assert.equal(reload().best(c.id,'practice'),undefined)
  }
})
test('unlimited practice does not accumulate a hidden input recording',()=>{
  const r=new Run(0,'practice',COURSES[0].events.findIndex(e=>e.kind==='jumpHang')),rec=new Recorder(r)
  for(let i=0;i<7000;i++)rec.tick({...neutral(),run:1,jump:i%20===1})
  assert.equal(rec.controls.length,0)
  assert.equal(memory().reload().keep(rec.finish()),false)
})
test('the first recorded analogue sample always matches the first simulated step',()=>{
  for(const [run,steer] of [[.00001,0],[0,.09994],[0,-.09987],[0,.101],[.008,0]]){
    const r=new Run(0),rec=new Recorder(r)
    for(let i=0;i<17;i++)rec.tick({...neutral(),steer,run})
    const frames=Math.round(r.elapsed/STEP)
    while(!r.hasEnded&&r.frame<18000){rec.tick(pace(r));r.queue.length=0}
    const t=rec.finish()
    assert.equal(t.origin,17-frames)
    assert.equal(t.origin+t.frames,r.frame)
    assert.deepEqual(readTape(JSON.stringify(t),0,'standard'),t)
  }
})
test('a compatible v1 run migrates without modifying the original',()=>{
  const {reload,data}=memory(),t=record(1)
  const old=JSON.stringify({...t,v:1,route:undefined})
  const k='ninja-rush/v1/standard/1'
  data.set(k,old)
  assert.deepEqual(reload().best(1),t)
  assert.equal(data.get(k),old)
})
test('a qualifier from before the log changed stays on disk but cannot race a mismatched ghost',()=>{
  const {reload,data}=memory()
  const raw=readFileSync(new URL('./fixtures/qualifier-v1.json',import.meta.url),'utf8')
  const k='ninja-rush/v1/standard/0'
  data.set(k,raw)
  const lib=reload()
  assert.equal(lib.best(0),undefined)
  assert.match(lib.note(0,'standard')!,/different rules/)
  assert(lib.keep(record()))
  assert(reload().best(0))
  assert.equal(data.get(k),raw)
})
test('malformed, incomplete and mismatched replays never run as ghosts',()=>{
  const t=record()
  for(const bad of [
    null,{},[],{...t,v:300},{...t,id:3},{...t,route:'older'},
    {...t,controls:t.controls.slice(2)},{...t,controls:[0,0x7ffff]}, {...t,controls:[0,126,-1,125]},
    {...t,controls:[0,126,0,124]}, {...t,controls:[0,126,t.frames,1024]},
    {...t,controls:[0,126]}, {...t,controls:t.controls.slice(0,4)}, {...t,controls:t.controls.slice(0,3)},
    {...t,origin:Number.MAX_SAFE_INTEGER}, {...t,frames:1e11}, {...t,frames:t.frames-1},
    {...t,frames:t.frames+1}, {...t,flow:1.04}, {...t,combo:t.combo+1},
    {...t,perfects:0}, {...t,splits:t.splits.map((v,i)=>i===1?{...v,time:v.time+.3}:v)},
    {...t,falls:4},{...t,mode:'practice'},{...t,splits:[null]},
  ])assert.equal(readTape(JSON.stringify(bad),0,'standard'),undefined)
  assert.equal(readTape('{',0,'standard'),undefined)
  assert.equal(readTape(' '.repeat(911111),0,'standard'),undefined)
})
test('a damaged primary restores its verified backup and the next PB keeps that backup intact',()=>{
  const {data,reload}=memory(),first=record(0,'standard',true),better=record()
  const k=recordKey(0,'standard')
  assert(reload().keep(first));assert(reload().keep(better))
  assert.equal(data.get(k+'.bak'),JSON.stringify(first))
  data.set(k,'{"v":2,"controls":[')
  const recovered=reload()
  assert.deepEqual(recovered.best(0),first)
  assert.match(recovered.note(0,'standard')!,/backup/)
  assert(recovered.keep(better))
  assert.equal(data.get(k+'.bak'),JSON.stringify(first))
  assert.deepEqual(reload().best(0),better)
  assert.equal(reload().note(0,'standard'),undefined)
})
test('newer versions, quota failures and restricted storage preserve the old record and allow session bests',()=>{
  const {data,reload,access}=memory(),t=record(),k=recordKey(0,'standard')
  const future=JSON.stringify({...t,v:42})
  data.set(k,future)
  const older=reload()
  assert.equal(older.best(0),undefined)
  assert.match(older.note(0,'standard')!,/newer/)
  assert(older.keep(t))
  assert.equal(data.get(k),future)
  const first=record(0,'standard',true)
  data.set(k,JSON.stringify(first))
  const limited=new Records(()=>({...access,setItem:(key,v)=>{
    if(key===k)throw new Error('Quota')
    access.setItem(key,v)
  }}))
  const disabled=new Records(()=>{throw new Error('Forbidden')})
  for(const lib of [limited,disabled]){
    assert.equal(lib.keep(t),true)
    assert.deepEqual(lib.best(0),t)
    assert.match(lib.note(0,'standard')!,/visit/)
  }
  assert.deepEqual(reload().best(0),first)
})
