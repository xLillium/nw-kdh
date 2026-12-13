/** Touch gesture, slow first load, cancelled preload, replay and sample
 * rate regression checks. Chromium emulation, not a physical phone test. */
import assert from 'node:assert/strict'
import { writeFileSync, mkdirSync } from 'node:fs'
import { setTimeout as delay } from 'node:timers/promises'
import { openAudioLab } from './render.mjs'

const qa = new URL('../../artifacts/audio/', import.meta.url)
mkdirSync(qa, { recursive: true })
const report = []
for (const rate of [44100, 48000]) {
  const { browser, page, errors } = await openAudioLab({
    isMobile: true, hasTouch: true, viewport: { width: 390, height: 844 }, deviceScaleFactor: 3,
  })
  try {
    const cdp = await page.context().newCDPSession(page)
    await cdp.send('Emulation.setCPUThrottlingRate', { rate: 3 })
    let cold = true
    await page.route('**/audio/*.mp3', async route => {
      if (cold) await delay(740)
      await route.fallback()
    })
    await page.evaluate(rate => {
      const Context = AudioContext
      window.AudioContext = class extends Context {
        constructor(options) { super({ ...options, sampleRate: rate }) }
      }
      const score = window.gameScore = new window.rig.Score()
      score.setVolume(.9, 0, .9)
      document.querySelector('button').addEventListener('pointerdown', () => {
        window.load = score.unlock()
        const ac = window.analysis = new Context()
        const meter = ac.createAnalyser()
        ac.createMediaStreamSource(score.capture).connect(meter)
        const block = window.block = async milliseconds => {
          const samples = new Float32Array(meter.fftSize)
          const start = performance.now()
          let peak = 0, first = -1
          while (performance.now()-start < milliseconds) {
            await new Promise(resolve => setTimeout(resolve, 9))
            meter.getFloatTimeDomainData(samples)
            for (const x of samples) peak = Math.max(peak, Math.abs(x))
            if (peak > .004 && first < 0) first = performance.now()-start
          }
          return { peak, first }
        }
        score.play('countdown')
        window.early = block(490)
      }, { once: true })
    }, rate)
    await page.getByRole('button').tap()
    const early = await page.evaluate(() => window.early)
    assert.ok(early.peak > .015 && early.first < 430, 'Silent cold start')
    cold = false
    const timings = await page.evaluate(async () => {
      const { gameScore: score, block } = window
      await window.load
      score.setVolume(1, 1, 1)
      // Rapid change of selection while a previous stage is in flight.
      await Promise.all([score.prepare(1), score.prepare(0), score.prepare(2)])
      score.setScene('run', 2)
      score.play('go')
      await block(165) // allow the first samples to reach the output
      const start = performance.now()
      const a = score.beats
      const run = await block(930)
      const elapsed = (performance.now()-start)/1000
      const observed = (score.beats-a)*60 / elapsed
      score.setScene('finish', 2)
      score.play('clear')
      await block(161)
      score.play('countdown')
      score.setScene('run', 2)
      const replay = score.beats
      const restart = await block(270)
      score.setScene('menu', 0)
      await score.prepare(0)
      score.setScene('run', 0)
      const stage = await block(430)
      const bonus = []
      for (const id of [3, 4]) {
        await score.prepare(id)
        score.setScene('run', id)
        await block(250)
        const beat = score.beats, now = performance.now()
        const excerpt = await block(850)
        const bpm = 60000 * (score.beats-beat)/(performance.now()-now)
        bonus.push({ id, bpm, ...excerpt })
      }
      score.dispose()
      await window.analysis.close()
      return { run, observed, replay, restart, stage, bonus }
    })
    assert.ok(Math.abs(timings.observed-144) < 7, 'Wrong stage beat')
    assert.ok(timings.run.peak > .015 && timings.restart.peak > .015 && timings.stage.peak > .015)
    assert.ok(timings.replay < .08, 'Restart kept its old beat')
    for (const item of timings.bonus) {
      assert.ok(Math.abs(item.bpm-(item.id===3?150:120)) < 7, 'Wrong bonus stage tempo')
      assert.ok(item.peak > .015, 'Silent bonus stage')
    }
    assert.equal(errors.length, 0)
    report.push({ rate, early, ...timings })
    console.log(report.at(-1))
  } finally {
    await browser.close()
  }
}
writeFileSync(new URL('devices.json', qa), JSON.stringify(report, null, 2)+'\n')
