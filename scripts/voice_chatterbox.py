"""Chatterbox voice, run by tts.py inside its own environment ($ESC_HOME/cbenv). One wav + word times per script line.
Every line is synthesized whole (better acting), then a speech recogniser finds where each word really is and checks that
the words were said; a bad take is retried with another seed. Finished lines are cached, so an edit only redoes that line."""
import difflib, hashlib, json, os, re, sys, time, warnings
from pathlib import Path
warnings.filterwarnings('ignore'); os.environ.update(TQDM_DISABLE='1', HF_HUB_DISABLE_PROGRESS_BARS='1')
import numpy as np, soundfile as sf, torch, torchaudio.functional as AF
import logging; logging.disable(logging.WARNING)

proj = Path(sys.argv[1]); S = json.loads((proj/'script.json').read_text()); out = proj/'build/chatterbox'; out.mkdir(parents=True, exist_ok=True)
dev = 'cuda' if torch.cuda.is_available() else 'cpu'; torch.set_num_threads(os.cpu_count() or 1)
ref = S.get('voice_sample'); ref = str((proj/ref).resolve()) if ref else None
if ref and not Path(ref).exists(): sys.exit(f'voice_sample not found: {ref}')
base = dict(exaggeration=S.get('exaggeration', .6), cfg_weight=S.get('cfg', .4), temperature=S.get('temperature', .75))
clean = lambda w: re.sub(r"[^A-Z']", '', w.upper().replace('’', "'"))
def job(l):
    o = {**base, **{k2: l[k1] for k1, k2 in (('exaggeration', 'exaggeration'), ('cfg', 'cfg_weight'), ('temperature', 'temperature')) if k1 in l}}
    tag = hashlib.sha1(json.dumps([l['text'], o, l.get('take', 0), hashlib.sha1(Path(ref).read_bytes()).hexdigest() if ref else None], sort_keys=True).encode()).hexdigest()[:12]
    return o, tag
jobs = [(l, *job(l)) for l in S['lines']]; todo = [j for j in jobs if not (out/f'{j[2]}.json').exists()]
if todo:
    from chatterbox.tts import ChatterboxTTS
    from transformers import Wav2Vec2ForCTC, Wav2Vec2Processor
    print(f'loading Chatterbox on {dev} (first run downloads about 3.6 GB)', flush=True)
    tts = ChatterboxTTS.from_pretrained(device=dev)
    if ref: tts.prepare_conditionals(ref, exaggeration=base['exaggeration'])
    A = 'facebook/wav2vec2-base-960h'; pr = Wav2Vec2Processor.from_pretrained(A); asr = Wav2Vec2ForCTC.from_pretrained(A).eval(); V = pr.tokenizer.get_vocab()

def align(x, sr, text):
    """-> similarity 0..1 between what was heard and the text, and [t0, t1] for every word"""
    y = AF.resample(torch.from_numpy(x).float(), sr, 16000)
    with torch.inference_mode(): lp = asr(pr(y.numpy(), sampling_rate=16000, return_tensors='pt').input_values).logits.log_softmax(-1)
    heard = pr.batch_decode(lp.argmax(-1))[0]; toks = text.split(); cw = [clean(w) for w in toks]; want = ' '.join(c for c in cw if c)
    score = difflib.SequenceMatcher(None, heard, want, autojunk=False).ratio(); ids, own = [], []
    for i, c in enumerate(cw):
        if not c: continue
        if ids: ids.append(V['|']); own.append(-1)
        for ch in c: ids.append(V[ch]); own.append(i)
    if lp.shape[1] < 2*len(ids): return 0.0, None, heard
    path, _ = AF.forced_align(lp, torch.tensor([ids]), blank=pr.tokenizer.pad_token_id); path = path[0].tolist(); k = len(y)/16000/lp.shape[1]
    T = [None]*len(toks); n, prev = -1, None
    for f, p in enumerate(path):
        if p != pr.tokenizer.pad_token_id and p != prev: n += 1
        prev = p
        if p != pr.tokenizer.pad_token_id and own[n] >= 0: i = own[n]; T[i] = [T[i][0] if T[i] else f*k, (f+1)*k]
    for i, t in enumerate(T):    # numbers and symbols have no letters to align: share the gap between neighbours
        if t is None: a = T[i-1][1] if i else 0.0; b = next((q[0] for q in T[i+1:] if q), len(x)/sr); T[i] = [a, max(a+.05, b)]
    return score, T, heard

def tidy(x, sr, T):
    """trim the ends and shorten dead air between words, keeping the word times true"""
    e = np.sqrt(np.convolve(x**2, np.ones(480)/480, 'same')); loud = np.where(e > .012*max(1, np.abs(x).max()/.5))[0]; a0 = max(0, min(loud[0], int(T[0][0]*sr))-int(.02*sr)); z = min(len(x), max(min(loud[-1], int((T[-1][1]+.45)*sr)), int(T[-1][1]*sr))+int(.05*sr))
    cuts = []
    for p, q in zip(T, T[1:]):
        i, j = int((p[1]+.10)*sr), int((q[0]-.10)*sr)
        if j-i > .06*sr and e[i:j].max() < .03: cuts.append((i, j))
    keep = np.ones(len(x), bool); keep[:a0] = False; keep[z:] = False
    parts, pos = [], a0
    for i, j in cuts: parts.append(x[pos:i]); keep[i:j] = False; pos = j
    parts.append(x[pos:z]); f = int(.006*sr)
    for p in parts:
        if len(p) > 2*f: p[:f] *= np.linspace(0, 1, f); p[-f:] *= np.linspace(1, 0, f)
    m = np.cumsum(keep)/sr; at = lambda t: float(m[min(len(m)-1, max(0, int(t*sr)))]); return np.concatenate(parts), [[at(a), at(b)] for a, b in T]

for l, o, tag in todo:
    best = None; t = time.time()
    for take in range(4):
        torch.manual_seed(1000+97*take+31*l.get('take', 0)); x = tts.generate(l['text'], **o).squeeze().numpy().astype(np.float32); sc, T, heard = align(x, tts.sr, l['text'])
        if T and (best is None or sc > best[0]): best = (sc, x, T, heard)
        if best and best[0] >= .88: break
    if best is None: sys.exit(f"could not voice line {l['id']}: shorten it or change its text")
    sc, x, T, heard = best; x, T = tidy(x.copy(), tts.sr, T); sf.write(out/f'{tag}.wav', x, tts.sr); (out/f'{tag}.json').write_text(json.dumps(dict(times=T, score=round(sc, 3), heard=heard)))
    print(f"  {l['id']:10s} {len(x)/tts.sr:5.1f}s audio  match {sc:.2f}  took {time.time()-t:.0f}s" + ('' if sc >= .88 else f'   CHECK: heard "{heard.lower()}"'), flush=True)
(out/'lines.json').write_text(json.dumps([j[2] for j in jobs]))
