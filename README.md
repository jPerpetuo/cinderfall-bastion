# CINDERFALL / BASTION

An original, single-player first-person shooter set in the Ares Foundry on Mars. The game runs locally in a desktop browser. The downloadable HTML runs offline. The hosted edition caches geometry and code separately.

## Versions

| Version | Where | What it is |
| --- | --- | --- |
| 0.1 | [Official page](https://jperpetuo.github.io/cinderfall-bastion/), tag `v0.1`, branch `main` | One fixed map with five encounters |
| 0.2 | [Test page](https://jperpetuo.github.io/cinderfall-bastion/testes/), branch `versao-0.2` | A run on a map drawn each time, with upgrades. In progress, made for desktop. |

This file describes 0.2. For 0.1, read the file at the tag.

## Play

For web playtests, open the [test page](https://jperpetuo.github.io/cinderfall-bastion/testes/) in a desktop browser. It takes a few seconds to compile the shaders on first load. Use headphones for directional cues. The game has no server-side saves or analytics. When reporting a problem, include your browser, graphics card, render resolution and the AA mode shown in Settings.

### Tether and survival

The grappling hook is parked. Its code, cable and sounds stay in the game, but no key or button fires it. Send the `Hook` action from `press` in battle.js to bring it back.

The translucent readout in the lower right shows ammunition, dash charges and armor. Choose **Settings → Aim → Visor layout → Horizontal** for a single row. The crosshair stays centered in either layout.

Red veins at the edge of the visor indicate damage. As your condition worsens, outside sounds become muffled and your heartbeat and breath become audible. Avoid damage for 3.6 seconds to start recovering 18.5 health per second. Getting hit resets the delay.

### Motion and combat

- The Reaper's running cycle follows distance travelled. The Warden plants its hooves by the same rule. A leg solver adapts both to slopes. Landings compress the body and disturb the wet deck. Short leaps follow a lower arc with clearance for the camera.
- The Seer rises and sinks with each wing stroke. Its spine and feet swing behind the body, and the eye never leaves its target. The Warden braces before the slam and before each shell. The gun slides back when it fires.
- The shotgun unlocks, opens, ejects the spent pair and seats new rounds. The plasma rifle alternates actuators and cools through moving vents. The arms react to the stock, breathing, footfalls, dashes and damage direction.
- The overhead inspection cranes reach a sequence of stops, move their hydraulic rods and sweep light across the steel. Pressure doors retract into wall pockets as you clear each arena.

### Controls

Open **Cinderfall-Bastion.html** directly in a current version of Chrome or Edge with hardware acceleration enabled. Use a keyboard and mouse. Click **Start run** to capture the pointer and activate audio. If a preview window blocks mouse capture, save the HTML and open it as a local file.

Every run draws its level: three stages of four to six rooms each, hung on each other door to door, some deeper and some higher than the last. They come from a stock of thirty-six, from a cramped store to a hall two storeys high. Each stage hides a wound, never in the room you arrive in or the next. Part of its guard waits on the way. Find its heart, tear it out, take one of the three organs it leaves behind and walk through the opening to the next stage. After three wounds the Warden waits in the yard.

When it falls, two ways stand open. The shutter in the west wall leads outside and ends the run with its score and time. The wound in the north leads back to the rooms in a new order, where creatures have a little more life, hit a little harder, wait a little less and now and then come one more at a time. Death ends the run.

Tables, beds, chairs and crates can be pushed. Racks, counters, lockers, benches, drums and stacks of crates give way to an explosion. A heavy thing in flight hurts and staggers creatures, never you.

Two creatures in each stage carry glowing glands. What they carry falls where they die: a small permanent gain to life, recovery, speed, fire rate, shells held or damage taken. These add up over the run and each has a ceiling. The Warden leaves two. The number is fixed, and the ordinary creatures that keep coming never carry any.

| Action | Input |
| --- | --- |
| Move | W A S D |
| Look and fire | Mouse and left button. Hold to keep firing. |
| Jump and double-jump | Space, then Space again in the air |
| Dash or air-dash | Shift or right mouse button |
| Equip the twin shotgun | 1 |
| Equip the plasma rifle | 2 |
| Swap weapons | Q or mouse wheel |
| Pause and release the pointer | Esc or P |
| Mute | M |
| Aim without pointer capture | Arrow keys or drag with the mouse |

On a phone or tablet the game starts with thumb controls and the Mobile preset. Hold the device sideways.

| Action | Touch |
| --- | --- |
| Move | Left thumb, anywhere on the left side |
| Look | Right thumb, anywhere on the right side |
| Fire | Hold the large button. Drag from it to keep aiming. |
| Jump, dash, swap weapon | Smaller buttons around it. Dragging from them also aims. |
| Ammo and dash charges | Rings around the fire and dash buttons |
| Pause | Top right corner |

Aim assist slows the view over a visible enemy and leans towards it while you fire or steer. Turn it off in Settings, Aim. On iPhone, use Share and Add to Home Screen to play without the browser bars. Add `?mobile` or `?desktop` to the address to force either mode.

Red pressure vessels stand in some of the rooms. Fire at one from a safe distance to catch nearby attackers in the explosion. Within 4.3 meters the blast can hurt you. A direct dash breaks the vessel while your dash protection is active. Enemy projectiles also detonate tanks.

## Reading the fight

- The two cyan bars indicate dash charges. The armor gauge has three segments. The ammo number switches between shells and plasma charge.
- Edge chevrons mark unseen threats. They brighten during attacks. A red arc points toward the source of incoming damage. Two upward chevrons above the crosshair warn of a ground attack at your feet. Jump, dash or leave the marked area.
- A white hit mark becomes amber on a critical hit and red on a kill. The shield on an enemy signals a frontal guard. Use plasma to interrupt that stance, then close for a shotgun blast while the chest is exposed.
- Shells are scarce. The rooms past the first hold one ammo orb each, and about one kill in three leaves another. Whoever is nearly out finds them more often. Within 6.6 metres, a visible orb flies toward you if you have room for shells or plasma. Each orb gives eight shells and refills plasma. Blue supplies restore 30 armor, up to 75. The rifle also recharges while holstered or when you release fire. Chain kills within 7.5 seconds to build score. The pause menu shows your score and time.

| Enemy | Veteran health | What to watch | Counter |
| --- | ---: | --- | --- |
| Reaper | 670 | Guard, charge, leap, double sweep, claw waves and two bursts of bone splinters | Step sideways for a vertical cut, jump over a horizontal cut and dash across a diagonal or jump over its low tip. Wait for the second swing before closing. |
| Seer | 480 | One great eye. Its beam opens beside you and closes in, or rakes a molten line across the deck. When it stops in the air and the light around the eye grows, a heavy beam is coming: it cuts a line straight at you and past you and, under a second later, the whole line bursts upward | Keep running the way you were going, or put machinery between you and the eye. Step sideways off the raked line and stay out of the hot metal. Strafe or dash off the glowing line, to either side. Backing away or jumping does not clear it. Its core is open while it charges. |
| Hound | 535 | Fast quadruped with a low charge, pounce and paired slashes | Wait for the pounce to commit, dash sideways and punish the landing. |
| Weaver | 755 | Eight-legged flanker that pounces, spits venom and guards up close | Sidestep the spit, stay out of the pools and use plasma to break its guard. |
| Warden | 3,000 iron, then 5,200 | Three shells in a fan, a coal that follows you, a stomp that tears the floor open in rays, charges, leaps, a slam and small Ravagers and Hounds called to his side. He follows no order. His armour comes off in three parts. When the last one goes he drops to his knees, and what gets up is faster and hits harder | Stand between two shells or between two rays. Shoot the coal down or lead it into a wall. Jump the wall of fire. Spend your shells while he is on his knees: he takes the most damage then, and more than before for the rest of the fight. |

Recruit, Veteran and Inferno change enemy health, speed and incoming damage, and how much health you have: 100, 90 and 80. Death starts a new run on a new map. Preferences persist when browser storage is available.

## First run

The opening screen builds materials, prepares the weapon rigs and warms up the renderer. High and Ultra also upload the different enemy mesh resolutions during loading. The build works offline. Use a current desktop browser with WebGL 2. The game contains gore, strong screen movement and bright flashes. Turn off lightning and motion blur in **Settings → Atmosphere** if preferred. Weapon flashes remain part of combat.

## Settings

Settings apply immediately. Press **P** to change them during a run. The footer lists the active renderer, sampling mode and actual internal resolution. Settings persist in local browser storage where available. A different browser profile or moving the file may give the game a new storage location.

| Preset | Render scale | Anti-aliasing | World shadows | Reflection | Fog | Rain | Particles |
| --- | --- | --- | --- | --- | --- | --- | --- |
| Mobile | About 1.8 pixels per point, adaptive | SMAA | 512 | Environment | Low | 30% | 30% |
| Low | 65%, adaptive | SMAA | 512 | Environment | Low | 30% | 30% |
| Medium | 85%, adaptive | Camera TAA | 1024 | Environment | Medium | 60% | 55% |
| High | 100%, adaptive | TAA + adaptive sharpening | 1024 | Screen space and environment | Medium | 80% | 75% |
| Ultra | 100% | Hybrid | 2048 | Screen space and environment | High | 100% | 100% |

- **Graphics** defaults to High and a 60 FPS cap on a 1080p display. The first run reads the name of the graphics chip. Graphics built into the processor start at Low, the stronger ones among them at Medium. Choose Display sync to remove the game cap. The browser still schedules presentation, so actual refresh depends on the monitor and system. The render scale adjusts each dimension from 50% to 100%. Very large displays start at a lower scale to limit GPU load. Internal targets are capped at 8.3 million pixels and 8192 on the longest side. The HUD is separate.
- **Adaptive resolution** lowers the render scale when the frame rate drops and raises it again when there is room. It is on in every preset except Ultra, and on a desktop it never goes below 60% of the chosen scale. **Model detail** at Reduced starts enemies and fittings one level lower and burns fewer lamps at once. Mobile and Low use it. A run saved under a preset name follows that preset when its values change. A custom mix stays as it was.
- **Hybrid** combines 4× MSAA and temporal reconstruction on supported hardware. The other choices are Off, SMAA, TAA, and MSAA 4×. The active readout shows sampling supported by the driver. Detail sharpening is independent. With adaptive resolution on, TAA leaves WebGPU for WebGL on its own when pictures start to come late, before the scale drops: with another program holding the graphics card, waiting for two devices costs more than it gives. For more headroom, turn off WebGPU motion vectors to use camera reprojection, then try Medium. The game keeps the chosen scale during combat.
- **Atmosphere** controls shadow size, contact shadows, wet reflections, fog, rain, embers, lightning, bloom and camera motion blur. Rain falls in the main foundry. The covered vaults have ash and a sound of their own. Presets leave the lightning preference and motion blur switch alone.
- **Audio** offers three independent levels. Adjusting a slider in the menu plays a brief sample. M toggles mute in combat.
- **Aim** controls sensitivity, vertical inversion, field of view, screen shake and visor layout. Set screen shake to 0 to keep the view still when you are hit. It goes up to 125%. The game requests raw movement when possible. It consumes each report once without multiplying by frame time. The filter checks both axes, discards recentering jumps and looks for a second report to confirm unusually fast swipes. An extreme isolated movement can be filtered even when intentional.
- **Reset all** restores the controls in the settings panel. Difficulty is selected separately at the main menu.

## Parallel development

Use [AGENTS.md](AGENTS.md) for the branch and worktree setup, [TASKS.md](TASKS.md) for current assignments and [ARCHITECTURE.md](ARCHITECTURE.md) for the engine and asset pipeline. The [Reaper contract](ASSET_CONTRACT.md) and [art instructions](CLAUDE.md) cover Blender export and validation. The [starter prompt](PROMPT_CLAUDE.md) is ready to share with Claude. These collaboration guides are in Brazilian Portuguese.

## Build from source

Install Node.js 24 and run `npm install --ignore-scripts --no-package-lock` once for Three.js r180. Run `npm run build` to produce the self-contained `outputs/Cinderfall-Bastion.html` for offline play. Run `npm run test:pages` to create a staging build in `work/site` and verify every asset against its source.

For integration, `npm run build:pages` generates the offline HTML, the Pages shell, a versioned engine script and six independently cached asset packs in `docs/assets/`. Commit the complete `docs/` release. Serve it over HTTP(S) using a browser with WebGL 2 and DecompressionStream. The static host needs no special headers. The loader fetches the packs in parallel, decompresses them with the browser's gzip stream and maps their aligned binary slices directly into typed arrays. Procedural sound and texture generators remain part of the engine. Old hash-named packs can remain available while previous HTML entries age out.


The separate offline source archive includes the game modules, all baked game data and Three.js r180 with its MIT license. Run `node build.cjs` inside the extracted source directory to create `outputs/Cinderfall-Bastion.html`. The build uses a recent Node.js installation and needs no package downloads. The builder links the engine and the game into one inline script. Opening the result directly avoids web server, import map and module resolution dependencies.

### Optional asset regeneration

Blender 5.3.1 generated the four editable scenes. Run these commands from a copy of the source folder to regenerate the scenes and their matching packed game files. They overwrite the generated data.

```sh
blender --background --factory-startup --python-exit-code 1 --python bastion.py -- --blend
blender --background --factory-startup --python-exit-code 1 --python bestiary.py
blender --background --factory-startup --python-exit-code 1 --python blight.py
blender --background --factory-startup --python-exit-code 1 --python vessel.py -- --blend
node build.cjs
```

The HTML builder reads the packed exports. To change procedural geometry, edit the Python generators and run the corresponding export before rebuilding. Saving a Blender scene by itself does not change the runtime geometry.

| Editable scene | Contents |
| --- | --- |
| Bastion.blend | Linked structural castings, galleries, access locks, furnace, machinery, towers, four inspection cameras, lights and deck layout |
| Bestiary.blend | Reaper, Seer and Warden with armatures, skin weights, three geometry levels and separate radiant tissue |
| Blight.blend | Organic growths, suspended chains, severed limbs and broken bones with distance meshes |
| vessel.blend | Pressure vessel with eleven fracture groups |

The central court measures 60 by 68 metres. The two 32 by 44 metre vaults connect through 16 metre transfer locks. The overall span is 156 metres. Each gallery rises 4.2 metres over three usable underpasses. The side platforms rise 3.45 metres.

Bastion exports 320 linked placements and 978,944 triangles across the architecture kit, including the additive detail layers. This is a scene inventory. The visible triangle count changes with position, visibility, effects, enemies and weapons. The renderer groups immutable instances by sector, casting and detail band. Distance checks with hysteresis suppress distant fasteners. Closed bulkheads hide the rooms and corridors beyond. The static Blender stage includes the walking surfaces and a reference pose for the furnace. The runtime builds the contact surfaces, working gates, moving cranes, flow shaders, decals and iris animation separately.

The Blender exports use 20, 18 and 31 bones for the Reaper, Seer and Warden. The game uses the 34-bone Reaper from `motion.js` with four weights per vertex and twelve clips. The Warden plays ten clips from the same file. See [animation notes](animation/README.md). Blender bakes local occlusion into the skin pigment. The runtime animates jaw movement, breath, strikes, stagger, exposed organs, claws, wings, grafts and constrained collapse. The three skin levels use 94,600, 24,300 and 7,500 triangles per character. The radiant organ mesh retains its geometry at all distances. Damage uses joint-following head and core spheres and a stack of body volumes. The hit silhouette is approximate.

The Hound and Weaver are built from joint-weighted muscle, tendon, chitin and organ surfaces in `beasts.js`. A shared bind-space shader reveals each enemy through a glowing fracture over 650 milliseconds. The Hound has 36,818 triangles up close and 5,210 at distance. The Weaver ranges from 34,162 to 5,634. Each species has three detail levels.

## Architecture

| File | Responsibility |
| --- | --- |
| game.js, screen.js, shell.html, settings.js, pointer.js | Browser input, menus, settings, overlay, status indicators and frame scheduling |
| battle.js, tactics.js | Substepped movement, cover and route selection, telegraphs, weapon hits, hazards, supplies, encounters, scoring and retries |
| collision.js, tether.js | Spatial grid, swept footprints, step and ceiling clearance, ray tests, hook anchoring, cable rendering and reel forces |
| terrain.js, foundry.js | Walkable decks, geometry batching, architecture, articulated cranes, reactor, ventilation machinery and animated molten metal |
| weapons.js, fiends.js, beasts.js | Generated meshes, bone weights, skinned enemy rigs, constrained ragdolls, inverse kinematics, spring recoil, mechanical reloads and shell ejection |
| bastion.py, bastion.js, architecture.js | Linked Blender stage, local occlusion, packed meshes, sector visibility, surface shaders and detail bands |
| run.js, gains.js | The order of a run and its two endings, the twelve upgrades and the small gains |
| maze.js, suites.js, furnish.js, masonry.js, coats.js, nest.js | The level a run draws from thirty-six rooms, what stands in them, the pillars, arches, paving and ceilings they are built of, the plaster and tiles broken off real bricks, and the nests of the weavers. `node build.cjs --atlas` builds the nine fixed rooms of atlas.js that came before, to compare |
| rooms.js, dressing.js, props.js, stock/, bounce.js, loose.js | What stands in each room, its surfaces, the light it throws back and the things that can be knocked about. Origin of the pieces in [stock/README.md](stock/README.md) |
| heart.js, organs.js, passage.js, signs.js, blood.js, scrap.js | The heart and its tearing, the organ of each upgrade, the glands of the carriers, the plates the Warden loses, the opening between rooms, the icons and the blood on the floor |
| bestiary.py, bestiary.js, motion.js, reaper.js, fiends.js | Blender body generation, compact geometry, rigs, deformation and reactive wounds |
| blight.py, blight.js, storm.js | Environmental damage, instanced precipitation, splash crowns, ripples, lightning and ash |
| webgpu-visibility.js, clarity.js, temporal-gl.js, smaa.js | Multisampled visibility, motion, temporal reconstruction and contrast-adaptive sharpening |
| graphics.js, prepass.js, compression.js | Texture synthesis, PBR materials and environment, shadow maps, GLSL lighting passes, deck reflections, atmospheric scattering, bloom and tone mapping |
| seer.js, stare.js | Flight and aim of the Seer, then the beam and the molten seam it cuts |
| rift.js | The curtain that bursts from the line cut by the heavy beam |
| breach.js | The wound in the air that enemies walk out of, and its timing |
| impact.js | How the view shakes and lurches under blows, near and received |
| quills.js | Bone splinters in flight and lodged in walls |
| upheaval.js | Deck plates that break loose and settle back, and the thorns that grow through them |
| effects.js, equipment.js, sound.js | Pooled impact geometry, blood, fire wave, embers, projectiles, stains, pickups, Web Audio synthesis, spatial panning and room response |
| vessel.py, vessel.json, breakage.js | Fractured pressure-vessel mesh, instance batches, ray contacts, detonation, loose shards, rubble and flesh |

Three.js shades the arena and the viewmodel with WebGL 2. The renderer requests 4x MSAA on the color targets only for Hybrid and MSAA modes. Mipmapped PBR textures use up to 16x anisotropy, with separate sampling bias for base color, normals and material response. Cutout materials use alpha-to-coverage on multisampled targets. The ceiling lamps of the rooms look for what stands in the way before they filter, so their shadows are sharp at the foot of a thing and wide far from it. Ambient occlusion is computed at half size from depth and applied to everything that does not glow. The arena uses one texel-stabilized PCF shadow map at 512, 1024 or 2048 pixels and adds a separate 1024 map for gun self-shadows only on the highest shadow setting. Sector culling skips sealed rooms. The camera transform is shared across immutable batches. Steel roughness and metallic response share mipmapped BC1 blocks on supported drivers. Uncompressed fallback textures retain the same channels. The custom SMAA path uses luminance edge detection, line-end searches, analytical coverage estimates and a neighborhood blend.

On WebGPU, a geometry pass with one sample for TAA or four for supported Hybrid mode uses the current and previous transforms of rigid, instanced and skinned geometry. It writes motion and signed depth, with a separate depth range for the weapon. Both cameras use a 16-step Halton sequence. After tone mapping, the GPU copies the shaded frame into the temporal pass. WGSL reconstructs history with a compact Catmull-Rom filter, clips color against a 3 by 3 YCoCg neighborhood, and reduces feedback during disocclusion, rapid turns, dashes and flashes. A separate contrast-adaptive sharpening pass presents the result. The HUD never enters the history buffer.

On desktops the large solid shapes and the weapon are first drawn to depth alone, so the lit shader runs once per pixel instead of once per layer. `prepass.js` holds that pass. Three.js opens each group and the remaining shapes go straight to the driver. Lamps are skipped inside the shader on faces that look away from them. The CPU generates a 1,024 by 1,024 material field and a 64-cubed volume for ray-marched smoke at startup, the same on every machine. Shaders of the chambers are handed to the driver while the weapons and enemies are still being built. Without WebGPU, GLSL derives temporal motion from depth and the previous camera transforms. Transparent effects can still shimmer. Screen-space reflections cannot show every offscreen surface.

Enemy limbs use blended skin weights and joint constraints. Death motion uses a local contact plane and a finite number of collision samples. Small horns, fingers or flying fragments can occasionally intersect nearby surfaces. The floor treatment and metal reflections are approximations. This is an original browser production with a stylized visual treatment. All artwork and sound effects are generated by the project. Three.js and its included rounded-box utility provide engine code.

## Sound

Two synthesis workers prepare about 500 clips, half each. Machines with few cores use one. Each species has its own throat and three to six takes for each cue: arrival, breathing, footfalls, preparation, attack, pain, stagger, death and guard. Eight attacks have accents at both windup and release. Shots, impacts, footsteps, explosions, gates and machinery have takes of their own. The mixer draws every one of them from a shuffled bag and varies pitch and level, and the order differs each time the game is opened. Phones keep at most three takes. A local fallback prepares the same sounds when a worker is unavailable.

A creature does not cry through every move. The gesture always warns of an attack. The throat joins in on heavy attacks and now and then on the rest, one creature at a time, with a silence of no fixed length after each cry. The yard makes way before a heavy blow and as a wound opens. When nothing hunts the marine there is silence, and now and then metal creaks, something is dragged, or someone cries out far away. Every half a minute to a minute of quiet brings something closer: steps that follow and stop when the marine turns round, a breath on the neck, a run through the ducts, a whisper, a blow against a bulkhead. In a closed room something may also walk on the floor above, and stop there. None of them starts in view and none plays during a fight. On the way to the next room, what waits there is heard first. They follow the ambient level. The menu has a line of its own that plays while the game is paused. Head-relative ear delays, high-frequency absorption, distance-dependent reverb sends and portal and cover occlusion follow the listener and active creatures.

Stereo playback is recommended. The browser activates audio on Start run. Weapon movement, mechanical clicks, ejected brass, footsteps, vocalizations and machinery use synthesized buffers. The mixer tracks moving sources and crossfades between two generated room responses near the tunnels. Nothing in the foundry runs any more, and silence is the rule: only the still air of a closed volume, without hiss or wind. Once or twice a minute at most something breaks it, far away and softly: steel that leans under its load, a door on another floor, a building that settles, an extractor that turns a few times. All of it stays under the quietest thing worth hearing, and steps back further while something hunts or a heart is near. `HUMS` in `atlas.js` places the fires in the yard. Wind-driven rain and delayed thunder share the weather bus. The rain follows the way on foot to the open sky, `plan.sky`: a wash of it just inside the door, less with every metre, and nothing deep inside. Master, combat and ambient levels use short gain ramps to suppress clicks.

## Test tools

Optional browser tests require Playwright and locally installed Chrome. They are not used by the game. After building, run `node qa.cjs live 1440 810` for an input and rendering check or `node qa.cjs cpu 1280 720` for the CPU path. Run `node qa.cjs sim 1920 1080` for an instrumented campaign and two real-time frame-time samples. One sample keeps the player still as enemies close in. The second uses strafing, jumping and automatic fire. The accelerated wave simulation is excluded from the measurements. The campaign simulation uses automated aiming, evasion, normal damage and movement through the passages. Use SIM_SEED for a different simulation seed. A different encounter can defeat the test player. Use `node qa.cjs preview` to simulate a preview without import maps or ES modules. The test logs progress and captures frames under `work/`. The instrumented copy is separate from the release HTML. Set QA_BROWSER to msedge to run the same test in Edge.

Run `node impact-test.cjs` to check first-shot damage, recoil, ragdoll transforms, vessel fragmentation, reset, dash protection and pickup values. Run `node audio-test.cjs` for a 21-second offline stereo mix in `work/foley.wav` with direction and low-frequency checks. These optional scripts require Playwright to be resolvable by Node.


Run `node aa-test.cjs default noaa cpu` for deterministic camera positions, metal grating, small pans, fast turns, firing, recoil and recovery. Set AA_WIDTH to 1920 for a 1080p run. The script records browser screenshots and JSON with region luminance changes and edge contrast. Ash, lights and other animation contribute to these changes. The control disables the new temporal, multisample and sharpening stages. Rain, grading and lighting remain active. Run `node qa.cjs simFast 1920 1080` to compare the same campaign with **WebGPU motion vectors** switched off in Settings.

### Reproducible checks

| Command | Check |
| --- | --- |
| `npm test` | No browser required. Build and exercise the linked modules, collision sweeps, grappling, health, pickups, whole runs on four drawn maps played by a robot, rig LODs, audio samples and pointer filtering. This does not measure rendering performance. |
| `node tools/arcade-view.cjs` | One wound from door to door in Chrome, with pictures in `work/view`. Add `--gpu` to use the graphics card. |
| `node motion-test.cjs` | 1080p Ultra checks of weapon timing, foot spray, camera clearance, attacks, gates and crane movement |
| `node bastion-test.cjs` | Gallery and lock traversal, viewpoints, attack selection, hazard timing, line of sight, routing and stagger |
| `node enemy-audio-test.cjs` | 33-second offline stereo render, clip variety, panning, occlusion and gain. Add `--fallback` to disable the background worker. |
| `node touch-test.cjs` | No browser required. Thumb stick, multi-touch, aim assist, adaptive resolution and packed batches |
| `node pointer-test.cjs --browser` | Synthetic input rates, browser pointer capture, warp rejection and fallback behavior |
| `node options-test.cjs` | All graphics and audio controls, presets, filter switching, mouse counts, 30 FPS cap, local storage and reset |
| `node bestiary-test.cjs` | All five enemy rigs, near and distant meshes, attack poses, finite bone transforms and lightning |
| `node profile.cjs Bastion` | Uncapped 1080p CPU submission and, if available, WebGL disjoint timer queries for the color passes. The WebGL timer excludes WebGPU work. |
| `node tools/startup.cjs work/site` | Run after `npm run test:pages`. A loopback server measures two consecutive loads, network bytes and post-GC JavaScript heap and backing storage. These values exclude VRAM. |
| `node stress.cjs high` | Measure the default 1080p profile in the Warden encounter. Use a second argument to select a saved `outputs/Cinderfall-<tag>.html` for comparison. |
| `node stress.cjs ultra` | One real-time Warden encounter at 1920 by 1080 with a 60 FPS cap, then another with display sync. The harness grants damage protection and scripts combat inputs. It excludes warm-up and reports frame percentiles, longest frame and frames over 25 ms. Set STRESS_RUNS to repeat the capped sample. |
| `node qa.cjs simUncapped 1920 1080` | Full accelerated campaign verification, then two display-synced real-time samples |

`motion-test`, `bastion-test`, `bestiary-test`, `options-test`, `profile`, `stress` and `qa` were written for the fixed map of 0.1 and have not been adapted to 0.2.

All benchmarks measure browser animation timing. System load, power settings, refresh rate and shader compilation can affect results. Hardware tests do not guarantee a fixed frame rate on another PC.
