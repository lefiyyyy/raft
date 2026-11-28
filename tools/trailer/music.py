# Trailer soundtrack (bonus "with sound" cut): 128.57 BPM electro-house drop
# synced to the edit's beat grid (14 frames per beat), plus game SFX on events.
import json, os, sys, subprocess, numpy as np

meta = json.load(open(sys.argv[1]))
out = sys.argv[2]
AUD = os.path.join(os.path.dirname(os.path.abspath(__file__)), '..', '..', 'public', 'audio') + os.sep
SR = 44100; FPS = 30
N_FR = meta['shots'][-1]['start'] + meta['shots'][-1]['n']
DUR = N_FR / FPS
L = int(DUR * SR) + SR
mix = np.zeros((L, 2), np.float32)
music = np.zeros((L, 2), np.float32)
rng = np.random.default_rng(3)
BEAT = 14 / FPS
S = {s['name']: s['start'] / FPS for s in meta['shots']}
DROP = S.get('giant_reveal', S.get('mega_reveal', S.get('perfect_throw', 48 / FPS)))  # first downbeat
UW0, UW1 = S['underwater'], S['storm']
END = S['end']

def t2i(t): return int(round(t * SR))
def load(name):
    raw = subprocess.run(['ffmpeg', '-v', 'error', '-i', AUD + name + '.mp3', '-f', 'f32le', '-ac', '2', '-ar', str(SR), '-'], capture_output=True).stdout
    return np.frombuffer(raw, np.float32).reshape(-1, 2).copy()
def put(buf, t, x, g=1.0):
    i = t2i(t)
    if i >= L: return
    n = min(len(x), L - i)
    if i < 0: x = x[-i:]; n = min(len(x), L); i = 0
    buf[i:i + n] += x[:n] * g
def sfx(name, t, g=1.0, rate=1.0):
    x = load(name)
    if rate != 1.0:
        idx = np.arange(0, len(x) - 1, rate); x = np.stack([np.interp(idx, np.arange(len(x)), x[:, c]) for c in range(2)], 1)
    put(mix, t, x.astype(np.float32), g)
def env(n, a, d): # attack / exp decay
    t = np.arange(n) / SR; e = np.minimum(1, t / max(a, 1e-4)) * np.exp(-t / d); return e.astype(np.float32)
def st(x, w=0.0): return np.stack([x * (1 - w), x * (1 + w)], 1).astype(np.float32)

# ---- instruments ----
def kick(g=1.0, big=False):
    n = int(0.5 * SR); t = np.arange(n) / SR
    f = 46 + 130 * np.exp(-t * 32) + (40 * np.exp(-t * 9) if big else 0)
    ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t * (5 if big else 7.5)) + 0.25 * rng.standard_normal(n) * np.exp(-t * 120)
    return st(np.tanh(x * 1.6) * g)
def clap(g=0.6):
    n = int(0.35 * SR); t = np.arange(n) / SR; x = rng.standard_normal(n)
    e = np.exp(-t * 22) + 0.6 * sum(np.exp(-np.maximum(0, t - k * 0.011) * 60) * (t >= k * 0.011) for k in range(3))
    X = np.fft.rfft(x * e); fr = np.fft.rfftfreq(n, 1 / SR); X *= np.exp(-((fr - 1600) / 1400) ** 2) + 0.3 * (fr > 3000)
    return st(np.fft.irfft(X, n) * g * 0.9, 0.15)
def hat(g=0.25, open_=False):
    n = int((0.22 if open_ else 0.05) * SR); t = np.arange(n) / SR; x = rng.standard_normal(n)
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(n, 1 / SR); X *= (fr > 7000); x = np.fft.irfft(X, n)
    return st(x * np.exp(-t * (14 if open_ else 70)) * g, 0.3)
def saw(freq, n, det=0.0):
    t = np.arange(n) / SR; return 2 * ((t * freq * (1 + det)) % 1) - 1
def supersaw(freqs, dur, g=0.12):
    n = int(round(dur * SR)); x = np.zeros(n)
    for f in freqs:
        for k, dt in enumerate([-0.011, -0.004, 0, 0.005, 0.012]): x += saw(f, n, dt) * (0.7 if k != 2 else 1)
    X = np.fft.rfft(x); fr = np.fft.rfftfreq(n, 1 / SR); X *= 1 / (1 + (fr / 4200) ** 2); x = np.fft.irfft(X, n)
    return x / (len(freqs) * 4) * g
def bass(freq, dur, g=0.55):
    n = int(dur * SR); t = np.arange(n) / SR
    x = np.sin(2 * np.pi * freq * t) + 0.35 * np.tanh(3 * np.sin(2 * np.pi * freq * t))
    return st(x * np.minimum(1, t / 0.005) * np.exp(-t * 2.2) * g)
def boom(g=1.0):
    n = int(2.6 * SR); t = np.arange(n) / SR
    f = 28 + 90 * np.exp(-t * 6); ph = 2 * np.pi * np.cumsum(f) / SR
    x = np.sin(ph) * np.exp(-t * 1.6) + 0.5 * rng.standard_normal(n) * np.exp(-t * 9)
    return st(np.tanh(x * 1.4) * g, 0.1)
def whoosh(dur=0.45, g=0.35, up=True):
    n = int(dur * SR); t = np.arange(n) / SR; x = rng.standard_normal(n)
    out = np.zeros(n); seg = 512
    for i in range(0, n, seg):
        k = i / n; fc = 400 + (6000 if up else 2500) * (k if up else 1 - k)
        X = np.fft.rfft(x[i:i + seg], seg); fr = np.fft.rfftfreq(seg, 1 / SR); X *= np.exp(-((fr - fc) / (fc * 0.6)) ** 2)
        out[i:i + seg] = np.fft.irfft(X, seg)[:len(out[i:i + seg])]
    e = np.sin(np.pi * np.clip(t / dur, 0, 1)) ** 1.5
    return st(out * e * g * 3, 0.25)
def riser(dur, g=0.25):
    n = int(dur * SR); t = np.arange(n) / SR
    f = 200 * (2 ** (t / dur * 3)); x = supersaw([1], n / SR, 1.0)
    ph = 2 * np.pi * np.cumsum(f) / SR; x = np.sin(ph) * 0.4 + 0.5 * rng.standard_normal(n) * (t / dur) ** 2 * 0.4
    return st(x * (t / dur) ** 1.6 * g, 0.2)

E = lambda m: 440 * 2 ** ((m - 69) / 12)
prog = [[64, 67, 71, 76], [60, 64, 67, 72], [67, 71, 74, 79], [62, 66, 69, 74]]  # Em C G D
roots = [40, 36, 43, 38]

# ---- intro: drone, breach impact, slow-mo, riser ----
n = t2i(DROP); t = np.arange(n) / SR
drone = (np.sin(2 * np.pi * E(28) * t) * 0.5 + supersaw([E(40), E(47)], n / SR, 0.5)) * np.minimum(1, t / 0.2)
put(music, 0, st(drone * 0.35, 0.1))
br = [e['g'] / FPS for e in meta['events'] if e['n'] == 'breach']
tb = br[0] if br else 11 / FPS
put(music, tb - 0.02, boom(0.6)); sfx('splash_big', tb, 1.0, 0.8); sfx('growl2', tb - 0.05, 0.9, 0.85)
put(music, DROP - 0.9, riser(0.9, 0.3)); put(music, DROP - 0.5, whoosh(0.5, 0.4))

# ---- main groove ----
def bar_events(b0, b1, lp=False, sparse=False):
    for b in range(b0, b1):
        t0 = DROP + b * BEAT
        if t0 >= END: break
        put(music, t0, kick(0.75 if not lp else 0.55))
        if b % 2 == 1 and not sparse: put(music, t0, clap(0.55))
        if not sparse:
            put(music, t0 + BEAT / 2, hat(0.16, open_=True))
            put(music, t0, hat(0.1)); put(music, t0 + BEAT / 4 * 3, hat(0.08))
        ch = (b // 4) % 4
        if not lp:
            for k in range(4):
                m = prog[ch][(k + b) % 4] + 12
                nn = int(BEAT / 4 * SR); tt = np.arange(nn) / SR
                pl = (np.sign(np.sin(2 * np.pi * E(m) * tt)) * 0.5 + np.sin(2 * np.pi * E(m) * 2 * tt) * 0.3) * np.exp(-tt * 18) * 0.06
                put(music, t0 + k * BEAT / 4, st(pl, 0.25 * (1 if k % 2 else -1)))
        put(music, t0 + BEAT / 2, bass(E(roots[ch] + 12), BEAT * 0.45, 0.3))
        put(music, t0, bass(E(roots[ch]), BEAT * 0.3, 0.22))
        if b % 1 == 0:
            stab = supersaw([E(m) for m in prog[ch]], BEAT * 0.42, 0.62 if not lp else 0.3)
            stab *= np.exp(-np.arange(len(stab)) / SR * 5)
            put(music, t0 + BEAT / 2, st(stab, 0.18))

nb = int((END - DROP) / BEAT) + 1
uw_b0 = int(round((UW0 - DROP) / BEAT)); uw_b1 = int(round((UW1 - DROP) / BEAT))
bar_events(0, uw_b0)
bar_events(uw_b0, uw_b1, lp=True, sparse=True)
bar_events(uw_b1, nb)

# underwater: muffle the music between UW0 and UW1
i0, i1 = t2i(UW0), t2i(UW1)
seg = music[i0:i1].copy()
for c in range(2):
    X = np.fft.rfft(seg[:, c]); fr = np.fft.rfftfreq(len(seg), 1 / SR); X *= 1 / (1 + (fr / 450) ** 4); seg[:, c] = np.fft.irfft(X, len(seg))
fade = np.ones(i1 - i0); r = int(0.05 * SR); fade[:r] = np.linspace(0, 1, r); fade[-r:] = np.linspace(1, 0, r)
music[i0:i1] = music[i0:i1] * (1 - fade[:, None]) + seg * fade[:, None] * 0.75
sfx('bubbles', UW0 + 0.05, 0.9); sfx('bubbles', UW0 + 0.6, 0.6, 0.8)

# stop before the lunge, then the final impact
lg = [e['g'] / FPS for e in meta['events'] if e['n'] == 'lunge']
if not lg and 'finale' in S:  # v3: the last big breach is in the finale
    lg = [e['g'] / FPS for e in meta['events'] if e['n'] == 'breach' and e['g'] / FPS > S['finale']]
if lg or 'lunge' in S:
    tl = lg[0] if lg else S['lunge'] + 14 / FPS
    gap0, gap1 = t2i(tl - 0.12), t2i(tl + 0.02)
    music[gap0:gap1] *= np.linspace(1, 0, gap1 - gap0)[:, None]
    put(music, tl - 0.45, riser(0.45, 0.35))
    put(music, tl + 0.12, boom(0.55)); sfx('growl1', tl + 0.05, 0.9, 0.9); sfx('splash_big', tl + 0.2, 0.9)
put(music, END, boom(0.6)); put(music, END, kick(0.8, big=True)); sfx('reveal_legend', END + 0.02, 0.6)
# ring out the last chord under the logo
ch = supersaw([E(m) for m in [52, 59, 64, 67, 71]], DUR - END + 0.6, 0.5)
ch *= np.exp(-np.arange(len(ch)) / SR * 1.4); put(music, END, st(ch, 0.2))

# ---- transitions ----
for name in ['loot', 'rankup', 'underwater', 'island', 'glowup', 'legendary_loot', 'build_rush']:
    if name in S: put(mix, S[name] - 0.28, whoosh(0.42, 0.45))
for name in ['perfect_throw', 'kill', 'style_orbit', 'storm', 'mega_reveal', 'style_swaps', 'elder_breach', 'finale', 'giant_tower']:
    if name in S: put(music, S[name], boom(0.18))

# ---- gameplay SFX on events ----
for e in meta['events']:
    t = e['g'] / FPS; n_ = e['n']
    if n_ == 'perfect': sfx('throw', t, 0.8); sfx('perfect', t + 0.02, 0.75)
    elif n_ == 'haul': sfx('combo', t, 0.85); sfx('pearl', t + 0.3, 0.5)
    elif n_ == 'loot': sfx('reveal_legend', t, 0.8); sfx('pearl', t + 0.45, 0.5)
    elif n_ in ('crit', 'hit'): sfx('hit', t, 0.9); sfx('woodhit1', t, 0.6, 0.8); sfx('growl1', t + 0.02, 0.35, 1.15)
    elif n_ == 'kill': sfx('growl2', t, 0.8, 0.8); sfx('splash_big', t + 0.15, 0.8); sfx('pearl', t + 0.4, 0.5)
    elif n_ == 'levelup': sfx('levelup2', t, 0.75)
    elif n_ == 'swap': sfx('equip', t, 0.55)
    elif n_ == 'build': sfx('hammer2', t, 0.6, 1.0 + (int(t * 30) % 3) * 0.06)
    elif n_ == 'breach' and t > 1.0: sfx('splash_big', t, 0.9, 0.8); sfx('growl2', t, 0.6, 0.9)
    elif n_ == 'bolt': sfx('thunder', t, 0.9)
if 'island' in S: sfx('gull1', S['island'] + 0.2, 0.5); sfx('gull1', S['island'] + 0.75, 0.35, 1.1)

# ---- sidechain pump on music ----
pump = np.ones(L, np.float32)
for b in range(nb):
    t0 = DROP + b * BEAT
    i = t2i(t0); n = t2i(BEAT * 0.6)
    if i + n < L: pump[i:i + n] = np.minimum(pump[i:i + n], 0.45 + 0.55 * (np.arange(n) / n) ** 0.6)
music[:, 0] *= pump; music[:, 1] *= pump

final = music * 0.8 + mix * 0.85
final = final[:t2i(DUR)]
fo = t2i(0.25); final[-fo:] *= np.linspace(1, 0, fo)[:, None]
rms = float(np.sqrt(np.mean(final ** 2)))
final = final * (0.15 / rms)
final = np.where(np.abs(final) > 0.7, np.sign(final) * (0.7 + 0.3 * np.tanh((np.abs(final) - 0.7) / 0.3)), final)
print('pre-limit peak', float(np.max(np.abs(final))), 'rms', float(np.sqrt(np.mean(final ** 2))))
subprocess.run(['ffmpeg', '-v', 'error', '-y', '-f', 'f32le', '-ar', str(SR), '-ac', '2', '-i', '-', '-af', 'alimiter=limit=0.89:level=false', '-c:a', 'aac', '-b:a', '192k', out], input=final.astype(np.float32).tobytes())
print('wrote', out, round(DUR, 2), 's')
