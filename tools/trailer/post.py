# Trailer editor: grades frames and adds the cut/impact effects, pipes to ffmpeg.
import json, sys, os, subprocess, math, random
import numpy as np
from PIL import Image, ImageFilter, ImageEnhance

src, outfile = sys.argv[1], sys.argv[2]
meta = json.load(open(os.path.join(src, 'meta.json')))
W, H = meta['W'], meta['H']
shots = meta['shots']; events = meta.get('events', [])
N = shots[-1]['start'] + shots[-1]['n']
FPS = 30
random.seed(7)

# ---------- schedule ----------
punch = np.zeros(N); ca = np.zeros(N); shake = np.zeros(N); flash = np.zeros(N); flashcol = [(255, 255, 255)] * N
whip = np.zeros(N); glitch = np.zeros(N); zoomb = np.zeros(N)

def impulse(arr, g, amp, decay, length):
    amp *= K if arr is not flash else 1
    for k in range(length):
        if 0 <= g + k < N: arr[g + k] = max(arr[g + k], amp * (decay ** k))

def fl(g, a, col=(255, 255, 255), frames=(1.0, 0.45, 0.15)):
    for k, m in enumerate(frames):
        if 0 <= g + k < N and a * m > flash[g + k]: flash[g + k] = a * m; flashcol[g + k] = col

S = {s['name']: s for s in shots}
cuts = {
    'perfect_throw': 'flash', 'triple_haul': 'punch', 'loot': 'whip', 'shark_crits': 'glitch', 'kill': 'flash',
    'rankup': 'whip', 'style_orbit': 'goldflash', 'underwater': 'whip', 'storm': 'glitch', 'island': 'whip', 'lunge': 'punch', 'end': 'bigflash',
    'mega_reveal': 'flash', 'glowup': 'whip', 'monster_haul': 'punch', 'legendary_loot': 'whip', 'style_swaps': 'goldflash',
    'elder_breach': 'flash', 'finale': 'flash',
    'giant_reveal': 'bigflash', 'giant_tower': 'punch', 'build_rush': 'whip'
}
K = float(os.environ.get('FX', '1.0'))
for name, kind in cuts.items():
    if name not in S: continue
    g = S[name]['start']
    if kind == 'flash': fl(g, 0.8, frames=(1.0, 0.3)); impulse(punch, g, 0.09, 0.7, 8); impulse(ca, g, 9, 0.65, 7)
    elif kind == 'bigflash': fl(g - 1, 0.5); fl(g, 1.0, frames=(1.0, 0.5, 0.18)); impulse(punch, g, 0.12, 0.72, 10); impulse(ca, g, 12, 0.7, 8)
    elif kind == 'goldflash': fl(g, 0.6, (255, 214, 140), (1.0, 0.3)); impulse(punch, g, 0.08, 0.7, 8)
    elif kind == 'punch': impulse(punch, g, 0.1, 0.68, 8); impulse(ca, g, 6, 0.6, 5)
    elif kind == 'whip':
        for k, a in [(-2, 0.45), (-1, 1.0), (0, 1.0), (1, 0.45)]:
            if 0 <= g + k < N: whip[g + k] = a
        impulse(punch, g, 0.06, 0.7, 6)
    elif kind == 'glitch': impulse(glitch, g, 1.0, 0.55, 5); impulse(ca, g, 14, 0.6, 6); impulse(punch, g, 0.07, 0.7, 6)

if 'giant_reveal' in S:
    g0 = S['giant_reveal']['start']
    for k, a in [(-6, 0.15), (-5, 0.3), (-4, 0.5), (-3, 0.7), (-2, 0.9), (-1, 1.0)]:
        if 0 <= g0 + k < N: zoomb[g0 + k] = a

for e in events:
    g, n = e['g'], e['n']
    if n == 'breach': impulse(shake, g, 16, 0.86, 22); impulse(ca, g, 10, 0.75, 10); impulse(punch, g, 0.06, 0.8, 10)
    elif n == 'perfect': fl(g, 0.35, (255, 226, 150)); impulse(punch, g, 0.08, 0.72, 8); impulse(ca, g, 7, 0.65, 6)
    elif n == 'haul': impulse(punch, g, 0.1, 0.72, 9); impulse(shake, g, 9, 0.75, 8); fl(g, 0.3, (255, 220, 150))
    elif n == 'crit': impulse(shake, g, 18, 0.74, 10); impulse(ca, g, 12, 0.7, 8); impulse(punch, g, 0.08, 0.7, 7); fl(g, 0.3, (255, 120, 80), (1.0, 0.3))
    elif n == 'hit': impulse(shake, g, 10, 0.72, 8); impulse(punch, g, 0.05, 0.7, 6)
    elif n == 'kill': impulse(shake, g, 20, 0.85, 16); fl(g, 0.5); impulse(ca, g, 14, 0.8, 12)
    elif n == 'levelup': fl(g, 0.32, (255, 214, 140), (1.0, 0.3)); impulse(punch, g, 0.1, 0.75, 10)
    elif n == 'loot': impulse(punch, g, 0.06, 0.72, 7)
    elif n == 'swap': fl(g, 0.42, (255, 240, 220), (1.0, 0.15)); impulse(punch, g, 0.06, 0.6, 5)
    elif n == 'build': impulse(punch, g, 0.045, 0.6, 4); fl(g, 0.18, (255, 236, 200), (1.0,))
    elif n == 'bolt': impulse(ca, g, 10, 0.7, 6); impulse(shake, g, 10, 0.7, 8)
    elif n == 'lunge': impulse(shake, g + 4, 22, 0.88, 18); impulse(ca, g + 4, 16, 0.8, 14); impulse(glitch, g + 9, 0.8, 0.6, 3)

# ---------- helpers ----------
yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
r = np.sqrt(((xx - W / 2) / (W / 2)) ** 2 + ((yy - H / 2) / (H / 2)) ** 2)
vign = (1.0 - 0.28 * np.clip(r - 0.55, 0, 1) ** 1.6)[..., None].astype(np.float32)

def scale_about(img, z, dx=0, dy=0):
    if z <= 1.0005 and dx == 0 and dy == 0: return img
    cw, ch = W / z, H / z
    cx, cy = W / 2 + dx, H / 2 + dy
    box = (cx - cw / 2, cy - ch / 2, cx + cw / 2, cy + ch / 2)
    return img.transform((W, H), Image.EXTENT, box, Image.BICUBIC)

def chroma(img, amt):
    # radial split; every channel is zoomed *in* so no empty borders appear
    if amt < 0.6: return img
    rch, gch, bch = img.split()
    k = amt / (W / 2)
    def zc(ch, z):
        cw, ch_ = W / z, H / z
        return ch.transform((W, H), Image.EXTENT, (W / 2 - cw / 2, H / 2 - ch_ / 2, W / 2 + cw / 2, H / 2 + ch_ / 2), Image.BICUBIC)
    return Image.merge('RGB', (zc(rch, 1 + 2 * k), zc(gch, 1 + k), bch))

def whipblur(img, a):
    arr = np.asarray(img).astype(np.float32); acc = np.zeros_like(arr); n = 9
    amp = int(W * 0.06 * a)
    for k in range(n):
        acc += np.roll(arr, int((k - n // 2) * amp / n), axis=1)
    return Image.fromarray((acc / n).astype(np.uint8))

def zoomblur(img, a):
    acc = np.zeros((H, W, 3), np.float32); n = 7
    for k in range(n):
        acc += np.asarray(scale_about(img, 1 + a * 0.22 * k / (n - 1))).astype(np.float32)
    return Image.fromarray((acc / n).astype(np.uint8))

def glitchify(img, a):
    arr = np.asarray(img).copy()
    rng = random.Random(int(a * 1000))
    for _ in range(int(6 + a * 10)):
        y0 = rng.randint(0, H - 20); h = rng.randint(6, int(H * 0.06)); off = int(rng.uniform(-1, 1) * W * 0.05 * a)
        arr[y0:y0 + h] = np.roll(arr[y0:y0 + h], off, axis=1)
    return Image.fromarray(arr)

def grade(img):
    img = ImageEnhance.Contrast(img).enhance(1.07)
    img = ImageEnhance.Color(img).enhance(1.12)
    arr = np.asarray(img).astype(np.float32) * vign
    return Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))

prev = None; first_graded = None
ff = subprocess.Popen(['ffmpeg', '-y', '-loglevel', 'error', '-f', 'rawvideo', '-pix_fmt', 'rgb24', '-s', f'{W}x{H}', '-r', str(FPS), '-i', '-',
                       '-an', '-c:v', 'libx264', '-preset', 'slow', '-crf', '18', '-maxrate', '15M', '-bufsize', '30M', '-pix_fmt', 'yuv420p', '-profile:v', 'high', '-movflags', '+faststart', outfile], stdin=subprocess.PIPE)
for g in range(N):
    p = os.path.join(src, f'{g:04d}.jpg')
    if os.path.exists(p): img = Image.open(p).convert('RGB'); prev = img
    else: img = prev
    if img.size != (W, H): img = img.resize((W, H), Image.LANCZOS)
    img = grade(img)
    if whip[g] > 0: img = whipblur(img, whip[g])
    if zoomb[g] > 0: img = zoomblur(scale_about(img, 1 + zoomb[g] * 0.25), zoomb[g])
    sh = shake[g] * (W / 1920)
    dx = random.uniform(-1, 1) * sh; dy = random.uniform(-1, 1) * sh
    z = 1 + punch[g] + (2.2 * sh / W if sh else 0) + 0.004
    img = scale_about(img, z, dx, dy)
    if ca[g] > 0: img = chroma(img, ca[g] * (W / 1920) * 1.6)
    if glitch[g] > 0.05: img = glitchify(img, glitch[g])
    img = img.filter(ImageFilter.UnsharpMask(radius=1.4, percent=55, threshold=2))
    if flash[g] > 0:
        arr = np.asarray(img).astype(np.float32); c = np.array(flashcol[g], np.float32)
        arr = arr * (1 - flash[g]) + c * flash[g]
        img = Image.fromarray(np.clip(arr, 0, 255).astype(np.uint8))
    if g == 0: first_graded = img.copy()
    ff.stdin.write(img.tobytes())
ff.stdin.close(); ff.wait()
if first_graded is not None: first_graded.save(outfile.replace('.mp4', '_frame0.png'))
print('wrote', outfile, N, 'frames')
