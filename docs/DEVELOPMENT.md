# Building Ninja Rush

[Play](https://ninja-rush-seoul.vercel.app/) · [Player guide](../README.md) · [Release downloads](https://github.com/xLillium/nw-kdh/releases/latest)

## Local game

Use Node.js 22.14 or newer and npm. The character models, course art, fonts and sound are bundled. Starting the game requires no service keys, account or local database.

```sh
npm ci
npm run dev
```

Open [http://127.0.0.1:5188/](http://127.0.0.1:5188/). Vite uses a fixed local port so that the test harness and the game share an origin. Clear this origin's site data only if you intend to discard the local records.

## Where to start

| Concern | Source | Design |
| --- | --- | --- |
| Competition | [Course layouts](../src/run/courses.ts) and [judge](../src/run/Run.ts) | Positions are in metres. The simulation advances in 1/120 s ticks, with 130 ms of late-jump tolerance and a 140 ms input buffer. |
| Movement | [Rig and pose controller](../src/hero/Runner.ts) · [motion notes](../scripts/hero/README.md) | The wall uses an authored ascent. Hands and feet track the moving obstacles. Rendering interpolates between simulation poses. |
| Records | [Tapes](../src/run/records.ts) · [Series](../src/run/series.ts) | A ghost is a recorded input sequence. The same judge plays it back. A route signature keeps incompatible times separate. |
| Rendering | [Arena](../src/world/Arena.ts) · [optics](../src/render/Optics.ts) | Three.js r187, WebGPURenderer, TSL and RenderPipeline. The renderer adjusts the scene, depth of field and bloom independently of the visible controls. |
| Cameras | [Follow rig](../src/render/Broadcast.ts) · [TV director](../src/render/Telecast.ts) | The racing camera anticipates the next contact. TV shots change on physical marks, so they also work on slower runs. |
| Controls | [Input](../src/input/Controls.ts) · [bindings](../src/input/Bindings.ts) | Keyboard, mouse, touch and standard gamepads feed the same actions. Touch layout and hold-to-climb are independent preferences. |
| Music | [Web Audio mixer](../src/audio/Score.ts) · [instruments and score](../scripts/audio/README.md) | Three synchronized layers per course follow Flow. The title, crowd, contacts and wind use separate assets. |

When changing how an input affects an obstacle, check the judge version in [records.ts](../src/run/records.ts). Re-record [practice demonstrations](../src/run/demos.ts) and [full previews](../src/run/previews.ts) with `npm run capture:lessons`. Check the generated diff and play the changed route.

## Tests

```sh
npm run typecheck
npm run test:unit
npm run test:browser
```

The Playwright suite starts Vite when necessary. On Windows it uses installed Chrome by default. To use the bundled Chromium build, install it with `npx playwright install chromium` and set `CHROME_CHANNEL=chromium`. The suite runs with one worker so two 3D scenes do not compete for GPU time. Some input cases only apply to one of the two test projects.

For a separate cross-engine check, start Vite, install the other two browsers, then run the test in another terminal. It checks the composited picture as well as the frame counter, including after a viewport rotation.

```sh
npx playwright install webkit firefox
npm run test:engines
```

The engine check uses the installed Chrome channel unless overridden. Pass `-- url=https://ninja-rush-seoul.vercel.app/` to test the hosted site. A desktop browser with touch emulation exercises the layout and input handling. Use physical devices to evaluate thermals, latency and battery life.

### Reproduce a race

With Vite running, the [play driver](../scripts/play.mjs) reads the same prompts a player sees and sends browser input events. It writes screenshots and a timestamped trace under `artifacts/<out>`.

```sh
node scripts/play.mjs out=series size=1366x768 series=1 replay=1 pump=1 reload=1
node scripts/play.mjs out=tower stage=3 size=390x844 dpr=2 touch=1 hold=1 left=1 replay=verify
node scripts/play.mjs out=river stage=4 size=390x844 dpr=2 touch=1 pump=1 backend=webgl replay=verify
```

Use `?backend=webgl` to force the fallback. Use `?inspect=1` to expose a read-only diagnostic snapshot on `window.__THREE_GAME_DIAGNOSTICS__`. The developer-only [lab](../tests/lab.ts) can seek to deterministic frames. It is excluded from production.

## Build and verify

| Command | Output |
| --- | --- |
| `npm run build` | TypeScript check and streaming site in `dist/` |
| `npm run preview` | Preview the current build on [port 4188](http://127.0.0.1:4188/) |
| `npm run release` | A portable HTML file, the streaming site, a ZIP and SHA-256 manifest |
| `npm run verify:release` | Check both player files, the expected path list and each ZIP entry against `dist/` |
| `npm run verify:release -- --public` | Also compare every production HTTPS response to `dist/` |

The [packager](../scripts/release.mjs) inlines assets in the offline edition. That edition intentionally has one large script so it can start from a local file. The streaming build loads the selected course and model as needed. The web package contains all desktop and touch variants.

The web ZIP uses a fixed file order and the ZIP epoch for timestamps. Compare builds with the SHA-256 values in `artifacts/release/build.json`. GitHub releases include a separate `SHA256SUMS.txt` covering the playable builds, videos, screenshots and music.

To check the portable edition, run `node scripts/play.mjs file=1 out=offline replay=verify shots=0`. The driver disables networking before opening the HTML and verifies playback of the saved run after a reload.

### Hosting

The contents of `dist/` work on a static HTTPS host. The root [Vercel configuration](../vercel.json) builds from a full source checkout. When deploying an already compiled site, use [the static configuration](../scripts/vercel-static.json) so the host skips the source build. The following PowerShell command publishes the current `dist/` to the selected Vercel project. Check the target before using it.

```powershell
vercel deploy --cwd dist --local-config (Resolve-Path scripts/vercel-static.json).Path --project YOUR_PROJECT --prod
```

Generated test results, diagnostics, media masters and player downloads stay in `artifacts/`. Only the selected screenshots, teaser and documentation art live in the source tree.

## Make the trailer and soundtrack

The release uses the actual [simulation and camera path](../tests/film.ts). The [edit](../scripts/film/edit.ts) specifies a course, starting time, lens and playback rate for every shot. It also derives the contact sounds from the runner's events. For the portrait version the game renders the entire shot again at a different aspect ratio.

With Vite running, Chrome and FFmpeg on the machine, and several GB free for the original frames, use the following commands. For a quick preview, append `samples=3` to a capture command and use a separate output name.

```sh
node scripts/press.mjs
node scripts/film/make.mjs out=launch size=1920x1080 fps=60
node scripts/film/make.mjs out=launch-mobile size=1080x1920 fps=60
node scripts/film/teaser.mjs launch
node scripts/film/social.mjs --launch launch launch-mobile
node scripts/film/check.mjs --social launch launch-mobile
```

The [audio build guide](../scripts/audio/README.md) covers the optional Python tools. Run `python scripts/audio/album.py` for the six-track album. Music production and video capture are optional and have no part in starting the game.
