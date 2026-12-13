# Athlete rig and motion checks

The game uses the unmodified user-supplied wall rig in `public/hero/rumi.glb`. Its Ascent take contains the ramp, lip catch, climb, buzzer strike and celebration. The other actions are generated at runtime. All files in this directory are optional development tools.

Phones and performance mode request the smaller texture variant in `public/hero/rumi-mobile.glb`. High quality always uses the source textures. Run `node scripts/hero/mobile.mjs` with FFmpeg on the path to rebuild the variant and verify that the skeleton, meshes and motion data are unchanged.

## Runtime contract

Place `Runner.root` at the gameplay support point, rotate its heading around Y and call `update(dt, pose)` with elapsed seconds. The root faces negative Z. The rig faces positive Z inside a rotated group. Hand targets are world positions measured at the centre of a grip. The four named sockets are regular Three.js objects. Use their world transforms after updating the athlete.

- `src/hero/climb.ts` defines the ramp, the rail pocket and the buzzer. Use the same functions to place the camera, collision root and button. The baked strike comes 350 ms after the crest.
- `src/hero/holds.ts` computes alternating support positions from distance. The same hand remains planted if movement stops.
- `src/hero/types.ts` documents the control data. `catchAngle`, `catchSide` and `reach` prepare grip and stance during free flight. `slope`, `bank` and `rollers` describe the surface under the athlete.
- `Runner.ghost()` makes an independent, translucent replay with its own skeleton, pose history and shader. Immutable geometry, maps and baked tracks live until the last instance is disposed.

## Local checks

Run these commands from the repository root with project dependencies installed. The browser harness uses local Chrome on Windows. Set `CHROME_PATH` to override the executable. It builds in memory and intercepts its own requests in Playwright. It requires no development server.

```sh
node scripts/hero/qa.mjs --portrait studio
node scripts/hero/qa.mjs --gpu --portrait studio-gpu
node scripts/hero/qa.mjs run slide vault wall hang salmon rope ledge spider mantle buzzer
node scripts/hero/qa.mjs --small --sequence 0:822:1:105 0:1105:2:93 1:1630:2:-58 2:2136:1:111
```

Sequence arguments select a course, first 60 Hz frame, frame stride and camera azimuth in degrees. A fifth value optionally sets the number of frames. Each sequence steps the actual input pacer. In this inspection mode 3 is Moonrise Tower, 4 is a missed jump, 5 is Hangang Express. Frame numbers can shift when course timings change.

The numerical checks need Python with NumPy and SciPy. They capture the runner's bone matrices from Chrome and evaluate the skin offline against analytic versions of the contact surfaces.

```sh
node scripts/hero/qa.mjs --measure
python scripts/hero/verify.py --self
node scripts/hero/qa.mjs --race --interval=2
python scripts/hero/course.py --check 0 1 2 3
```

Intervals 1, 2 and 4 sample the 120 Hz controller at 120, 60 and 30 Hz. Repeat both race commands at each rate to write a separate summary. In race mode 3 is a synthetic stress sequence with short slide presses, direction changes and changing grades. Pass 4 for Moonrise Tower and 5 for Hangang Express. All five courses use the same pace controls as the controller tests. `--bias` accepts the pace setter's optional timing offset.

`fit.py` reproduces the finger calibration from mesh vertices and edge midpoints. Measured joint angles and grip offsets are stored in `src/hero/anatomy.ts`, so no solver is needed in the browser.

All captures go to `artifacts/hero`. These checks cover sampled skin vertices against mathematical support surfaces. They do not prove continuous collision on every mesh triangle, account for every decorative detail, or measure full-game frame time.
