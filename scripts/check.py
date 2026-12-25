#!/usr/bin/env python3
"""Compare a project's timeline with the measured format."""
import json, sys, statistics as st
from pathlib import Path
b = Path(sys.argv[1])/'build'
T = json.loads((b/'timeline.json').read_text()); W = json.loads((b/'words.json').read_text())
L = [s['t1']-s['t0'] for s in T['shots']]
wps = len(W['words'])/W['duration']
print(f"duration {T['duration']:.1f}s | {len(L)} shots, median {st.median(L):.2f}s (target ~0.9) | {wps:.2f} words/s (target 3.0-3.5) | 1 callout per {T['duration']/max(1,len(T['callouts'])):.1f}s (target 3-5)")
for s in T['shots']:
    d = s['t1']-s['t0']
    if d > 2.0: print(f"  long shot {s['i']} ({s['cue']}): {d:.1f}s -> split it or add a second angle")
    if d < 0.35: print(f"  flash shot {s['i']} ({s['cue']}): {d:.2f}s -> too short to read")
