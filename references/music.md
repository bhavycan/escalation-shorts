# The score

`scripts/music.py` plays written themes with real recorded instruments (`assets/orchestra`, 8 MB, condensed from
VSCO 2 Community Edition, CC0: free to use, also commercially, no credit required).

Why it is built this way: a general-MIDI soundfont sounds like a cheap keyboard, and randomly generated melodies sound
aimless however much they vary. What works is a few real tunes, developed:

- **One harmonic family.** Sneaky, tension and twist sit in D minor, the work song in F major, the triumph in A major, so any
  mood can follow any other.
- **The work song continues.** Each `build` section picks up at the bar where the last one stopped, with new lead instruments and
  one more layer (shaker, log drum, anvil, snare, strings). After 16 bars it returns a tone higher.
- **Sections land on the story.** Tempo is bent by a few percent per section so a downbeat falls on the first word.
- **Tension climbs** a semitone each time it returns and ends in a drum roll into the fix.
- **Under the voice.** About 14.5 dB below the narrator, dipping most between 350 Hz and 3.2 kHz where speech lives.

Change it: melodies are plain text (`SNEAK`, `SONG`, `MARCH`, notes as `C5:.5`, four beats per bar) with a chord per bar; write
new ones to suit the topic rather than reusing these for every film. `"bpm"` in script.json changes the pace. Instruments are the
keys of `assets/orchestra/index.json`; levels, seating and reverb are in `MIX`. `mix.py PROJECT --audio` makes only the sound.
Check a new tune for long notes a semitone apart, and keep it inside the instruments' ranges.

A track the user supplies as `PROJECT/music.mp3` replaces the score. If they want a famous song, they must supply it.
