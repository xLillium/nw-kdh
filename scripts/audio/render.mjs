/** Offline Web Audio bounce for a recorded game timeline.
 * node scripts/audio/render.mjs events.json durationSeconds output.wav */
import { chromium } from 'playwright'
import { existsSync, mkdirSync, readFileSync, readdirSync, writeFileSync } from 'node:fs'
import { dirname, join, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { performance } from 'node:perf_hooks'
import assert from 'node:assert/strict'
import ts from 'typescript'

const root = fileURLToPath(new URL('../..', import.meta.url))
const library = join(root, 'public/audio')
const all = readdirSync(library).filter(n => n.endsWith('.mp3'))
const modules = new Set(['/src/audio/Score', '/src/audio/cues', '/src/utils/random', '/src/utils/resources'])
const browserPath = process.env.CHROME_PATH || 'C:/Program Files/Google/Chrome/Application/chrome.exe'
const chromiumOptions = existsSync(browserPath) ? { executablePath: browserPath } : {}

function wave(file, raw, frames) {
  assert.equal(raw.length, frames*4)
  const header = Buffer.alloc(44)
  header.write('RIFF', 0)
  header.writeUInt32LE(36+raw.length, 4)
  header.write('WAVEfmt ', 8)
  header.writeUInt32LE(16, 16)
  header.writeUInt16LE(1, 20)
  header.writeUInt16LE(2, 22)
  header.writeUInt32LE(48000, 24)
  header.writeUInt32LE(192000, 28)
  header.writeUInt16LE(4, 32)
  header.writeUInt16LE(16, 34)
  header.write('data', 36)
  header.writeUInt32LE(raw.length, 40)
  mkdirSync(dirname(resolve(file)), { recursive: true })
  writeFileSync(file, Buffer.concat([header, raw]))
}

export async function openAudioLab(options = {}) {
  const browser = await chromium.launch({ ...chromiumOptions, headless: true })
  try {
    const page = await browser.newPage(options)
    const errors = []
    const requests = {}
    const bytes = all.reduce((n, file) => n + readFileSync(join(library, file)).length, 0)
    const chunks = []
    page.on('pageerror', value => { console.error(value); errors.push(String(value)) })
    page.on('console', message => {
      if (['error', 'warning'].includes(message.type())) {
        console.error(message.text())
        errors.push(message.text())
      }
    })
    await page.route('**/*', async route => {
      const request = route.request()
      const url = new URL(request.url())
      if (url.host !== 'mix.test') return route.abort()
      const path = url.pathname
      if (path === '/') {
        const body = '<button>Audio</button><script type=module>import * as rig from "/src/audio/Score"; import { CUES } from "/src/audio/cues"; window.rig = rig; window.CUES = CUES;</script>'
        return route.fulfill({ contentType: 'text/html', body })
      }
      if (path === '/capture' && request.method() === 'POST') {
        chunks.push(request.postDataBuffer())
        return route.fulfill({ status: 204 })
      }
      if (path.startsWith('/audio/') && all.includes(path.slice(7))) {
        requests[path] = (requests[path] ?? 0) + 1
        return route.fulfill({ contentType: 'audio/mpeg', path: join(library, path.slice(7)) })
      }
      if (modules.has(path)) {
        const source = readFileSync(join(root, path.slice(1) + '.ts'), 'utf8')
        const body = ts.transpileModule(source, {
          compilerOptions: { target: ts.ScriptTarget.ES2022, module: ts.ModuleKind.ESNext }
        }).outputText
        return route.fulfill({ contentType: 'text/javascript', body })
      }
      return route.fulfill({ status: 404 })
    })
    await page.goto('https://mix.test/')
    await page.waitForFunction(() => window.rig)
    const render = async (duration, log, file) => {
      assert.ok(Number.isFinite(duration) && duration > 0, 'Expected a positive duration in seconds')
      assert.ok(Array.isArray(log), 'The event log must be an array')
      const start = performance.now()
      chunks.length = 0
      const info = await page.evaluate(async ([duration, log]) => {
        for (const e of log) {
          if (!Array.isArray(e) || !Number.isFinite(e[0]) || !['scene', 'update', 'volume', 'play'].includes(e[1]))
            throw new Error('Bad ScoreEvent ' + JSON.stringify(e))
          if (e[1] === 'play' && !Object.hasOwn(window.CUES, e[2])) throw new Error('Unknown cue ' + e[2])
        }
        const result = await window.rig.renderScore(duration, log)
        const left = result.getChannelData(0), right = result.getChannelData(1)
        let peak = 0, energy = 0
        const n = result.length
        const size = 48000*8
        for (let i = 0; i < n; i += size) {
          const chunk = new Int16Array(2*Math.min(size, n-i))
          for (let j = 0; j < chunk.length/2; j++) {
            const a = left[i+j], b = right[i+j]
            if (!Number.isFinite(a+b)) throw new Error('Non-finite mix at sample ' + (i+j))
            peak = Math.max(peak, Math.abs(a), Math.abs(b))
            energy += (a*a+b*b)/2
            chunk[j*2] = Math.round(32767*a)
            chunk[j*2+1] = Math.round(32767*b)
          }
          await fetch('/capture', { method: 'POST', body: chunk })
        }
        return { peak, seconds: result.duration, frames: n, rms: Math.sqrt(energy/n) }
      }, [duration, log])
      wave(file, Buffer.concat(chunks), info.frames)
      chunks.length = 0
      return { ...info, renderMs: Math.round(performance.now()-start) }
    }
    return { browser, page, errors, requests, bytes, render }
  } catch (error) {
    await browser.close()
    throw error
  }
}

export async function renderWav(duration, events, file) {
  const lab = await openAudioLab()
  try {
    const info = await lab.render(duration, events, file)
    assert.equal(lab.errors.length, 0)
    return info
  } finally {
    await lab.browser.close()
  }
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const [, , events, seconds, file] = process.argv
  if (!file || !events || !(Number(seconds) > 0)) {
    throw new Error('Usage: node scripts/audio/render.mjs events.json durationSeconds output.wav')
  }
  const log = JSON.parse(readFileSync(events, 'utf8').replace(/^\uFEFF/, ''))
  console.log(file, await renderWav(Number(seconds), log, file))
}
