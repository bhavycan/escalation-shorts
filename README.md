# escalation-shorts

A Claude skill that makes vertical 3D-cartoon "engineering escalation" shorts: you build something silly, it fails, each fix
teaches one real engineering idea, and it grows until it is absurd. It writes the story, voices it, scores it, and renders an MP4.

![Frames from the built-in bridge example](docs/example.jpg)

## What it does
- **3D scenes** in three.js with procedural textures, normal maps, soft shadows, subsurface scattering, reflections, caustics, volumetric fog and motion blur. No GPU needed.
- **Music** composed to the story and played with recorded orchestra samples.
- **Narration** with an offline voice (Kokoro), one-word captions, callouts and sound effects.

![The same shots before and after the lighting effects](docs/effects.jpg)

## Install
Put this folder in your Claude skills folder (for Claude Code: `~/.claude/skills/escalation-shorts`), then ask for something like
"make a video of how the Eiffel Tower was built".

## Use it by hand
Needs Python 3, Node/npm and ffmpeg.
```bash
export ESC_HOME=~/.cache/escalation-shorts
bash scripts/setup.sh                       # once; downloads a ~120 MB voice model
cp -r assets/example my-video
python3 scripts/tts.py my-video             # voice
python3 scripts/render.py my-video --sheet  # one preview frame per shot
python3 scripts/render.py my-video          # full render (--resume to continue)
python3 scripts/mix.py my-video             # music + effects -> my-video/build/final.mp4
```
On 2 CPU cores a 30-second film takes about 25-30 minutes and a 2-minute film about 90-120.

## Guides
[Story format](references/format.md) · [Writing scenes](references/engine.md) · [Music](references/music.md)

## Credits
Instrument samples: [VSCO 2 Community Edition](https://github.com/sgossner/VSCO-2-CE) (CC0). Rendering: [three.js](https://threejs.org).
Voice: [kokoro-onnx](https://github.com/thewh1teagle/kokoro-onnx). Fonts: Fredoka and Archivo Black.
