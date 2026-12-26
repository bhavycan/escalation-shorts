#!/usr/bin/env python3
"""script.json -> build/voice.wav + build/words.json (word times for captions and shot cues)."""
import json, os, re, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf

proj = Path(sys.argv[1]).resolve(); (proj/'build').mkdir(exist_ok=True)
H = Path(os.environ.get('ESC_HOME', Path.home()/'.cache/escalation-shorts'))
S = json.loads((proj/'script.json').read_text())
voice, speed = S.get('voice', 'am_michael'), S.get('speed', 1.15)
hi = {re.sub(r'[^a-z0-9$]', '', w.lower()) for w in S.get('highlight', [])}

def trim(a, sr, th=0.012):
    idx = np.where(np.abs(a) > th)[0]
    return a if not len(idx) else a[max(0, idx[0]-int(.01*sr)): idx[-1]+int(.04*sr)]

engine = S.get('engine', 'kokoro')
audio, words, lines, t, sr = [], [], [], 0.0, 24000
def add(w, line, a, b):
    show = re.sub(r'^[^\w$]+|[^\w%!?\']+$', '', w)
    if show: words.append(dict(w=show, show=show[0].upper()+show[1:], line=line['id'], t0=round(a, 3), t1=round(b, 3), hi=re.sub(r'[^a-z0-9$]', '', show.lower()) in hi))

if engine == 'chatterbox':       # expressive; synthesis and word alignment happen in voice_chatterbox.py
    py = H/'cbenv/bin/python'
    if not py.exists(): sys.exit('Chatterbox is not installed: run  bash scripts/setup.sh chatterbox')
    subprocess.run([str(py), str(Path(__file__).with_name('voice_chatterbox.py')), str(proj)], check=True, env={'HF_HOME': str(H/'hf'), **os.environ})
    d = proj/'build/chatterbox'; speed = S.get('speed', 1.0)   # already talks quickly
    for line, tag in zip(S['lines'], json.loads((d/'lines.json').read_text())):
        T = json.loads((d/f'{tag}.json').read_text())['times']; lines.append(dict(id=line['id'], t0=round(t, 3), mood=line.get('mood')))
        # faster without raising the pitch, every line at the same loudness
        raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', str(d/f'{tag}.wav'), '-af', f'atempo={speed}', '-ar', str(sr), '-ac', '1', '-f', 'f32le', '-'], capture_output=True, check=True).stdout
        x = np.frombuffer(raw, np.float32).copy(); x *= .1/np.sqrt(np.mean(x[np.abs(x) > .01]**2)); x = np.clip(x, -.95, .95)
        toks = line['text'].split()
        for n, (w, (p, q)) in enumerate(zip(toks, T)):   # a caption stays until the next word starts
            q = T[n+1][0] if n+1 < len(T) and T[n+1][0]-q < .25 else q
            add(w, line, t+p/speed, t+max(q, p+.08)/speed)
        n = int((.14+line.get('pause', 0))*sr); audio += [x, np.zeros(n, np.float32)]; t += (len(x)+n)/sr
elif engine == 'kokoro':
    from kokoro_onnx import Kokoro
    k = Kokoro(str(H/'model/kokoro-v1.0.int8.onnx'), str(H/'model/voices-v1.0.bin'))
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
                add(w, line, c, c+d)
                c += d
            gap = .16 if phrase[-1] in '.!?"' else .05
            audio += [a, np.zeros(int(gap*sr), a.dtype)]; t += dur + int(gap*sr)/sr
        pause = line.get('pause', 0)
        if pause: audio.append(np.zeros(int(pause*sr), np.float32)); t += int(pause*sr)/sr

else: sys.exit(f'unknown engine "{engine}": use kokoro or chatterbox')

sf.write(proj/'build/voice.wav', np.concatenate(audio), sr)
(proj/'build/words.json').write_text(json.dumps(dict(duration=round(t, 3), words=words, lines=lines), indent=1))
print(f'{len(words)} words, {t:.1f}s, {len(words)/t:.2f} words/s')
