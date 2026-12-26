---
name: escalation-shorts
description: Make a vertical 3D-cartoon "engineering escalation" short (You build a treehouse... it snaps... so you add... now it's a skyscraper), with a narrator, one-word-at-a-time captions, big pop-up callouts, fast cuts, sound effects and music, rendered to MP4 with textured, softly lit three.js scenes, a recorded-orchestra score and an offline voice. Use whenever the user wants this kind of Short/Reel/TikTok, says "make a video like the treehouse one", "escalation video", "you build X video", "3D explainer short with a funny character", or gives a topic and wants it explained as a fast comedic cartoon.
---

# Escalation shorts

A second-person story where a silly first attempt at building something fails, each fix teaches one real
engineering idea and creates the next problem, the thing grows absurdly large, and an unexpected claimant
takes it all away. The comedy keeps people watching; the engineering is why they share it.

Read `references/format.md` (measured pacing and beat sheet) before writing the script, and
`references/engine.md` before writing `story.js`.

## Workflow

1. **Setup, once per machine:** `bash scripts/setup.sh` (Python, Node, ffmpeg; downloads a ~120 MB voice model
   from GitHub).
2. **Topic and facts.** Pick the humble start and the absurd end. List the real failure and fix at each step and
   check anything you are unsure of; a wrong engineering claim spoils the whole video.
3. **Invent the cast.** A new named victim with their own colours and one recognisable accessory, and a new
   twist character. Do not reuse characters, names or lines from someone else's videos; the format is free to
   use, their creations are not.
4. **Write `script.json`** (see `assets/example/`), giving lines a `mood` so the score follows the story
   (`references/music.md`). Then `python3 scripts/tts.py PROJECT`; it prints length and
   words per second. Two voices: Kokoro (default, fast) or the more expressive Chatterbox (`"engine":"chatterbox"`), see
   `references/voice.md`. Fix the script now, because every shot time hangs off it.
5. **Write `story.js`:** one shot per caption beat, cued to spoken words (`'snap:snaps'`). Build the sets as
   functions with options, so the same place can appear intact, broken and upgraded. Give every colour a surface
   (`surfaces({...})`) before anything else, and plan where water, a polished floor or light beams can shine: flat plastic colour is the first thing viewers complain about.
6. **Look before rendering:** `python3 scripts/render.py PROJECT --sheet` shows one frame per shot (about 3 s
   each). Also open two or three `build/still_*.jpg` at full size. Check every frame for: subject in view (portrait is narrow, about 24 degrees wide), callout not on a face,
   caption not on a face, the thing the narrator is naming actually visible, no large
   untextured area. Fix and repeat.
7. **Render and mix:** `python3 scripts/render.py PROJECT` then `python3 scripts/mix.py PROJECT` gives
   `PROJECT/build/final.mp4`. `python3 scripts/check.py PROJECT` compares pacing with the targets.
8. **Change one shot** with `render.py PROJECT --only 7`, then `mix.py` again. After editing the script, rerun
   `tts.py` and do a full render, since all shot times move.

Start a new project by copying `assets/example/` (a complete 29 s bridge story).

## Cost

On 2 CPU cores with no GPU a frame takes about 1.5-2 s with both cores busy (`--jobs` defaults to one worker per core), so a
30 s film is about 25-30 minutes and a 2 minute film about 90-120. Run it in the background, tell the user, and use `--resume` after any
interruption. `meta.samples: 4` halves the time for a draft. On a machine with a GPU, `ESC_GPU=1` skips the software
renderer (not yet tested). Blender's own engines were measured at 12-14 s a frame on the same machine, which is why this renderer exists.

## Limits

The look is close to a simple Blender render but without bounced light between coloured surfaces, and characters are jointed toys, not
rigged skins. With the Kokoro voice, word times are estimated from phoneme lengths, so a caption can be off by about a
tenth of a second; Chatterbox word times are measured. You cannot hear the result: measure it, and say so.
