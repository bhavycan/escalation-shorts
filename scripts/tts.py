#!/usr/bin/env python3
"""script.json -> build/voice.wav + build/words.json (word times for captions and shot cues)."""
import json, os, re, sys
from pathlib import Path
import numpy as np, soundfile as sf
from kokoro_onnx import Kokoro

proj = Path(sys.argv[1]).resolve(); (proj/'build').mkdir(exist_ok=True)
H = Path(os.environ.get('ESC_HOME', Path.home()/'.cache/escalation-shorts'))
k = Kokoro(str(H/'model/kokoro-v1.0.int8.onnx'), str(H/'model/voices-v1.0.bin'))
S = json.loads((proj/'script.json').read_text())
voice, speed = S.get('voice', 'am_michael'), S.get('speed', 1.15)
hi = {re.sub(r'[^a-z0-9$]', '', w.lower()) for w in S.get('highlight', [])}

def trim(a, sr, th=0.012):
    idx = np.where(np.abs(a) > th)[0]
    return a if not len(idx) else a[max(0, idx[0]-int(.01*sr)): idx[-1]+int(.04*sr)]

audio, words, lines, t, sr = [], [], [], 0.0, 24000
for line in S['lines']:
    lines.append(dict(id=line['id'], t0=round(t, 3), mood=line.get('mood')))
    # synthesize phrase by phrase: short phrases keep the estimated word times tight
    for phrase in re.findall(r'[^,.!?;:]+[,.!?;:]*["\']?', line['text']):
        phrase = phrase.strip()
        if not phrase: continue
        a, sr = k.create(phrase, voice=voice, speed=speed, lang='en-us')
        a = trim(a, sr); dur = len(a)/sr
        toks = phrase.split()
        weight = [len(k.tokenizer.phonemize(re.sub(r'[^\w$\' ]', '', w) or w, 'en-us')) + 1.0 for w in toks]
        c = t
        for w, wt in zip(toks, weight):
            d = dur*wt/sum(weight)
            show = re.sub(r'^[^\w$]+|[^\w%!?\']+$', '', w)
            if show:
                words.append(dict(w=show, show=show[0].upper()+show[1:], line=line['id'], t0=round(c, 3), t1=round(c+d, 3),
                                  hi=re.sub(r'[^a-z0-9$]', '', show.lower()) in hi))
            c += d
        gap = .16 if phrase[-1] in '.!?"' else .05
        audio += [a, np.zeros(int(gap*sr), a.dtype)]; t += dur + int(gap*sr)/sr
    pause = line.get('pause', 0)
    if pause: audio.append(np.zeros(int(pause*sr), np.float32)); t += int(pause*sr)/sr

sf.write(proj/'build/voice.wav', np.concatenate(audio), sr)
(proj/'build/words.json').write_text(json.dumps(dict(duration=round(t, 3), words=words, lines=lines), indent=1))
print(f'{len(words)} words, {t:.1f}s, {len(words)/t:.2f} words/s')
