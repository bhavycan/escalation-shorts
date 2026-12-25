#!/usr/bin/env python3
"""Voice + effects + orchestral score (music.py) -> build/final.mp4, stereo, -14 LUFS.
Optional: put your own licensed track at PROJECT/music.mp3 to replace the score."""
import json, subprocess, sys
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import butter, sosfilt, resample_poly
sys.path.insert(0, str(Path(__file__).resolve().parent))
import music as M

proj = Path(sys.argv[1]).resolve(); b = proj/'build'; SR = 48000
T = json.loads((b/'timeline.json').read_text()); N = int(T['duration']*SR); W = json.loads((b/'words.json').read_text())
rng = np.random.default_rng(5); IX = json.loads((M.PACK/'index.json').read_text())
bp = lambda x, lo, hi, o=2: sosfilt(butter(o, [lo, hi], 'band', fs=SR, output='sos'), x)
def t_(d): return np.arange(int(d*SR))/SR
def nz(d): return rng.standard_normal(int(d*SR))
def norm(x): return x/max(1e-9, np.abs(x).max())
def real(inst, k=0, semis=0, d=None):
    """a recorded sound from the orchestra pack, optionally re-pitched"""
    L = IX[inst]['notes']; x = M.sample(L[k % len(L)][2]); r = 2**(semis/12)*M.SR/SR; q = np.arange(0, len(x)-1, r); i = q.astype(int); x = x[i]+(x[i+1]-x[i])*(q-i)
    if d: x = x[:int(d*SR)].copy(); n = min(len(x)//2, int(.06*SR)); x[-n:] *= np.linspace(1, 0, n)
    return x
def note(inst, p, d=None): L = IX[inst]['notes']; k = min(range(len(L)), key=lambda i: abs(L[i][0]-p)); return real(inst, k, p-L[k][0], d)
def lay(*parts):
    n = max(int(a*SR)+len(x) for a, x, g in parts); o = np.zeros(n)
    for a, x, g in parts: i = int(a*SR); o[i:i+len(x)] += x*g
    return norm(o)
def sweep(f0, f1, d, curve=1): f = f0+(f1-f0)*np.linspace(0, 1, int(d*SR))**curve; return np.sin(2*np.pi*np.cumsum(f)/SR)
def whoosh(d=.42):   # moving band of air
    x = nz(d); n = len(x); out = np.zeros(n); B = 10
    for j in range(B): f = 350*(9**(np.sin(np.pi*(j+.5)/B))); w = np.interp(np.arange(n), [(j-1)*n/B, (j+.5)*n/B, (j+2)*n/B], [0, 1, 0], 0, 0); out += bp(x, f*.7, f*1.5)*w
    return norm(out*np.sin(np.linspace(0, np.pi, n))**1.3)
def boing(): t = t_(.62); f = 150+240*np.exp(-t*3)*(1+.32*np.sin(2*np.pi*(17-9*t)*t)); p = 2*np.pi*np.cumsum(f)/SR; return norm((np.sin(p)+.45*np.sin(2*p+.4)+.2*np.sin(3.01*p))*np.exp(-t*5.5)*np.minimum(1, t/.003))
def pop(): t = t_(.09); return norm(np.sin(2*np.pi*np.cumsum(420+900*(t/.09)**.6)/SR)*np.exp(-t*42)*np.minimum(1, t/.001)+.12*bp(nz(.09), 1500, 6000)*np.exp(-t*160))
def _splash():
    t = t_(1.1); o = norm(bp(nz(1.1), 400, 6500)*np.exp(-t*5)*np.minimum(1, t/.012))*.7+norm(bp(nz(1.1), 90, 300)*np.exp(-t*9))*.6
    for _ in range(16): a = rng.uniform(.12, .85); d = .05; q = t_(d); f = rng.uniform(500, 1500); i = int(a*SR); o[i:i+len(q)] += .16*np.sin(2*np.pi*np.cumsum(f*(1+q*9))/SR)*np.exp(-q*60)
    return norm(o)
def quack():
    def one(d, f): t = t_(d); fr = f*(1+.18*np.exp(-t*30)-.25*t/d); ph = np.cumsum(fr)/SR; s = 2*(ph % 1)-1; e = np.minimum(1, t/.008)*np.minimum(1, (d-t)/.04); return norm(bp(s, 750, 1500)+.7*bp(s, 2200, 3200))*e
    return lay((0, one(.13, 300), 1), (.17, one(.2, 270), .9))
def slide(): t = t_(.8); f = 1500*np.exp(-t*2.1)*(1+.018*np.sin(2*np.pi*6.5*t)); p = 2*np.pi*np.cumsum(f)/SR; return norm((np.sin(p)+.12*np.sin(2*p)+.05*bp(nz(.8), 1200, 5000))*np.minimum(1, t/.03)*np.minimum(1, (.8-t)/.15))
def rumble(d=.9): t = t_(d); return norm(bp(nz(d), 45, 400)*np.exp(-t*5))
SFX = dict(pop=pop, whoosh=whoosh, boing=boing, splash=_splash, honk=quack, fall=slide,
    crash=lambda: lay((0, real('bdrum'), .9), (0, rumble(), .8), (0, real('choke'), .5), (.03, real('log_lo'), .4), (.09, real('log_hi'), .3), (.17, real('log_lo', 1, 3), .25)),
    snap=lambda: lay((0, real('claves', 0, -3), .8), (0, norm(bp(nz(.06), 1500, 9000)*np.exp(-t_(.06)*90)), .6)),
    ding=lambda: lay((0, real('tri'), .8), (0, note('glock', 91), .5)),
    sparkle=lambda: lay((0, real('belltree', 1), .9), *[(i*.05, note('glock', p, .5), .25) for i, p in enumerate((88, 91, 95, 100))]),
    clang=lambda: lay((0, real('anvil', 1), 1), (0, real('bdrum', 0, 5, .15), .25)),
    ratchet=lambda: real('ratchet'), drill=lambda: norm(bp(np.sign(sweep(95, 140, .45)), 200, 4000)*.6+bp(nz(.45), 1500, 7000)*.35)*np.minimum(1, t_(.45)/.03)*np.minimum(1, (.45-t_(.45))/.05),
    steam=lambda: norm(bp(nz(1.0), 1800, 9000))*np.exp(-t_(1.0)*3)*np.minimum(1, t_(1.0)/.04), saw=lambda: lay(*[(i*.17, norm(bp(nz(.15), 1200, 5200))*np.sin(np.linspace(0, np.pi, int(.15*SR))), .8 if i % 2 else 1) for i in range(5)]),
    beep=lambda: lay(*[(a, np.sin(2*np.pi*880*t_(d))*np.minimum(1, t_(d)/.005)*np.minimum(1, (d-t_(d))/.005), 1) for a, d in ((0, .06), (.1, .06), (.2, .18), (.42, .06), (.52, .18))]),
    crowd=lambda: norm(sum(bp(nz(1.8), f, f*1.25)*(1+.6*np.sin(2*np.pi*rng.uniform(2, 6)*t_(1.8)+rng.uniform(0, 6))) for f in (420, 620, 900, 1250, 1900)))*np.sin(np.linspace(0, np.pi, int(1.8*SR)))**.6,
    firework=lambda: lay((0, rumble(.7), .9), *[(.12+rng.uniform(0, .7), norm(bp(nz(.03), 2500, 9000)*np.exp(-t_(.03)*120)), rng.uniform(.08, .3)) for _ in range(26)]),
    stamp=lambda: lay((0, real('bdrum', 1, 4, .3), 1), (0, real('log_lo'), .5)))
LOUD = dict(pop=.13, ding=.2, sparkle=.17, clang=.24, crash=.42, steam=.13, crowd=.16, drill=.13, saw=.15, beep=.1, honk=.24, fall=.17, splash=.34, boing=.24, whoosh=.17, firework=.34, stamp=.4)
fx = np.zeros((N, 2)); last = {}
def place(name, at, gain=1):
    if name not in SFX: sys.exit(f'unknown sfx "{name}"; have {sorted(SFX)}')
    if at-last.get(name, -9) < .08: return
    last[name] = at; x = SFX[name](); i = max(0, int(at*SR)); j = min(N, i+len(x)); p = 0 if name in ('pop', 'crash', 'stamp') else rng.uniform(-.45, .45); th = (p+1)*np.pi/4
    if i < j: fx[i:j] += x[:j-i, None]*np.array([np.cos(th), np.sin(th)])*1.414*LOUD.get(name, .25)*gain
for name, at in sorted(T['sfx'], key=lambda q: q[1]): place(name, at)
L = W['lines']
for p, l in zip(L, L[1:]):
    if l.get('mood') and l['mood'] != p.get('mood'): place('whoosh', l['t0']-.2, .6)

custom = proj/'music.mp3'
if custom.exists():
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-stream_loop', '-1', '-i', str(custom), '-t', str(T['duration']), '-ac', '2', '-ar', str(SR), '-f', 'f32le', '-'], capture_output=True, check=True).stdout
    mus = np.frombuffer(raw, np.float32).reshape(-1, 2).astype(float)
else: mus = resample_poly(M.score(L, T['duration'], W['words'][-1]['t1'], W.get('bpm', 120)), 160, 147, axis=0)
mus = np.pad(mus[:N], ((0, max(0, N-len(mus))), (0, 0)))

v, vsr = sf.read(b/'voice.wav'); v = resample_poly(v, SR, vsr) if SR % vsr == 0 else np.interp(np.arange(int(len(v)*SR/vsr))/SR, np.arange(len(v))/vsr, v)
v = sosfilt(butter(2, 85, 'high', fs=SR, output='sos'), v); v = v+.22*sosfilt(butter(1, 3500, 'high', fs=SR, output='sos'), v); voice = np.zeros(N); n = min(N, len(v)); voice[:n] = norm(v)[:n]*.85
# music steps back while someone speaks, and makes room mainly where speech lives (300-3500 Hz)
lvl = np.convolve(np.abs(voice), np.ones(7200)/7200, 'same'); talk = np.clip(np.convolve(lvl, np.ones(9600)/9600, 'same')/.07, 0, 1)[:, None]
mid = sosfilt(butter(1, [350, 3200], 'band', fs=SR, output='sos'), mus, axis=0)
rms = lambda x: np.sqrt(np.mean(x[np.abs(x) > 1e-4]**2))
mus = (mus-.42*talk*mid)*(1-.22*talk); mus *= rms(voice)/rms(mus)*10**(-14.5/20)
mix = voice[:, None]+fx*.85+mus
sf.write(b/'mix.wav', mix/max(1, np.abs(mix).max()), SR)
final = b/'final.mp4'
# measure, apply the gain, then catch peaks with a limiter (one-pass loudnorm lands well under target)
rep = subprocess.run(['ffmpeg', '-v', 'info', '-i', str(b/'mix.wav'), '-af', 'ebur128', '-f', 'null', '-'], capture_output=True, text=True).stderr
gain = -14 - float(rep.rsplit('I:', 1)[1].split('LUFS')[0])
af = f'volume={gain+0.5:.2f}dB,alimiter=limit=0.84:level=false'
if '--audio' in sys.argv: subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(b/'mix.wav'), '-af', af, '-ar', str(SR), str(b/'mastered.wav')], check=True); print(b/'mastered.wav'); sys.exit()
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-i', str(b/'video.mp4'), '-i', str(b/'mix.wav'), '-map', '0:v', '-map', '1:a', '-c:v', 'copy', '-af', af, '-ar', str(SR), '-c:a', 'aac', '-b:a', '256k', '-shortest', '-movflags', '+faststart', str(final)], check=True)
print(final)
