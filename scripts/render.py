#!/usr/bin/env python3
"""Render a project.
  render.py PROJECT --stills 1.2 8 14   # check frames first -> build/stills.jpg
  render.py PROJECT --sheet             # one frame from the middle of every shot -> build/sheet.jpg
  render.py PROJECT                     # all shots -> build/video.mp4 (silent; then run mix.py)
  render.py PROJECT --only 3 7          # re-render just those shots, then re-join
  render.py PROJECT --resume            # carry on after an interruption (keeps finished shots)
"""
import argparse, base64, json, os, subprocess, sys, threading
from functools import partial
from http.server import SimpleHTTPRequestHandler, ThreadingHTTPServer
from pathlib import Path
from playwright.sync_api import sync_playwright

ap = argparse.ArgumentParser(); ap.add_argument('project'); ap.add_argument('--stills', nargs='+', type=float)
ap.add_argument('--sheet', action='store_true'); ap.add_argument('--only', nargs='+', type=int); ap.add_argument('--resume', action='store_true')
ap.add_argument('--jobs', type=int, default=min(4, os.cpu_count() or 1)); ap.add_argument('--part', type=int, nargs=2, help=argparse.SUPPRESS); A = ap.parse_args()
if A.jobs > 1 and not (A.stills or A.sheet or A.part):   # one browser per core, each takes every Nth shot
    base = [sys.executable, __file__, A.project] + (['--resume'] if A.resume else []) + (['--only', *map(str, A.only)] if A.only else [])
    ps = [subprocess.Popen(base + ['--part', str(i), str(A.jobs)]) for i in range(A.jobs)]
    if any([p.wait() for p in ps]): sys.exit('a worker failed; run again with --resume')
proj = Path(A.project).resolve(); out = proj/'build'; (out/'shots').mkdir(parents=True, exist_ok=True)
SK = Path(__file__).resolve().parent.parent
H = Path(os.environ.get('ESC_HOME', Path.home()/'.cache/escalation-shorts'))
NM = H/'node_modules'
ROUTES = {'/engine/': SK/'assets/engine', '/project/': proj, '/three/': NM/'three',
          '/fonts/cap.woff2': NM/'@fontsource/fredoka/files/fredoka-latin-600-normal.woff2',
          '/fonts/call.woff2': NM/'@fontsource/archivo-black/files/archivo-black-latin-400-normal.woff2'}

class Handler(SimpleHTTPRequestHandler):
    def log_message(self, *a): pass
    def translate_path(self, path):
        path = path.split('?')[0]
        for prefix, root in ROUTES.items():
            if path == prefix: return str(root)
            if prefix.endswith('/') and path.startswith(prefix):
                f = (root/path[len(prefix):]).resolve()
                return str(f) if f.is_relative_to(root.resolve()) else '/nonexistent'
        return '/nonexistent'

srv = ThreadingHTTPServer(('127.0.0.1', 0), Handler)
threading.Thread(target=srv.serve_forever, daemon=True).start()

def tile(files, dest, cols):
    inputs = sum((['-i', str(f)] for f in files), [])
    rows = (len(files)+cols-1)//cols
    layout = '|'.join(f'{(i%cols)*360}_{(i//cols)*640}' for i in range(len(files)))
    vf = ''.join(f'[{i}]scale=360:640[s{i}];' for i in range(len(files)))
    vf += ''.join(f'[s{i}]' for i in range(len(files)))
    vf += f'xstack=inputs={len(files)}:layout={layout}:fill=black' if len(files) > 1 else 'null'
    subprocess.run(['ffmpeg', '-v', 'error', '-y', *inputs, '-filter_complex', vf, '-frames:v', '1', '-update', '1', str(dest)], check=True)

with sync_playwright() as p:
    args = ['--ignore-gpu-blocklist', '--enable-unsafe-swiftshader']
    if os.environ.get('ESC_GPU') != '1': args += ['--use-gl=angle', '--use-angle=swiftshader']
    b = p.chromium.launch(args=args)
    pg = b.new_page(); errors = []
    pg.on('pageerror', lambda e: errors.append(str(e)))
    pg.on('console', lambda m: m.type == 'error' and errors.append(m.text))
    pg.goto(f'http://127.0.0.1:{srv.server_port}/engine/index.html')
    try: pg.wait_for_function('window.ready', timeout=60000)
    except Exception: raise SystemExit('page failed to load:\n' + '\n'.join(errors))
    info = pg.evaluate('player.info()'); (out/'timeline.json').write_text(json.dumps(info, indent=1))
    frame = lambda i: base64.b64decode(pg.evaluate(f'player.frame({i})'))
    fps = info['fps']
    if A.stills or A.sheet:
        times = A.stills or [s['t0'] + (s['t1']-s['t0'])*.6 for s in info['shots']]
        files = []
        for n, t in enumerate(times):
            f = out/f'still_{n:03}.jpg'; f.write_bytes(frame(round(t*fps))); files.append(f)
        dest = out/('stills.jpg' if A.stills else 'sheet.jpg')
        tile(files, dest, min(5 if A.stills else 7, len(files))); print(dest)
    else:
        todo = [s for s in info['shots'] if not A.only or s['i'] in A.only]
        if A.part: todo = todo[A.part[0]::A.part[1]]
        elif A.jobs > 1: todo = []
        for s in todo:
            dst = out/'shots'/f"{s['i']:03}.mp4"
            if A.resume and dst.exists(): continue
            tmp = dst.with_suffix('.part.mp4')
            ff = subprocess.Popen(['ffmpeg', '-v', 'error', '-y', '-f', 'image2pipe', '-framerate', str(fps), '-i', '-',
                                   '-c:v', 'libx264', '-crf', '18', '-preset', 'veryfast', '-pix_fmt', 'yuv420p', str(tmp)], stdin=subprocess.PIPE)
            for i in range(s['f0'], s['f1']): ff.stdin.write(frame(i))
            ff.stdin.close()
            if ff.wait(): raise SystemExit('ffmpeg failed')
            tmp.rename(dst); print(f"shot {s['i']} ({s['cue']}) {s['f1']-s['f0']}f", flush=True)
        if A.part: b.close(); srv.shutdown(); sys.exit(0)
        missing = [s['i'] for s in info['shots'] if not (out/'shots'/f"{s['i']:03}.mp4").exists()]
        if missing: print(f'{len(missing)} shots not rendered yet, so not joined; run with --resume to finish'); b.close(); srv.shutdown(); sys.exit(0)
        lst = out/'shots/list.txt'; lst.write_text(''.join(f"file '{s['i']:03}.mp4'\n" for s in info['shots']))
        subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'concat', '-safe', '0', '-i', str(lst), '-c', 'copy', str(out/'video.mp4')], check=True)
        print(out/'video.mp4')
    if errors: print('PAGE ERRORS:', *errors[:5], sep='\n ')
    b.close()
srv.shutdown()
