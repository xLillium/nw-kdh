/** Exercise the production audio graph in an isolated Chromium page. No
 * project server required. Saves rendered evidence to artifacts/audio/. */
import { mkdirSync, writeFileSync } from 'node:fs'
import { spawnSync } from 'node:child_process'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import assert from 'node:assert/strict'
import { openAudioLab } from './render.mjs'

const qa = fileURLToPath(new URL('../../artifacts/audio', import.meta.url))
mkdirSync(qa, { recursive: true })
const { browser, page, errors, requests, bytes, render } = await openAudioLab()
const summary = { browser: browser.version(), requests, bytes }
const report = (name, data) => {
  console.log(name, JSON.stringify(data))
  summary[name] = data
}
const ff = args => {
  const r = spawnSync('ffmpeg', ['-nostdin', '-y', '-hide_banner', ...args])
  if (r.status !== 0) throw new Error(r.stderr.toString())
  return r.stderr.toString()
}
const meter = file => {
  const log = ff(['-nostats', '-i', file, '-af', 'ebur128=peak=true:framelog=verbose', '-f', 'null', '-'])
  const tail = log.split('Summary:').at(-1)
  return { LUFS: Number(/I:\s+([-\d.]+)/.exec(tail)[1]), peakDbTP: Number(/Peak:\s+([-\d.]+)/.exec(tail)[1]) }
}

async function session() {
  const { tsImport } = await import('tsx/esm/api')
  const { Run } = await tsImport('../../src/run/Run.ts', import.meta.url)
  const { pace } = await tsImport('../../tests/pacer.ts', import.meta.url)
  const log = [[0, 'scene', 'menu', 0]]
  const sound = (t, name, pan = 0, level = 1) => log.push([t, 'play', name, pan, level])
  sound(1.3, 'hover')
  sound(2.4, 'select')
  sound(3.1, 'back')
  sound(4.0, 'start')
  let time = 6.4
  const races = []
  const { CIRCUITS } = await tsImport('../../src/run/courses.ts', import.meta.url)
  for (const { id:stage } of CIRCUITS) {
    for (let i = 3; i > 0; i--) sound(time - .6*i, 'countdown')
    log.push([time, 'scene', 'run', stage])
    sound(time, 'go')
    const run = new Run(stage, 'standard')
    const race = { stage, start: time, cues: 0, marks: {} }
    let paused = false
    while (!run.hasEnded && run.frame < 20000) {
      const input = pace(run)
      if (stage === 0 && !run.falls) input.jump = false
      if (stage === 1 && run.clock > 9.5 && !paused) {
        log.push([time+run.clock, 'scene', 'pause', stage])
        time += 1.48
        log.push([time+run.clock, 'scene', 'run', stage])
        paused = true
      }
      run.step(input)
      for (const { type, amount, at } of run.queue) {
        const t = time+run.clock
        if (['buzzer', 'golden', 'splash'].includes(type)) race.marks[type] = t
        sound(t, type, Math.max(-.51, Math.min(.51, at.x*.21)), amount)
        race.cues++
      }
      run.queue.length = 0
      if (run.frame % 2 === 0) log.push([time+run.clock, 'update', run.flow, run.speed])
    }
    assert.equal(run.status, 'done')
    assert.ok(race.marks.buzzer)
    race.falls = run.falls
    time += run.clock
    race.end = time
    races.push(race)
    log.push([time, 'scene', 'finish', stage])
    sound(time, 'clear')
    time += 6.18
  }
  report('races', races)
  return [time-.48, log.sort((a, b) => a[0]-b[0])]
}

try {
  await page.evaluate(() => {
    window.score = new window.rig.Score()
    document.querySelector('button').onclick = () => {
      const begin = performance.now()
      const unlock = window.score.unlock()
      window.score.play('select')
      window.ready = Promise.all([unlock, window.score.prepare(0)]).then(() => performance.now() - begin)
    }
  })
  assert.equal(Object.keys(summary.requests).length, 0)
  await page.getByRole('button').click()
  const live = await page.evaluate(async () => {
    const { score } = window
    const loadMs = await window.ready
    const stream = score.capture
    if (!stream?.active) throw new Error('No capture track')
    const ctx = new AudioContext()
    const source = ctx.createMediaStreamSource(stream)
    const meter = ctx.createAnalyser()
    source.connect(meter)
    const block = async ms => {
      const data = new Float32Array(meter.fftSize)
      const start = performance.now()
      let peak = 0
      do {
        await new Promise(resolve => setTimeout(resolve, 16))
        meter.getFloatTimeDomainData(data)
        for (const v of data) peak = Math.max(peak, Math.abs(v))
      } while (performance.now() - start < ms)
      return peak
    }
    score.setScene('run', 0)
    score.play('go')
    score.update(1/60, .01, 4)
    const launch = await block(530)
    score.setScene('pause', 0)
    score.play('back')
    await block(350)
    const paused = await block(330)
    score.setScene('run', 0)
    score.play('rung', -.28)
    score.update(1/60, 1, 21)
    await score.unlock()
    const resumed = await block(450)
    score.setVolume(0, 1, 1)
    await block(300)
    const mute = await block(230)
    score.setVolume(1, 1, 1)
    score.play('buzzer')
    const unmute = await block(370)
    score.dispose()
    await ctx.close()
    return { loadMs, launch, paused, resumed, mute, unmute, released: !stream.active }
  })
  report('live', live)
  assert.ok(live.launch > .01 && live.paused < live.launch && live.resumed > .01)
  assert.ok(live.mute < 1e-5 && live.unmute > .05 && live.released)
  assert.equal(summary.requests['/audio/gangnam-pulse.mp3'], 1)
  assert.equal(summary.requests['/audio/contacts.mp3'], 1)

  const stress = await page.evaluate(async () => {
    const render = window.rig.renderScore
    const muted = await render(.53, [[0, 'volume', 0, 1, 1], [0, 'play', 'buzzer']])
    const log = [[0, 'scene', 'run', 0], [0, 'volume', 1, 1, 1]]
    for (let i = 0; i < 80; i++) {
      log.push([i/30, 'update', 1, 30])
      for (const name of Object.keys(window.CUES)) log.push([i/30, 'play', name, i % 2 ? .6 : -.6, 1.5])
    }
    const blast = await render(4, log)
    const peak = buffer => {
      let high = 0
      for (let c = 0; c < 2; c++) {
        for (const v of buffer.getChannelData(c)) high = Math.max(high, Math.abs(v))
      }
      return high
    }
    return { mutedPeak: peak(muted), stressPeak: peak(blast), calls: log.length-82 }
  })
  report('stress', stress)
  assert.ok(stress.mutedPeak < 1e-7 && stress.stressPeak > .25 && stress.stressPeak < .98)

  const cuts = await page.evaluate(async () => {
    const { CUES, rig } = window
    const log = []
    const marks = []
    let t = .25
    for (const [name, cue] of Object.entries(CUES)) {
      marks.push({ name, t })
      log.push([t, 'play', name])
      t += cue.length + .17 + (name === 'clear' ? .33 : 0)
    }
    const a = await rig.renderScore(t, log)
    const b = await rig.renderScore(t, [])
    const left = a.getChannelData(0), ref = b.getChannelData(0)
    const checks = {}
    for (const mark of marks) {
      const delay = mark.name === 'clear' ? .33 : mark.name === 'seal' ? .367 : 0
      const n = Math.round((mark.t+delay)*48000)
      let peak = 0, onset = -1
      for (let i = 0; i < 9600; i++) {
        const delta = Math.abs(left[n+i]-ref[n+i])
        peak = Math.max(delta, peak)
        if (onset < 0 && delta > .003) onset = i
      }
      checks[mark.name] = { onsetMs: +(onset / 48).toFixed(2), peak: +peak.toFixed(5) }
    }
    return checks
  })
  report('cues', cuts)
  for (const [name, cut] of Object.entries(cuts)) {
    assert.ok(cut.peak > .006 && cut.onsetMs >= 0 && cut.onsetMs < 120, name)
  }
  for (const [stage, bpm] of [128, 125, 144, 150, 120].entries()) {
    const check = await page.evaluate(async ({ stage, bpm }) => {
      if(window.rig.tempo(stage)!==bpm)throw new Error('Lighting is not on the stage tempo')
      const duration = 32*240/bpm
      const events = [[0, 'scene', 'run', stage], [0, 'volume', 1, 1, 0]]
      for (let i = 0; i <= 144; i++) events.push([i/30, 'update', 1, 16])
      const a = await window.rig.renderScore(duration+7, events)
      let peak = 0, err = 0, power = 0
      for (let channel = 0; channel < 2; channel++) {
        const x = a.getChannelData(channel)
        for (let i = 5*48000; i < 6.5*48000; i++) {
          const d = x[i]-x[i+Math.round(duration*48000)]
          peak = Math.max(peak, Math.abs(d))
          err += d*d
          power += x[i]*x[i]
        }
      }
      return { duration, relativeError: Math.sqrt(err/power), peakDelta: peak }
    }, { stage, bpm })
    report('stage' + (stage+1), check)
    assert.ok(check.relativeError < .001, 'loop mismatch')
  }
  const [duration, log] = await session()
  const file = join(qa, 'mix.wav')
  writeFileSync(join(qa, 'events.json'), JSON.stringify(log)+'\n')
  const run = await render(duration, log, file)
  for (const stage of ['gangnam','namsan','honmoon','moonrise','hangang']) {
    for (const layer of ['pulse','drive','gold']) {
      assert.ok(requests['/audio/'+stage+'-'+layer+'.mp3']>0,stage+' did not load '+layer)
    }
  }
  ff(['-i', file, '-b:a', '192k', join(qa, 'mix.mp3')])
  report('session', { ...run, ...meter(file) })
  report('encoded', meter(join(qa, 'mix.mp3')))
  assert.ok(summary.session.peakDbTP <= -1)
  assert.ok(summary.session.LUFS >= -27 && summary.session.LUFS < -16)
  assert.equal(errors.length, 0)
} finally {
  writeFileSync(join(qa, 'audit.json'), JSON.stringify({ ...summary, errors }, null, 2)+'\n')
  await browser.close()
}
