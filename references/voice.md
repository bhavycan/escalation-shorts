# Narrator voices

Pick with `"engine"` in script.json. Changing the voice moves every shot time, so choose before rendering.

| | `kokoro` (default) | `chatterbox` |
|---|---|---|
| Sound | clear, steady | more expressive: about 16 semitones of pitch swing against 10 |
| Install | `setup.sh` (120 MB) | `setup.sh chatterbox` (about 10 GB; needs pypi.org and huggingface.co) |
| Speed on 2 CPU cores | seconds | about 6 minutes for a 1 minute script |
| Voices | many, set `"voice"` | one built in, or any voice from a sample |
| Word times | estimated from phonemes | measured by a speech recogniser, typically within 0.03 s |
| Licence | Apache 2.0 | MIT; output carries an inaudible AI watermark |

## Chatterbox settings (script.json)
```json
{"engine":"chatterbox", "exaggeration":0.6, "cfg":0.4, "speed":1.0, "voice_sample":"my_voice.wav",
 "lines":[{"id":"oil","mood":"tension","text":"...","exaggeration":0.9}]}
```
- `exaggeration` 0.3 calm, 0.6 lively, 0.9 dramatic; high values also talk faster. Can be set per line: raise it on failures and disasters.
- `cfg` 0.3-0.5. Lower is slower and looser.
- `speed` 1.0 already gives about 3.6 words/s. Going over 1.1 sounds rushed.
- `take`: 1, 2, 3 on a line gives a different reading of just that line. Finished lines are cached.
- `voice_sample`: 10 seconds or more of one clean voice, no music. Use it only for the user's own voice or one they say they have
  permission to use; never a celebrity, a creator or anyone else who has not agreed.
- Write numbers as words ("eighty percent"). A line marked CHECK was misheard: reword it or try another `take`.

If the install fails because a site is blocked, ask the user to allow `huggingface.co`, `*.huggingface.co` and `*.hf.co`, or use Kokoro.
