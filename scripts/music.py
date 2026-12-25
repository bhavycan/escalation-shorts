"""Story-driven orchestral score played with real recorded instruments (assets/orchestra, CC0).

Written themes, not random notes. Lines with the same mood form a section; every section starts exactly on its
story beat because the tempo of each section is bent by a few percent to fit a whole number of beats.
  sneaky   tiptoe theme in minor: pizzicato, bassoon, clarinet      build    16-bar work song in major; it keeps
  tension  ticking ostinato that climbs a step each time                     going where it left off, adds players each
  twist    stiff little march: tuba, bassoon, muted trumpet                  time and lifts key on its second pass
  triumph  the work song for full orchestra                         fail     the band falls over: xylophone, sad trombone
"""
import json, re
from pathlib import Path
import numpy as np, soundfile as sf
from scipy.signal import fftconvolve, butter, sosfilt

PACK = Path(__file__).resolve().parent.parent/'assets/orchestra'
SR = 44100
_files = {}
def sample(ref):
    """one note: [instrument file, start, length]; each file holds all notes of an instrument back to back"""
    name, i, n = ref
    if name not in _files: _files[name] = sf.read(PACK/f'{name}.ogg')[0]
    return _files[name][i:i+n]
PC = dict(C=0, D=2, E=4, F=5, G=7, A=9, B=11)
def n2m(s): m = re.match(r'([A-G])([#b]?)(-?\d)', s); return PC[m[1]] + {'#': 1, 'b': -1, '': 0}[m[2]] + 12*(int(m[3])+1)
def mel(bars):
    """'D4:.5 r:.5 | ...' -> per bar list of (beat, dur, midi)"""
    out = []
    for bar in bars.strip().split('|'):
        t, L = 0, []
        for tok in bar.split():
            p, d = tok.split(':'); d = float(d)
            if p != 'r': L.append((t, d, n2m(p)))
            t += d
        assert abs(t-4) < 1e-6, (bar, t)
        out.append(L)
    return out
CH = {'': (0, 4, 7), 'm': (0, 3, 7), '7': (0, 4, 7, 10), 'm7': (0, 3, 7, 10), 'dim': (0, 3, 6, 9), 'M7': (0, 4, 7, 11), '6': (0, 4, 7, 9)}
def chord(s):
    name, _, bass = s.partition('/'); m = re.match(r'([A-G][#b]?)(.*)', name)
    r = n2m(m[1]+'3') % 12; return r, CH[m[2]], (n2m(bass+'3') % 12 if bass else r)

SNEAK = mel('''D4:.5 r:.5 F4:.5 E4:.5 D4:.5 r:.5 A3:.5 r:.5 | D4:.5 E4:.5 F4:.5 G4:.5 A4:1 r:1
 | C#4:.5 r:.5 E4:.5 D#4:.5 E4:.5 r:.5 A3:.5 r:.5 | C#4:.5 D4:.5 E4:.5 G4:.5 F4:.5 E4:.5 C#4:.5 r:.5
 | Bb4:.5 r:.5 A4:.5 G4:.5 D4:.5 r:.5 G4:.5 r:.5 | A4:.5 r:.5 F4:.5 E4:.5 D4:1 r:1
 | D4:.5 F4:.5 Ab4:.5 F4:.5 Bb4:1 Ab4:1 | A4:.5 G4:.5 E4:.5 C#4:.5 A3:1 r:1''')
SNEAK_H = 'Dm Dm A7 A7 Gm Dm Bb7 A7'.split()
SONG = mel('''C5:.5 F5:.5 A5:.5 G5:.5 F5:1 C5:1 | E5:.5 G5:.5 Bb5:.5 A5:.5 G5:1.5 r:.5 | A5:.5 F5:.5 D5:.5 F5:.5 A5:1 D6:1 | C6:.5 Bb5:.5 A5:.5 G5:.5 F5:1 D5:1
 | C5:.5 F5:.5 A5:.5 C6:.5 A5:1 F5:1 | Bb5:.5 A5:.5 G5:.5 F5:.5 D5:1 G5:1 | E5:.5 F5:.5 G5:.5 A5:.5 Bb5:.5 G5:.5 E5:.5 C5:.5 | F5:1 A5:.5 C6:.5 F5:1 r:1
 | D6:1 Bb5:.5 D6:.5 F6:1 D6:1 | D6:.5 B5:.5 Ab5:.5 B5:.5 D6:1.5 r:.5 | C6:1 A5:.5 C6:.5 F6:1 C6:1 | A5:.5 F#5:.5 C6:.5 A5:.5 F#5:1 D5:1
 | G5:.5 Bb5:.5 D6:.5 F6:.5 D6:1 Bb5:1 | C6:.5 Bb5:.5 G5:.5 E5:.5 C5:1 E5:1 | F5:.5 A5:.5 C6:.5 A5:.5 Ab5:.5 F5:.5 Db5:.5 F5:.5 | E5:.5 G5:.5 Bb5:.5 G5:.5 C6:1 r:1''')
SONG_H = 'F C7/E Dm Bb F/A Gm7 C7 F Bb Bdim F/C D7 Gm7 C7 F C7'.split()
MARCH = mel('''D4:.75 D4:.25 D4:.5 F4:.5 A4:1 F4:1 | E4:.75 E4:.25 E4:.5 G4:.5 C#4:1 r:1 | F4:.5 E4:.5 D4:.5 C#4:.5 D4:1 A3:1 | A3:.5 C#4:.5 E4:.5 G4:.5 F4:.5 E4:.5 D4:.5 C#4:.5
 | D4:.75 D4:.25 G4:.5 Bb4:.5 D5:1 Bb4:1 | A4:.75 A4:.25 F4:.5 D4:.5 F4:1 r:1 | E4:.5 G4:.5 Bb4:.5 G4:.5 E4:.5 C#4:.5 E4:.5 A3:.5 | D4:1 A3:1 D3:1 r:1''')
MARCH_H = 'Dm A7 Dm A7 Gm Dm A7 Dm'.split()
SWING = .56   # length of the first of each pair of eighths; .5 is straight

#         gain  pan   reverb   (seating: violins left, celli and basses right, winds centre, brass back)
MIX = dict(vln=(.55, -.45, .30), vla=(.6, .15, .28), vc=(.7, .4, .28), cb=(.95, .5, .18), harp=(.6, -.55, .35), fl=(.5, -.18, .30), picc=(.3, -.1, .3), ob=(.42, .12, .28), cl=(.62, -.08, .28),
           bn=(.72, .22, .25), hn=(.42, -.35, .5), tp=(.34, .3, .42), tb=(.45, .4, .4), tuba=(.7, .3, .28), piano=(.4, -.3, .25), xylo=(.34, .35, .22), glock=(.2, -.35, .4), marimba=(.6, .25, .2),
           timp=(.6, .1, .4), bdrum=(.7, 0, .3), snare=(.24, -.12, .25), tri=(.16, .5, .35), tamb=(.16, -.5, .22), shake=(.18, -.5, .15), claves=(.2, .45, .25), log=(.38, -.3, .2), anvil=(.13, .55, .35),
           sleigh=(.14, -.4, .2), guiro=(.2, .5, .2), ratchet=(.2, .4, .2), belltree=(.16, -.4, .4), cowbell=(.13, .4, .2), crash=(.24, .1, .4), choke=(.26, .1, .3), swell=(.2, 0, .3), tick=(.12, .3, .2), cymb=(.18, .2, .35), conga=(.4, -.2, .2))

class Orchestra:
    def __init__(self, seconds, seed=3):
        self.ix = json.loads((PACK/'index.json').read_text()); self.n = {}
        self.N = int((seconds+4)*SR); self.dry = np.zeros((self.N, 2)); self.wet = np.zeros((self.N, 2)); self.r = np.random.default_rng(seed)
    def wav(self, f):
        return sample(f)
    def play(self, inst, t, pitch=None, dur=None, vel=.7, late=0.0, pan=None):
        """one note. pitch None = percussion. dur None = let it ring"""
        L = self.ix[inst]['notes']; fam = inst.split('_')[0]; g, p, rv = MIX[fam]; k = self.n[inst] = self.n.get(inst, 0)+1
        if pitch is None: m, _, f, c = L[k % len(L)]; ratio = 2**(self.r.uniform(-.25, .25)/12)
        else:
            d = min(abs(q[0]-pitch) for q in L); near = [q for q in L if abs(q[0]-pitch) == d]; m, _, f, c = near[k % len(near)]; ratio = 2**((pitch-m-c)/12)
        x = self.wav(f)
        if ratio != 1: q = np.arange(0, len(x)-1, ratio); i = q.astype(int); x = x[i]+(x[i+1]-x[i])*(q-i)
        if dur is not None:
            n = int(dur*SR); rel = int((.09 if fam in ('vln', 'vc', 'hn', 'tp', 'tb', 'ob', 'fl', 'cl', 'bn') else .16)*SR)
            if n+rel < len(x): x = x[:n+rel].copy(); x[n:] *= np.linspace(1, 0, rel)**1.6
        t = max(0, t+late+self.r.normal(0, .006)); i = int(t*SR); j = min(self.N, i+len(x))
        if i >= j: return
        a = g*vel**1.4*(1+self.r.normal(0, .05)); p = p if pan is None else pan; th = (p+1)*np.pi/4; s = x[:j-i, None]*a*np.array([np.cos(th), np.sin(th)])
        self.dry[i:j] += s; self.wet[i:j] += s*rv
    def master(self):
        n = int(1.7*SR); r = np.random.default_rng(1); t = np.arange(n)/SR
        ir = r.standard_normal((n, 2))*np.exp(-t*4.2)[:, None]; ir[:int(.012*SR)] = 0
        for d, a in ((.013, .5), (.021, .42), (.034, .33), (.047, .25)): ir[int(d*SR), 0] += a*9; ir[int((d+.004)*SR), 1] += a*9
        ir = sosfilt(butter(2, [180, 6500], 'band', fs=SR, output='sos'), ir, axis=0); ir /= np.sqrt((ir**2).sum(0))
        w = np.stack([fftconvolve(self.wet[:, c], ir[:, c])[:self.N] for c in (0, 1)], 1)
        y = self.dry+w*1.5; y = sosfilt(butter(2, 48, 'high', fs=SR, output='sos'), y, axis=0)
        y = y - .5*sosfilt(butter(1, 130, 'low', fs=SR, output='sos'), y, axis=0) + .9*sosfilt(butter(1, 2600, 'high', fs=SR, output='sos'), y, axis=0)   # leaner bass, more air
        e = np.sqrt(np.convolve((y**2).mean(1), np.ones(4410)/4410, 'same'))+1e-9; ref = np.percentile(e, 80)
        return y*np.minimum(1, (e/ref)**-.35)[:, None]     # gentle glue so loud sections do not jump out

class Section:
    """a stretch of beats with its own slightly bent tempo"""
    def __init__(s, o, t0, t1, bpm):
        s.o, s.t0, s.t1 = o, t0, t1; s.beats = max(1, round((t1-t0)*bpm/60)); s.B = (t1-t0)/s.beats
    def at(s, b):
        w = b % 1; b0 = b-w; w = w*2*SWING if w <= .5 else SWING+(w-.5)*2*(1-SWING); return s.t0+(b0+w)*s.B
    def note(s, inst, b, d, p, v=.7, late=0.0, gate=.92):
        if b < s.beats-1e-6: s.o.play(inst, s.at(b), p, max(.08, min(d, s.beats-b)*s.B*gate), v, late)
    def hit(s, inst, b, v=.7):
        if b < s.beats-1e-6: s.o.play(inst, s.at(b), vel=v)
def fold(p, lo, hi):
    while p < lo: p += 12
    while p > hi: p -= 12
    return p
def voiced(h, tr, lo, prev=None):
    r, iv, _ = chord(h); ps = [fold(r+i+tr, lo, lo+11) for i in iv]; ps = sorted(set(ps)); return ps[:3] if len(ps) < 4 else [q for q in ps if (q-r-tr) % 12 != 7]
def lead(s, notes, b0, stac, sus, tr=0, v=.75):
    for b, d, p in notes: s.note(sus if d >= 1 and sus else stac, b0+b, d, p+tr, v*(1.08 if b in (0, 2) else .95), gate=.95 if d >= 1 else .7)
def bassline(s, h, h2, b0, tr, inst, v, walk=True):
    r, iv, bs = chord(h); r2 = chord(h2)[2]; lo = 38 if inst == 'tuba' else 31
    a = fold(bs+tr, lo, lo+11); f = fold(r+7+tr if 6 not in iv else r+6+tr, a-6, a+6); nx = fold(r2+tr, a-6, a+5)
    s.note(inst, b0, .8, a, v); s.note(inst, b0+2, .8, f, v*.9)
    if walk: s.note(inst, b0+3, .5, nx+(1 if a > nx else -1), v*.75)

def sneaky(s, st, tr=0):
    k = st['sneaky']; st['sneaky'] += 1; w = [('bn_stac', 'bn_sus', 0), ('cl_stac', 'cl_sus', 0), ('ob_stac', 'ob_sus', 12), ('bn_stac', 'bn_sus', 0)][k % 4]
    for i in range(-(-s.beats//4)):
        q = (i+k*3) % 8; h = SNEAK_H[q]; b0 = i*4
        bassline(s, h, SNEAK_H[(q+1) % 8], b0, 0, 'cb_pizz', .8)
        for b in (1, 3):
            for p in voiced(h, 0, 57): s.note('vla_pizz' if b == 1 else 'vc_pizz', b0+b, .4, p, .5)
        lead(s, SNEAK[q], b0, w[0], w[1], w[2], .8)
        if i % 2: lead(s, [n for n in SNEAK[q] if n[0] % 1 == 0], b0, 'vln_pizz', None, 12, .5)
        s.hit('claves', b0+1.5, .5); s.hit('shake', b0+1, .45); s.hit('shake', b0+3, .5); s.hit('tri_mute', b0+3.5, .45)
    s.hit('tri', 0, .5)

LEADS = [('cl_stac', 'cl_sus', 0, 'xylo', 0), ('fl_stac', 'fl_sus', 0, 'glock', 12), ('bn_stac', 'bn_sus', -24, 'marimba', -12), ('xylo', None, 0, 'cl_stac', 0),
         ('ob_stac', 'ob_sus', 0, 'harp', 0), ('vln_spic', 'vln_sus', 0, 'fl_stac', 0), ('fl_stac', 'fl_sus', 0, 'glock', 0), ('tp_stac', 'tp_sus', -12, 'xylo', 0)]
def build(s, st, tr=0):
    k = st['build']; st['build'] += 1; big = min(k, 6)
    nb = -(-s.beats//4)
    for i in range(nb):
        q = st['song'] % 16; tr = 2*(st['song']//16 % 3); st['song'] += 1; h = SONG_H[q]; b0 = i*4; A = LEADS[(k+(i//4)) % len(LEADS)]
        bassline(s, h, SONG_H[(q+1) % 16], b0, tr, 'cb_pizz', .85)
        if big >= 3: bassline(s, h, SONG_H[(q+1) % 16], b0, tr, 'tuba', .5, False)
        ch = voiced(h, tr, 58)
        for b in (.5, 1.5, 2.5, 3.5): [s.note(('vla_pizz', 'vla_spic')[big >= 3], b0+b, .3, p, .48 if b in (.5, 2.5) else .56) for p in ch]
        lead(s, SONG[q], b0, A[0], A[1], A[2]+tr, .8); lead(s, SONG[q], b0, A[3], None, A[4]+tr, .45)
        # answer in the gaps: arpeggio that turns a different way each bar
        if i % 2 == 1:
            arp = sorted(ch+[c+12 for c in ch]); arp = arp if q % 4 < 2 else arp[::-1]
            for j in range(4): s.note(('harp', 'vln_pizz', 'piano')[k % 3], b0+2+j*.5, .5, arp[j % len(arp)]+(0 if k % 3 == 2 else 12), .5)
        if big >= 1: s.note(('vc_sus', 'hn_sus')[k % 2], b0, 4, fold(ch[(q//2) % len(ch)], 53, 65), .42, gate=1.0)
        if big >= 5: s.note('vln_sus', b0, 4, fold(ch[1], 72, 84), .38, gate=1.0)
        # percussion grows from a shaker to a busy workshop
        for b in (0, 1, 2, 3): s.hit('shake', b0+b+.5, .5); 
        s.hit('tri_mute', b0+1, .5); s.hit('tri_mute', b0+3, .6)
        if big >= 1: s.hit('log_lo', b0, .5); s.hit('log_hi', b0+1.5, .5); s.hit('log_hi', b0+2.5, .45)
        if big >= 2: s.hit('anvil', b0+(1 if i % 2 else 3), .6)
        if big >= 3:
            for b, v in ((1, .6), (2.5, .32), (3, .62), (3.5, .35)): s.hit('snare_soft', b0+b, v)
            s.hit('bdrum', b0, .4)
        if big >= 4: s.hit('tamb', b0+1, .5); s.hit('tamb', b0+3, .55)
    if k: s.hit('cymb_soft', 0, .45)

def tension(s, st, tr=0):
    k = st['tension']; st['tension'] += 1; root = 38+k      # each time the floor is a step higher
    pat = [0, 0, 3, 0, 1, 0, 6, 5]
    for j in range(s.beats*2):
        b = j/2; up = (j//8)+(j % 8 >= 6 and s.beats-b < 2); v = .45+.4*j/(s.beats*2)
        s.note('vc_spic', b, .4, root+pat[(j+k) % 8]+up, v); 
        if j % 2 == 0: s.note('cb_pizz', b, .5, fold(root+up, 28, 40), v*.95)
        s.hit('claves' if j % 2 == 0 else 'tick', b, .42 if j % 2 else .6)
        if j % 4 == 3: s.note('bn_stac', b, .3, root+12+pat[(j+k) % 8]+up, v*.9)
    s.note('vln_trem', 0, s.beats, 74+k, .5, gate=1); s.note('vc_trem', 0, s.beats, 57+k, .5, gate=1); s.note('vln_trem', s.beats/2, s.beats/2, 80+k, .55, gate=1)
    s.hit('timp', 0, .6)
    if s.beats >= 4: s.o.play('snare_roll', s.t1-1.15*s.B*2, dur=1.1*s.B*2, vel=.35); s.o.play('swell', max(s.t0, s.t1-1.9), dur=1.9, vel=.4)

def triumph(s, st, tr=0):
    k = st['triumph']; st['triumph'] += 1; tr = 4; q0 = [0, 8][k % 2]
    s.hit('crash', 0, .7); s.hit('belltree', 0, .5)
    for i in range(-(-s.beats//4)):
        q = (q0+i) % 16; h = SONG_H[q]; b0 = i*4; ch = voiced(h, tr, 58)
        bassline(s, h, SONG_H[(q+1) % 16], b0, tr, 'tuba', .7); bassline(s, h, SONG_H[(q+1) % 16], b0, tr, 'cb_pizz', .8)
        lead(s, SONG[q], b0, 'tp_stac', 'tp_sus', tr-12, .72); lead(s, SONG[q], b0, 'vln_spic', 'vln_sus', tr, .75); lead(s, SONG[q], b0, 'xylo', None, tr, .5); lead(s, SONG[q], b0, 'glock', None, tr+12, .4)
        for p in ch: s.note('hn_sus', b0, 4, p-(12 if p > 66 else 0), .5, gate=1); s.note('vc_sus', b0, 4, p-12, .45, gate=1)
        for b in (1, 1.5, 3, 3.5): [s.note('vla_spic', b0+b, .3, p, .5) for p in ch]
        for b, v in ((0, .7), (2, .55)): s.hit('timp', b0+b, v); s.hit('bdrum', b0+b, .5)
        for b, v in ((1, .7), (1.5, .4), (2.5, .35), (3, .75), (3.25, .3), (3.5, .45)): s.hit('snare', b0+b, v*.8)
        for b in range(4): s.hit('tamb', b0+b+.5, .45)
        if i and i % 2 == 0: s.hit('cymb_soft', b0, .6)

def twist(s, st, tr=0):
    k = st['twist']; st['twist'] += 1
    s.hit('choke', 0, .5)
    for i in range(-(-s.beats//4)):
        q = (i+4*k) % 8; h = MARCH_H[q]; b0 = i*4; r, iv, bs = chord(h); a = fold(bs, 38, 49)
        s.note('tuba', b0, .6, a, .75); s.note('tuba', b0+2, .6, fold(r+7, a-6, a+6), .7)
        for b in (1, 3): [s.note('vla_pizz', b0+b, .3, p, .55) for p in voiced(h, 0, 57)]; [s.note('bn_stac', b0+b, .25, p-12, .3) for p in voiced(h, 0, 57)[:2]]
        lead(s, MARCH[q], b0, *(('bn_stac', 'bn_sus') if i % 4 < 2 else ('cl_stac', 'cl_sus')), 0, .85)
        if i % 2: lead(s, [n for n in MARCH[q] if n[0] >= 2], b0, 'tp_mute', 'tp_mute', 12, .5)
        for b, v in ((0, .5), (1, .3), (1.5, .3), (2, .5), (3, .35), (3.25, .3), (3.5, .4)): s.hit('snare_soft', b0+b, v)
        s.hit('claves', b0+1, .4); s.hit('claves', b0+3, .4)

def fail(s, st, tr=0):
    """everything tumbles down the xylophone, then a sad trombone"""
    o, t = s.o, s.t0; L = s.t1-s.t0; run = min(1.0, L*.36)
    for j in range(13): o.play('xylo', t+.12+run*(j/13)**.85, 89-j*2+(j % 3 == 2), vel=.75-j*.02); o.play('vln_pizz', t+.12+run*(j/13)**.85, 77-j, vel=.4)
    o.play('timp', t+run+.2, vel=.8); o.play('choke', t+run+.2, vel=.6)
    u = t+run+.42; g = max(.17, min(.34, (t+L-u-.75)/3))
    for j, p in enumerate((58, 57, 56)): o.play('tb_vib', u+j*g, p, g*.8, .85); o.play('tuba', u+j*g, p-19, g*.6, .4)
    o.play('tb_fall', u+3*g, 55, vel=.95)

MOODS = dict(sneaky=sneaky, build=build, tension=tension, triumph=triumph, twist=twist, fail=fail)
def score(lines, duration, end_of_speech=None, bpm=120):
    """lines: [{t0, mood}] -> stereo float array at SR"""
    cues = []
    for l in lines:
        mood = l.get('mood') or (cues[-1][0] if cues else 'sneaky')
        if mood not in MOODS: raise SystemExit(f'unknown mood "{mood}"; have {sorted(MOODS)}')
        if not cues or cues[-1][0] != mood: cues.append([mood, l['t0'] if cues else 0.0])
    o = Orchestra(duration); st = dict(sneaky=0, build=0, tension=0, triumph=0, twist=0, song=0)
    end = min(duration-.75, (end_of_speech or duration-.9)+.12)
    for i, (mood, t0) in enumerate(cues):
        t1 = cues[i+1][1] if i+1 < len(cues) else end
        s = Section(o, t0, t1, bpm)
        if mood == 'fail': fail(s, st)
        else:
            MOODS[mood](s, st)
            if i+1 < len(cues) and cues[i+1][0] in ('build', 'triumph') and mood != 'tension' and s.beats >= 4:    # little pick-up run into the new section
                for j, p in enumerate((60, 62, 64, 65)): o.play('vla_spic', t1-(4-j)*s.B/4, p+12, .12, .45)
    # button: a comic full stop
    for t, ps, v in ((end, (57, 61, 64, 67), .65), (end+.27, (50, 57, 62, 65), .85)):
        for p in ps: o.play('vln_pizz', t, p+12, vel=v*.8); o.play('vla_pizz', t, p, vel=v*.8)
        o.play('cb_pizz', t, 33 if t == end else 38, vel=.9); o.play('tuba', t, 45 if t == end else 38, .18, v*.8); o.play('xylo', t, ps[-1]+24, vel=v*.7)
    o.play('bdrum', end+.27, vel=.5); o.play('tri', end+.27, vel=.7); o.play('choke', end+.27, vel=.4)
    return o.master()[:int(duration*SR)]
