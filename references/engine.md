# Writing script.json and story.js

## script.json
`{"voice":"am_michael","speed":1.15,"highlight":["snaps"],"lines":[{"id":"hook","mood":"sneaky","text":"...","pause":0.2}]}`
`mood` picks the music from that line until it changes: sneaky (setup), fail (the band tumbles, sad trombone), build (a fix),
tension (a new problem), triumph, twist (the antagonist). A closing two-note button is added automatically. Music notes:
`references/music.md`.
Words in `highlight` show yellow. `pause` is extra silence after a line (for a gag to land). Write numbers as
words ("eight hundred stairs") and put digits in the callout.

## story.js
`export default {meta:{width:720,height:1280,fps:30}, seed:1, tail:.9, shots:[...]}`. `meta.samples` (default 8) is
the number of sub-frames averaged per frame: 4 for quick drafts, 8 for delivery. Import helpers with
`import {THREE, mat, surfaces, lerp, ease, back, clamp, blob} from 'engine'`.

Shot fields:

| Field | Meaning |
|---|---|
| `cue` | start: `'line'`, `'line:word'`, `'line:word#2'`, optional `+0.2`. Shots must be in spoken order |
| `cam`, `to` | `[position, lookAt]` at start and end. Without `to` it pushes in 10% |
| `fov`, `roll`, `linear` | vertical field of view (default 42), tilt in radians, constant-speed move |
| `shake` | `[seconds after shot start, strength]`, e.g. `[.35,.22]` |
| `callout` | `{text, color:'red'/'yellow', cue, dur, y}` or a list |
| `sfx` | `[[name, seconds-into-shot or cue]]`: pop whoosh boing crash snap splash ding sparkle honk fall clang ratchet drill saw steam beep crowd firework stamp. Pick the sound of the thing on screen; do not put `boing` on everything |
| `grade` | `{exposure:1.18, sat:1.1}` to lift or calm one shot |
| `scene(W, at)` | build the set, return `(t, p, T) => {}` (t: seconds into shot, p: 0..1). `at(cue)` gives a time |

`pop` for callouts and a soft whoosh when the mood changes are added automatically.

## Surfaces: nothing should look like flat plastic
Every colour can be given a material. Do this first, right after the colour constants:
```js
const IRON=0x8d5a40, STONE=0xc4bba9;
surfaces({[IRON]:'iron', [STONE]:'stone', 0x7a5230:'wood'});
```
or per part: `mat(0xb0654c,{tex:'brick', texScale:1.5, bump:1, axis:'y'})`. `axis` is the direction the grain runs.
Available: soft (default) plaster iron steel stone rock brick concrete slate tile wood planks bark grass leaf gravel
dirt cloth knit skin hair water paper. `tex:null` is bare (glass, eyes, lights). Lights: `mat(c,{emissive:c,emissiveIntensity:1.5})` glows.
Use at least three different surfaces in any wide shot, and put small parts (rivets, sills, seams, handles) on close-ups.

## Light and surface effects
| Effect | How it works here | What you do |
|---|---|---|
| Procedural noise, normal mapping, roughness map | every surface has colour, height, gloss and a true normal map made from noise | choose a surface; `bump` and `texScale` adjust it |
| Ambient occlusion, soft sun shadow | sky and sun are moved a little in each sub-frame, so contact areas darken for real | nothing |
| Subsurface scattering | light wraps and reddens in skin, glows green in leaves and grass | automatic; `sss:[r,g,b]` 0..0.6 on any `mat` (wax, jelly, fruit) |
| Fresnel rim light | edges catch the sky colour, only where some light falls | automatic; `rim:0..1` on any `mat` |
| Planar reflection | the scene is drawn again from under one horizontal plane | `W.water([w,d],pos,{color})`; polished floor: `room({shine:.4})`; or `W.mirror(y)` plus `mat(c,{tex:'steel',reflect:.5})`. One plane per shot |
| Water caustics | moving light net under the surface and faintly on things just above it | comes with `W.water`; for a cut-away: `W.caustics({y,x:[..],z:[..],depth,strength})` |
| Volumetric fog | light beams through haze, tested against the sun's shadow | a trace is automatic outdoors; `W.fog({density,height,color,shafts})` after `sky()`; `W.fog(null)` removes it |
| Emissive bloom, ACES filmic tone mapping | bright things glow, highlights roll off like film | `emissiveIntensity` 1.5-4; `grade` per shot |

For visible beams: sun low and from the side (`lights([-7,8,-2])`), something slatted or with openings in front of it, a dark
background, density .015-.02 indoors or in close shots, .003-.006 for wide shots of something big (haze adds up with distance), `shafts` 1-3. Keep them for one or two special moments; haze in every shot looks washed out.
Switch any off for a whole film with `meta.fx:{fog:0, mirror:0, caustics:0, rim:0}`. Reflection costs most, and only in shots that have a mirror plane.

## World (W)
- Sets: `outdoors({houses,ground})`, `room({wall,floor,wallTex,floorTex,shine})`, `sky(top,horizon,{cover})`, `lights(sunDirection)`,
  `lawn(size,pos,{tufts,clear})`, `hills()`, `house()`, `tree()`, `bush()`, `fence(x0,x1,z)`. The sky colour sets the
  mood by itself: dark = night light, grey = storm light. Shadows follow the camera; do not touch shadow settings.
- Parts: `box(size,color,pos,parent,radius)`, `wood(size,pos,parent,color)`, `cyl(r0,r1,h,color,pos,parent)`, `ball()`,
  `lathe([[radius,height],...],color,pos)` for turned shapes (columns, pots, hats), `rod(a,b,r,color)` for cables,
  `girders([[from,to,halfWidth],...],color)` for steelwork (thousands of beams at once; `.upTo(height)` grows it),
  `blob(seed)` geometry for rocks, foliage, smoke, `group(pos)`, `mesh(geometry,material,pos)`, `sign(text,pos)`
- `props(key,(w,g)=>{...},pos,rot,scale)`: draw a detailed prop once from many parts (use radius 0 boxes) and repeat it
  cheaply. Use it for buildings, vehicles, lamp posts. No signs and nothing that moves inside.
- Actors: `person({shirt,pants,skin,hair,hairStyle,outfit,cap,hat,moustache,accent,shoes,pos})`.
  outfit: hoodie vest coat suit uniform. hairStyle: short curls spikes bald. cap: flat beanie bowler kepi helmet (`hat` = its colour).
  Returns `{root, body, head, arms, elbows, hands, legs, knees, face(kind), pose(name,t)}`. Attach tools to `hands[1]`.
  Faces: neutral (blinks) happy shock angry dizzy. Poses: idle walk wave cheer panic sit fall point work. Call `pose`
  every frame in the update function. `goose()` is an example animal; build a new creature from `ball`, `cyl`, `lathe`.
- Effects: `burst(kind,pos,{t0,n,spread})`, kinds dust debris sparkle confetti splash money.

Units: a person is about 2.4 tall. At camera distance d the frame is roughly 0.43 d wide and 0.77 d tall (fov 42).
Each shot builds a fresh scene and everything is a function of t, so never accumulate state between frames.
If something is missing (a crowd, a skyscraper, x-ray ground), write it as a function in `story.js`.
