import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  actionList,allowed,assign,freshBindings,mappings,readBindings,standard,stick,padFamily,prompt,learnKey,
} from '../src/input/Bindings'

test('every racing action has a reachable and unique key and pad binding',()=>{
  const keys=mappings(standard)
  for(const a of actionList){
    assert.equal(keys.keys.get(standard.keys[a]),a)
    assert.equal(keys.pad.get(standard.pad[a]),a)
    assert(allowed('keys',standard.keys[a]))
    assert(allowed('pad',standard.pad[a]))
  }
  assert(!allowed('keys','Escape'));assert(!allowed('pad',9))
  assert.equal(keys.keys.get('ArrowUp'),'run')
  assert.equal(keys.keys.get('KeyZ'),'run')
  assert.equal(keys.keys.get('KeyQ'),'left')
})

test('remapping swaps a conflict, overrides aliases, and is reversible',()=>{
  const m=freshBindings()
  assert.deepEqual(assign(m,{device:'keys',action:'jump'},'KeyS'),{ok:true,swap:'slide'})
  assert.equal(m.keys.slide,'Space')
  assert.equal(mappings(m).keys.get('Space'),'slide')
  assert(!assign(m,{device:'keys',action:'boost'},'Escape').ok)
  assert(!assign(m,{device:'pad',action:'boost'},8.5).ok)
  assert.equal(assign(m,{device:'pad',action:'boost'},3).swap,'camera')
  assert.equal(mappings(m).pad.get(3),'boost')
  assert(assign(m,{device:'keys',action:'run'},'KeyQ').ok)
  assert.equal(mappings(m).keys.get('KeyQ'),'run')
  assert.equal(mappings(m).keys.get('KeyA'),'left')
  assert.deepEqual(readBindings(JSON.parse(JSON.stringify(m))),m)
  const corrupt={...m,keys:{...m.keys,jump:'KeyQ'}}
  assert.deepEqual(readBindings(corrupt).keys,standard.keys)
  assert.deepEqual(readBindings({pad:{...m.pad,jump:42}}).pad,standard.pad)
  assert.deepEqual(freshBindings(),standard)
})

test('radial filtering is continuous at the dead zone and symmetric across diagonals',()=>{
  assert.deepEqual(stick(0,0),{x:0,y:0})
  assert.deepEqual(stick(.15,.03),{x:0,y:0})
  assert.deepEqual(stick(.16,0),{x:0,y:0})
  const d=stick(.8,-.8)
  assert(Math.abs(Math.hypot(d.x,d.y)-1)<1e-8)
  assert.equal(d.x,-d.y)
  assert(stick(.8,0).x>stick(.38,0).x)
  assert.equal(stick(1,0).x,1)
  assert.equal(stick(-1,0).x,-1)
  assert.equal(stick(1,0,.2,0).x,0)
  assert.equal(stick(NaN,0).x,0)
})

test('device hints use the active layout without altering physical bindings',()=>{
  assert.equal(prompt(standard,'pad','jump',padFamily('Wireless DualSense Controller')),'×')
  assert.equal(prompt(standard,'pad','jump',padFamily('Nintendo Switch Pro Controller')),'B')
  assert.equal(prompt(standard,'pad','jump'),'A')
  learnKey('KeyW','z')
  assert.equal(prompt(standard,'keys','run'),'Z')
  assert.equal(mappings(standard).keys.get('KeyW'),'run')
})
