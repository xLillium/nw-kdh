import { createSeededRandom } from '../utils/random'
import { resource } from '../utils/resources'
import { BANK_DURATION, CUES } from './cues'

export type SoundEvent = keyof typeof CUES
export type ScoreScene = 'menu' | 'run' | 'pause' | 'finish'

/** Seconds on the capture timeline, followed by the corresponding live call. */
export type ScoreEvent =
  | readonly [number, 'scene', ScoreScene, number]
  | readonly [number, 'volume', number, number, number]
  | readonly [number, 'update', number, number]
  | readonly [number, 'play', SoundEvent, number?, number?]

const TRACKS = [
  { name: 'gangnam', bpm: 128 },
  { name: 'namsan', bpm: 125 },
  { name: 'honmoon', bpm: 144 },
  { name: 'moonrise', bpm: 150 },
  { name: 'hangang', bpm: 120 },
] as const
const MENU = -1
const GUARD = 0.192
const VOICES = 18
const DEFAULT_VOLUME: [number, number, number] = [0.9, 0.82, 0.9]
const hold = (x: number, a = 0, b = 1) => Math.min(b, Math.max(a, x))
const stageId = (stage: number) => hold(stage | 0, 0, TRACKS.length - 1)
export const tempo = (stage: number) => stage === MENU ? 96 : TRACKS[stageId(stage)].bpm
const ease = (x: number) => { const v = hold(x); return v * v * (3 - 2 * v) }
const gainOf = (slider: number) => hold(slider) ** 2

type Clip = { audio: AudioBuffer; start: number; length: number }
type Bed = { contacts: Clip; stands: Clip; slipstream: Clip }
type Song = { id: number; tracks: Clip[] }
type SongNodes = { id: number; start: number; layers: GainNode[]; sources: AudioBufferSourceNode[]; bus: GainNode }
type SongLoad = { id: number; request: AbortController; ready: Promise<void>; song?: Song }
type OneShot = { name: SoundEvent; end: number; source: AudioBufferSourceNode; gain: GainNode; priority: number }

const INTERFACE = new Set<SoundEvent>(['hover', 'select', 'back', 'start', 'countdown', 'go'])
const INTRO: Partial<Record<SoundEvent, number[]>> = {
  hover: [81], select: [73, 78], back: [78, 73],
  start: [54, 61, 69, 73, 78], countdown: [66], go: [78, 85],
}
const FOREGROUND = new Set<SoundEvent>(['buzzer', 'clear', 'go', 'crowd', 'splash', 'golden', 'countdown'])
const DUCKS: Partial<Record<SoundEvent, [number, number]>> = {
  land: [.86, .048], kick: [.89, .042], rung: [.81, .063], grip: [.86, .055],
  palm: [.78,.067], turn:[.91,.083], belay:[.54,.21], push:[.85,.05], sphere:[.86,.042],
  splash: [.42, .24], fail: [.52, .17], countdown: [.67, .31], go: [.68, .15],
  seal: [.62, .32], golden: [.61, .29], checkpoint: [.76, .12],
  buzzer: [.25, .79], clear: [.29, 1.65],
}

async function clip(ctx: BaseAudioContext, file: string, length: number, signal?: AbortSignal): Promise<Clip> {
  const url = resource('audio/' + file + '.mp3')
  const data = await fetch(url, { signal })
  if (!data.ok) throw new Error(file + ' returned HTTP ' + data.status)
  const audio = await ctx.decodeAudioData(await data.arrayBuffer())
  const guard = file === 'contacts' ? 0 : GUARD
  // LAME's gapless tag is honoured by most decoders. Older decoders expose
  // their encoder delay. Our guard has enough overlap for either case.
  const untrimmed = audio.duration > length + 2 * guard + .02
  return { audio, start: guard + (untrimmed ? 1105 / 48000 : 0), length }
}

async function loadBed(ctx: BaseAudioContext, signal?: AbortSignal): Promise<Bed> {
  const [contacts, stands, slipstream] = await Promise.all([
    clip(ctx, 'contacts', BANK_DURATION, signal),
    clip(ctx, 'stands', 9.6, signal),
    clip(ctx, 'slipstream', 4.8, signal),
  ])
  return { contacts, stands, slipstream }
}

async function loadSong(ctx: BaseAudioContext, id: number, signal?: AbortSignal): Promise<Song> {
  if (id === MENU) return { id, tracks: [await clip(ctx, 'overture', 20, signal)] }
  const { name, bpm } = TRACKS[id]
  const tracks = await Promise.all(['pulse', 'drive', 'gold'].map((suffix, index) =>
    clip(ctx, name + '-' + suffix, (32 >> index) * 240 / bpm, signal)))
  return { id, tracks }
}

function fetchSong(ctx: BaseAudioContext, id: number): SongLoad {
  const request = new AbortController()
  const load: SongLoad = {
    id, request,
    ready: loadSong(ctx, id, request.signal).then(song => {
      if (!request.signal.aborted) load.song = song
    }).catch(error => {
      if (!request.signal.aborted) console.warn('Stage music unavailable', error)
    }),
  }
  return load
}

function bus(ctx: BaseAudioContext, dest: AudioNode, value = 1) {
  const node = ctx.createGain()
  node.gain.value = value
  node.connect(dest)
  return node
}

function smooth(node: GainNode, value: number, t: number, seconds = .022) {
  node.gain.setTargetAtTime(value, t, seconds)
}

/** The live game and offline video render share the same audio-clock graph.
 * No frame-based loop restarts, audio timers or CSS animation callbacks. */
class Mixer {
  private readonly random = createSeededRandom(0x687570)
  private readonly master: GainNode
  private readonly music: GainNode
  private readonly fx: GainNode
  private readonly ui: GainNode
  private readonly stands: GainNode
  private readonly crowdLift: GainNode
  private readonly breeze: GainNode
  private readonly songLevel: GainNode
  private readonly filter: BiquadFilterNode
  private readonly duck: GainNode
  readonly output: WaveShaperNode

  private readonly nextCue = new Map<SoundEvent, number>()
  private readonly lastCut = new Map<SoundEvent, number>()
  private readonly ambience: AudioBufferSourceNode[] = []
  private voices: OneShot[] = []
  private contacts?: Clip
  private song?: SongNodes
  private mode: ScoreScene = 'menu'
  private intensity = 0
  private pressure = 0
  private velocity = 0
  private lastUpdate = -1
  private duckUntil = -1
  private duckLevel = 1
  private pickupStep = 0
  private pickupAt = -1
  private counting = false

  constructor(private readonly ctx: BaseAudioContext, levels: [number, number, number]) {
    // Scale into the waveshaper's [-1,1] range with plenty of overlap
    // headroom. Normal levels are nearly linear. Loud transients saturate.
    const soft = new Float32Array(8193)
    for (let i = 0; i < soft.length; i++) soft[i] = .835 * Math.tanh((i / 4096 - 1) * 4 / .835)
    this.output = ctx.createWaveShaper()
    this.output.curve = soft
    this.output.oversample = '2x'
    this.output.connect(ctx.destination)
    this.master = bus(ctx, this.output, gainOf(levels[0]) / 4)
    this.music = bus(ctx, this.master, gainOf(levels[1]))
    this.ui = bus(ctx, this.master, gainOf(levels[2]))
    this.fx = bus(ctx, this.ui)
    this.crowdLift = bus(ctx, this.fx)
    this.stands = bus(ctx, this.crowdLift, .23)
    this.breeze = bus(ctx, this.fx, 0)
    this.duck = bus(ctx, this.music)
    this.songLevel = bus(ctx, this.duck, .86)
    this.filter = ctx.createBiquadFilter()
    this.filter.type = 'lowpass'
    this.filter.Q.value = -3
    this.filter.frequency.value = 18000
    this.filter.connect(this.songLevel)
  }

  volume(t: number, master: number, music: number, effects: number) {
    if (t <= 0) {
      this.master.gain.setValueAtTime(gainOf(master) / 4, 0)
      this.music.gain.setValueAtTime(gainOf(music), 0)
      this.ui.gain.setValueAtTime(gainOf(effects), 0)
      return
    }
    smooth(this.master, gainOf(master) / 4, t, .01)
    smooth(this.music, gainOf(music), t, .01)
    smooth(this.ui, gainOf(effects), t, .01)
  }

  private loop(clip: Clip, to: AudioNode, t: number) {
    const source = this.ctx.createBufferSource()
    source.buffer = clip.audio
    source.loop = true
    source.loopStart = clip.start
    source.loopEnd = clip.start + clip.length
    source.connect(to)
    source.start(t, clip.start)
    return source
  }

  attach(bed: Bed, t: number) {
    this.contacts = bed.contacts
    this.ambience.push(this.loop(bed.stands, this.stands, t), this.loop(bed.slipstream, this.breeze, t))
  }

  private retire(t: number, fade: number) {
    if (!this.song) return
    const { bus, sources } = this.song
    smooth(bus, 0, t, fade / 5)
    sources.forEach(s => s.stop(t + fade))
    this.song = undefined
  }

  start(song: Song, t: number) {
    if (this.song?.id === song.id) return
    this.retire(t, .21)
    const group = bus(this.ctx, this.filter, 0)
    // Music and ambience have encoded loop guards. All sections share a
    // single sample-aligned downbeat, including the muted upper layers.
    const layers = song.tracks.map((_, i) => bus(this.ctx, group, i === 0 ? 1 : 0))
    const sources = song.tracks.map((s, i) => this.loop(s, layers[i], t))
    this.song = { id: song.id, start: t, layers, sources, bus: group }
    smooth(group, 1, t, song.id === MENU ? .19 : .024)
    this.balance(t)
  }

  beats(t: number): number | undefined {
    if (!this.song) return undefined
    return Math.max(0, t - this.song.start) * tempo(this.song.id) / 60
  }

  scene(t: number, mode: ScoreScene, id: number) {
    const newRace = mode === 'run' && (this.counting || this.mode === 'finish')
    const restart = this.song?.id !== id || mode === 'menu' || newRace
    if (restart) {
      this.intensity = this.pressure = this.velocity = 0
      this.lastUpdate = t
      this.counting = false
      this.pickupAt = -1
      if (mode === 'menu' || mode === 'run') {
        this.voices = this.voices.filter(voice => {
          if (voice.end <= t) return false
          if (INTERFACE.has(voice.name)) return true
          smooth(voice.gain, 0, t, .012)
          voice.source.stop(t + .06)
          return false
        })
        this.duck.gain.cancelScheduledValues(t)
        this.duckUntil = t
        smooth(this.duck, 1, t, .077)
        this.crowdLift.gain.cancelScheduledValues(t)
        smooth(this.crowdLift, 1, t, .121)
      }
    }
    if (this.song && (this.song.id !== id || newRace)) this.retire(t, .24)
    this.mode = mode
    const pause = mode === 'pause'
    const finish = mode === 'finish'
    const hz = pause ? 715 : finish ? 5100 : 18700
    this.filter.frequency.setTargetAtTime(hz, t, .071)
    smooth(this.songLevel, pause ? .31 : finish ? .39 : mode === 'menu' ? .86 : 1, t, .09)
    smooth(this.fx, pause ? .13 : 1, t, .038)
    this.balance(t)
  }

  private balance(t: number) {
    const active = this.mode === 'run'
    const flow = this.intensity
    const moving = active ? this.velocity : 0
    const layers = this.song?.layers
    if (layers && layers.length > 1) {
      smooth(layers[0], 1 - flow * .095, t, .14)
      smooth(layers[1], ease((flow - .105) / .55), t, .16)
      smooth(layers[2], ease((flow - .572) / .412), t, .175)
    }
    smooth(this.stands, active ? .39 + this.pressure * .51 : this.mode === 'finish' ? .76 : .27, t, .22)
    smooth(this.breeze, .43 * moving ** 1.8, t, .066)
    this.ambience[1]?.playbackRate.setTargetAtTime(.72 + .62 * moving, t, .14)
  }

  update(t: number, flow: number, speed: number) {
    if (this.mode !== 'run' || t - this.lastUpdate < .032) return
    const dt = hold(t - this.lastUpdate, .005, .25)
    this.lastUpdate = t
    const energy = hold(flow)
    const pressure = hold(.84 * flow + .16 * speed / 14)
    const velocity = ease(speed / 21)
    if (Math.abs(energy - this.intensity) < 1e-5 && Math.abs(pressure - this.pressure) < 1e-5 &&
      Math.abs(velocity - this.velocity) < 1e-5) return
    const easeToward = (a: number, b: number, time: number) => a + (b - a) * (1 - Math.exp(-dt / time))
    this.intensity = easeToward(this.intensity, energy, energy > this.intensity ? .11 : .48)
    this.pressure = easeToward(this.pressure, pressure, .31)
    this.velocity = easeToward(this.velocity, velocity, .09)
    this.balance(t)
  }

  private dip(name: SoundEvent, t: number) {
    const config = DUCKS[name]
    if (!config) return
    const [level, holdFor] = config
    if (this.duckUntil > t && this.duckLevel <= level) return
    this.duckLevel = level
    this.duckUntil = t + holdFor
    this.duck.gain.cancelScheduledValues(t)
    smooth(this.duck, level, t, .009)
    smooth(this.duck, 1, this.duckUntil, holdFor < .16 ? .095 : .26)
  }

  /** Immediate touch feedback on a cold network while the cue sheet
   * decodes. Keep the same pitches and gaps as the mastered cues. */
  entry(t: number, name: SoundEvent, strength: number) {
    const notes = INTRO[name]
    if (!notes) return false
    if ((this.nextCue.get(name) ?? -1) > t || strength <= 0) return true
    this.nextCue.set(name, t + CUES[name].interval)
    if (name === 'countdown') this.counting = true
    const pulse = name === 'countdown' || name === 'go'
    const spacing = name === 'go' ? .126 : name === 'start' ? .099 : .061
    const release = name === 'start' ? .42 : name === 'go' ? .31 : .149
    const volume = (pulse ? .197 : name === 'hover' ? .067 : .139) * hold(strength, 0, 1.5)
    const wave = this.ctx.createPeriodicWave(
      new Float32Array(5), new Float32Array([0, 1, .32, .16, .084]))
    notes.forEach((note, i) => {
      const start = t + i * spacing
      const end = start + release
      const osc = this.ctx.createOscillator()
      osc.setPeriodicWave(wave)
      osc.frequency.value = 440 * 2 ** ((note - 69) / 12)
      const gain = bus(this.ctx, this.ui, 0)
      gain.gain.setValueAtTime(0, start)
      gain.gain.linearRampToValueAtTime(volume, start + .002)
      gain.gain.exponentialRampToValueAtTime(volume * (pulse ? .82 : .43), start + release * (pulse ? .69 : .18))
      gain.gain.exponentialRampToValueAtTime(.0001, end)
      osc.connect(gain)
      osc.start(start)
      osc.stop(end)
    })
    return true
  }

  play(t: number, name: SoundEvent, pan = 0, strength = 1) {
    if (!this.contacts || strength <= 0 || (this.nextCue.get(name) ?? -1) > t) return
    if (this.mode === 'pause' && !INTERFACE.has(name)) return
    if (name === 'countdown') this.counting = true
    // Completing a section can also promote the athlete. Announce the
    // promotion once instead of layering two unrelated stingers.
    const recent = (key: SoundEvent) =>
      (this.nextCue.get(key) ?? -1) - CUES[key].interval > t - .081
    if (name === 'checkpoint' && (recent('rank') || recent('golden'))) return
    if (name === 'checkpoint' || name === 'golden' || name === 'rank' || name === 'go') {
      const lift = name === 'golden' ? 2.34 : name === 'rank' ? 1.77 : 1.95
      this.crowdLift.gain.cancelScheduledValues(t)
      smooth(this.crowdLift, lift, t + .093, .156)
      smooth(this.crowdLift, 1, t + .56, .35)
    }
    const cue = CUES[name]
    const priority = FOREGROUND.has(name) ? 2 : name === 'step' || name === 'hover' ? 0 : 1
    this.voices = this.voices.filter(v => v.end > t)
    if (this.voices.length >= VOICES) {
      const victim = this.voices.reduce((a, b) => a.priority <= b.priority ? a : b)
      if (victim.priority > priority) return
      smooth(victim.gain, 0, t, .003)
      victim.source.stop(t + .015)
      this.voices.splice(this.voices.indexOf(victim), 1)
    }
    this.nextCue.set(name, t + cue.interval)
    const last = this.lastCut.get(name) ?? -1
    const take = cue.count === 1 ? 0 : (last + 1 + Math.floor(this.random() * (cue.count - 1))) % cue.count
    this.lastCut.set(name, take)
    let pitch = (this.random() * 2 - 1) * cue.cents
    if (name === 'pickup') {
      this.pickupStep = t - this.pickupAt < 1 ? (this.pickupStep + 1) % 4 : 0
      this.pickupAt = t
      pitch = [0, 300, 500, 700][this.pickupStep]
    } else if (name === 'rank') {
      pitch = [0, -500, 0, 500, 700][hold(Math.round(strength * 5), 1, 4)]
      strength = .7 + .25 * strength
    } else if (name === 'seal') {
      strength *= .78
    }
    const source = this.ctx.createBufferSource()
    const rate = 2 ** (pitch / 1200)
    source.buffer = this.contacts.audio
    source.playbackRate.value = rate
    const target = INTERFACE.has(name) ? this.ui : name === 'clear' ? this.music : this.fx
    const variation = cue.count === 1 ? 1 : .91 + this.random() * .16
    const level = bus(this.ctx, target, hold(strength, 0, 1.5) * variation)
    if (Math.abs(pan) > .005) {
      const stereo = this.ctx.createStereoPanner()
      stereo.pan.value = hold(pan, -.93, .93)
      source.connect(stereo).connect(level)
    } else source.connect(level)
    this.dip(name, t)
    const at = name === 'clear' ? t + .33 : name === 'seal' ? t + .367 : t
    const start = this.contacts.start + cue.start + (cue.length + .048) * take
    source.start(at, start, cue.length)
    this.voices.push({ name, source, gain: level, priority, end: at + cue.length / rate })
  }

  stop(t: number) {
    this.retire(t, .01)
    this.ambience.forEach(s => s.stop(t))
    this.voices.forEach(v => v.source.stop(t))
    this.output.disconnect()
  }
}

type Pending = { name: SoundEvent; pan: number; strength: number; t: number }

export class Score {
  private ctx?: AudioContext
  private mixer?: Mixer
  private captureNode?: MediaStreamAudioDestinationNode
  private levels: [number, number, number] = [...DEFAULT_VOLUME]
  private scene: ScoreScene = 'menu'
  private id = MENU
  private pending: Pending[] = []
  private ready = false
  private loading?: Promise<void>
  private bedRequest?: AbortController
  private active?: SongLoad
  private primed?: SongLoad
  private disposed = false

  /** Must be called directly from a click, key or touch gesture. */
  async unlock(): Promise<void> {
    if (this.disposed || typeof AudioContext === 'undefined') return
    if (!this.ctx) {
      try {
        this.ctx = new AudioContext({ sampleRate: 48000, latencyHint: 'interactive' })
      } catch {
        try { this.ctx = new AudioContext() } catch { return }
      }
      this.mixer = new Mixer(this.ctx, this.levels)
      this.mixer.scene(this.ctx.currentTime, this.scene, this.id)
      document.addEventListener('visibilitychange', this.onVisibility)
    }
    const ctx = this.ctx
    const resume = ctx.state === 'running' ? undefined : ctx.resume().catch(() => undefined)
    if (!this.loading) {
      const request = this.bedRequest = new AbortController()
      this.loading = loadBed(ctx, request.signal).then(bed => {
        if (this.disposed || !this.mixer) return
        const now = ctx.currentTime
        this.mixer.attach(bed, now)
        this.ready = true
        for (const { name, pan, strength, t } of this.pending) {
          if (now - t <= (FOREGROUND.has(name) ? .56 : .215)) this.mixer.play(now, name, pan, strength)
        }
        this.pending.length = 0
      }).catch(e => {
        if (request.signal.aborted) return
        this.loading = undefined
        console.warn('Stadium audio unavailable', e)
      })
    }
    this.loadMusic()
    await Promise.all([resume, this.loading])
  }

  private onVisibility = () => {
    if (!this.ctx) return
    if (document.hidden) void this.ctx.suspend().catch(() => {})
    else void this.ctx.resume().catch(() => {})
  }

  private loadMusic() {
    if (!this.ctx || this.disposed) return
    const ctx = this.ctx
    if (this.active?.id === this.id) {
      if (this.active.song) this.mixer?.start(this.active.song, ctx.currentTime)
      return
    }
    this.active?.request.abort()
    const load = this.primed?.id === this.id ? this.primed : fetchSong(ctx, this.id)
    if (load === this.primed) this.primed = undefined
    this.active = load
    if (load.song) this.mixer?.start(load.song, ctx.currentTime)
    else void load.ready.then(() => {
      if (this.active !== load) return
      if (load.song) this.mixer?.start(load.song, ctx.currentTime + .013)
      else this.active = undefined
    })
  }

  /** Silent preload during the three-count. Keep at most one extra song. */
  async prepare(stage: number): Promise<void> {
    if (!this.ctx || this.disposed) return
    const id = stageId(stage)
    if (this.active?.id === id) return this.active.ready
    if (this.primed?.id === id) return this.primed.ready
    this.primed?.request.abort()
    const load = this.primed = fetchSong(this.ctx, id)
    await load.ready
    if (!load.song && this.primed === load) this.primed = undefined
  }

  setScene(scene: ScoreScene, stage: number) {
    if (this.disposed) return
    this.scene = scene
    this.id = scene === 'menu' ? MENU : stageId(stage)
    if (this.ctx) this.mixer?.scene(this.ctx.currentTime, scene, this.id)
    this.loadMusic()
  }

  setVolume(master: number, music: number, effects: number) {
    this.levels = [master, music, effects]
    if (this.ctx) this.mixer?.volume(this.ctx.currentTime, ...this.levels)
  }

  update(_dt: number, flow: number, speed: number) {
    if (this.ctx && !document.hidden) this.mixer?.update(this.ctx.currentTime, flow, speed)
  }

  play(name: SoundEvent, pan = 0, strength = 1) {
    if (!this.ctx || this.disposed) return
    const t = this.ctx.currentTime
    if (this.ready) this.mixer?.play(t, name, pan, strength)
    else {
      if (this.mixer?.entry(t, name, strength)) return
      if (this.pending.length === VOICES) this.pending.shift()
      this.pending.push({ name, pan, strength, t })
    }
  }

  /** Fractional beat heard at the output, including the device's latency. */
  get beats(): number | undefined {
    const ctx = this.ctx
    return ctx ? this.mixer?.beats(ctx.currentTime - (ctx.outputLatency || ctx.baseLatency || 0)) : undefined
  }

  /** Connect only on demand so the ordinary game never opens a recorder. */
  get capture(): MediaStream | undefined {
    if (!this.ctx?.createMediaStreamDestination || !this.mixer || this.disposed) return
    if (!this.captureNode) {
      this.captureNode = this.ctx.createMediaStreamDestination()
      this.mixer.output.connect(this.captureNode)
    }
    return this.captureNode.stream
  }

  dispose() {
    this.disposed = true
    if (this.ctx) document.removeEventListener('visibilitychange', this.onVisibility)
    this.active?.request.abort()
    this.active = undefined
    this.primed?.request.abort()
    this.primed = undefined
    this.bedRequest?.abort()
    this.captureNode?.stream.getTracks().forEach(track => track.stop())
    if (this.ctx) {
      this.mixer?.stop(this.ctx.currentTime)
      void this.ctx.close().catch(() => {})
    }
    this.ctx = undefined
    this.mixer = undefined
    this.pending.length = 0
  }
}

/** Deterministic 48 kHz stereo export for real-time action logs. */
export async function renderScore(durationSec: number, events: readonly ScoreEvent[]): Promise<AudioBuffer> {
  const ctx = new OfflineAudioContext(2, Math.max(1, Math.round(durationSec * 48000)), 48000)
  const mixer = new Mixer(ctx, DEFAULT_VOLUME)
  const ordered = [...events].sort((a, b) => a[0] - b[0])
  const requested = new Set<number>()
  for (const event of ordered) {
    if (event[1] === 'scene') requested.add(event[2] === 'menu' ? MENU : stageId(event[3]))
  }
  const [bed, songs] = await Promise.all([loadBed(ctx), Promise.all([...requested].map(i => loadSong(ctx, i)))])
  const playlist = new Map(songs.map(song => [song.id, song]))
  mixer.attach(bed, 0)
  for (const e of ordered) {
    const t = Math.max(0, e[0])
    if (t >= durationSec) break
    switch (e[1]) {
      case 'scene': {
        const id = e[2] === 'menu' ? MENU : stageId(e[3])
        mixer.scene(t, e[2], id)
        mixer.start(playlist.get(id)!, t)
        break
      }
      case 'volume': mixer.volume(t, e[2], e[3], e[4]); break
      case 'play': mixer.play(t, e[2], e[3], e[4]); break
      case 'update': mixer.update(t, e[2], e[3]); break
    }
  }
  return ctx.startRendering()
}
