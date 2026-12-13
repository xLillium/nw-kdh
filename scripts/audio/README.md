# Ninja Rush audio

The game uses the bundled MP3 files in `public/audio`. Playback needs no server-side audio tools, paid services or API keys. The music, crowd, instruments and contact sounds are original synthesis. There are no sampled songs, dialogue recordings or impersonated voices.

## The score

The melody in the menu's 96 BPM overture returns when the qualifier opens. Each stage has its own lead, kit and arrangement. They share F-sharp minor and A major so the reward sounds work in every venue.

| Stage | BPM | Pulse | Drive | Gold |
| --- | ---: | ---: | ---: | ---: |
| Gangnam Skyline | 128 | 60 s | 30 s | 15 s |
| Namsan Spire | 125 | 61.44 s | 30.72 s | 15.36 s |
| Honmoon Summit | 144 | 53⅓ s | 26⅔ s | 13⅓ s |
| Moonrise Tower | 150 | 51.2 s | 25.6 s | 12.8 s |
| Hangang Express | 120 | 64 s | 32 s | 16 s |

The pulse has 32 bars. Drive adds 16 bars of percussion and melodic replies. Gold adds eight bars of open chords, drums and high-register accents. The harmonic cycle repeats every eight bars. Each layer starts on the same sample and the mixer follows Flow continuously. Loops have 192 ms of guard material on both sides. The live player trims that overlap with Web Audio loop points.

The two invitational scores are arranged in [encores.py](encores.py). Moonrise uses a rising melody, drum fills just before the ladder and a bowed response above it. Hangang uses alternating rail knocks, an electric piano, a three-note station chime and a brighter chorus as the train reaches the terminus. Both use the same common clock for the sound layers and the live stadium lights.

Gangnam uses a dance kick, vocal-like synth chops and sidechained chords. Namsan features bent plucked strings, a breathy flute, bowed accents and asymmetric drum patterns. Honmoon brings a brighter lead, a synthesized open-vowel ensemble and faster percussion. The synthetic instruments evoke Korean string, flute and drum timbres.

## Integration

Use `Score` from `src/audio/Score.ts`. Call `unlock()` directly inside a trusted click, touch or key gesture. The class fetches nothing until that gesture. Call `prepare(stage)` as the countdown starts. On GO call `setScene('run', stage)` followed by `play('go')`. Feed gameplay events to `play(name, pan, strength)` and call `update(dt, flow, speed)` every frame. Stage is zero-based, Flow ranges from 0 to 1 and speed is in metres per second.

`setVolume(master, music, effects)` uses independent 0–1 sliders. Zero mutes its bus. The defaults are 0.9, 0.82 and 0.9. The UI remains audible during pause while the venue and music recede. The mixer suspends when the page is hidden. `score.beats` exposes the elapsed beat count at the output, or undefined before a song is active. `tempo(stage)` returns beats per minute. Call `dispose()` on teardown.

The stereo cue sheet contains 54 cuts across 30 events. It uses per-event cooldowns, varying takes, subtle pitch and gain changes, and a priority limit of 18 simultaneous sample voices. On cold connections short local tones keep the start and countdown responsive while the first samples decode. The separate audience and air loops follow Flow and speed. Important impacts and rewards lower the music briefly. The buzzer starts on hand contact. The final shimmer enters 367 ms later, and the results fanfare has 330 ms of breathing room.

| Function | Events |
| --- | --- |
| Menu and starts | hover, select, back, start, countdown, go |
| Movement | step, jump, land, vault, slide, wall, kick, dash |
| Apparatus | grapple, grip, release, rung |
| Water and recovery | danger, fail, splash, respawn |
| Progress | pickup, rank, golden, checkpoint |
| Finish | buzzer, crowd, seal, clear |

## Captures

After unlocking, `score.capture` lazily exposes the stereo MediaStream if the browser supports it. For frame-accurate exports, record events in seconds from the first film frame and render the log through the same graph. A minimal log looks like this.

```json
[
  [0, "volume", 0.9, 0.82, 0.9],
  [0, "scene", "run", 0],
  [0, "play", "go"],
  [0.2, "update", 0.15, 8.6],
  [0.5, "play", "jump", -0.1, 0.95],
  [1.1, "play", "grip", 0.21, 1]
]
```

`node scripts/audio/render.mjs events.json 4.12 output.wav` renders 197,760 stereo frames at 48 kHz. The arguments are the JSON event array, duration in seconds and destination WAV. The same file exports `renderWav(durationSec, events, filename)` for Node. The browser module exports `renderScore(durationSec, events)` for an AudioBuffer. For a mid-run shot, render the full lead-in and trim the wave with the film. That preserves the song phase and envelopes.

## Rebuild and verify

The editable sources in this directory use Python, NumPy, SciPy and FFmpeg with libmp3lame. The desktop and touch checks use the repository's Node, TypeScript, tsx and Playwright packages. They run in a locally intercepted Chromium page without a listening port. Set `CHROME_PATH` for another Chrome installation or install the Playwright Chromium browser.

```powershell
python scripts/audio/effects.py
python scripts/audio/music.py
node scripts/audio/audit.mjs
node scripts/audio/devices.mjs
```

Rebuild a single layer with `python scripts/audio/music.py namsan drive`. The effects build also writes `src/audio/cues.ts`, which must stay paired with the same cue sheet. The audio checks write metrics, a replayable event log and WAV/MP3 mixes to `artifacts/audio`. The device test emulates touch and throttles Chromium. Physical phone hardware and mobile Safari require separate testing.

## Listening edition

Run `python scripts/audio/album.py` from the repository root to create `artifacts/release/Ninja-Rush-Soundtrack.zip`. Each track uses the same deterministic virtual instruments as the game. The mix is made before MP3 encoding. The game files in `public/audio` are unchanged.

The opening cue is followed by five 40-bar arrangements and their two-bar endings. Instead of waiting for a player's Flow to change, the music moves from the opening through a build, chorus, breakdown and final refrain. The coda resolves to the opening harmony with a different instrument in each venue.

The archive includes the cover, an M3U8 playlist and six tagged 48 kHz stereo MP3s. The integrated loudness and true peak of each encoded track are recorded in `artifacts/audio/soundtrack/master.json`.
