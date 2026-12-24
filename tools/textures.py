"""Procedural, seamless texture sets. name.webp = colour with cavity AO baked in;
name_n.webp = normal xy in rg, roughness in b."""
import numpy as np, os, sys, math
from PIL import Image, ImageDraw, ImageFilter
OUT = os.path.join(os.path.dirname(__file__), '..', 'assets', 'tex'); os.makedirs(OUT, exist_ok=True)
N = 1024; rng = np.random.default_rng(11); yy, xx = np.mgrid[0:N, 0:N] / N
def noise(beta=2.0, lo=1, hi=400, sx=1, sy=1, seed=0, n=N):
    r = np.random.default_rng(seed); f = np.fft.fft2(r.normal(size=(n, n))); k = np.fft.fftfreq(n) * n; kx, ky = np.meshgrid(k * sx, k * sy); q = np.hypot(kx, ky); q[0, 0] = 1
    m = (q >= lo) & (q <= hi); g = np.real(np.fft.ifft2(f * m / q ** (beta / 2 + .5))); g -= g.mean(); return g / (g.std() * 2.5 + 1e-9)
sm = lambda a, b, x: (lambda t: t * t * (3 - 2 * t))(np.clip((x - a) / (b - a), 0, 1))
def lin(h): return np.array([((h >> s) & 255) / 255 for s in (16, 8, 0)])
def mix(a, b, t): return a + (b - a) * t[..., None]
def save(name, col, h, rough, strength=2.0, q=82, size=N, height=False):
    gx = (np.roll(h, -1, 1) - np.roll(h, 1, 1)) * N / 2 * strength / 100; gy = (np.roll(h, -1, 0) - np.roll(h, 1, 0)) * N / 2 * strength / 100; l = np.sqrt(gx ** 2 + gy ** 2 + 1)
    nm = np.stack([-gx / l * .5 + .5, gy / l * .5 + .5, np.broadcast_to(np.clip(rough, 0, 1), h.shape)], -1)
    for a, s, qq, z in ((col, '', q, size), (nm, '_n', 80, 512)):
        if s and name in ('grass', 'sand', 'bark'): continue
        im = Image.fromarray((np.clip(a, 0, 1) * 255).astype('u1')); im = im.resize((z, z), Image.LANCZOS) if z != N else im; 
        if s and height:
            a8 = Image.fromarray((np.clip((h - h.min()) / (h.max() - h.min()), 0, 1) * 255).astype('u1')).resize(im.size, Image.LANCZOS); im = im.convert('RGBA'); im.putalpha(a8); im.save(f'{OUT}/{name}{s}.webp', quality=qq, alpha_quality=60, method=6, exact=True); continue
        im.save(f'{OUT}/{name}{s}.webp', quality=qq, method=6)
def voro(n, jit=.8, sx=1, sy=1, seed=1):
    r = np.random.default_rng(seed); gx, gy = n * sx, n * sy; P = (np.stack(np.meshgrid(np.arange(gx), np.arange(gy)), -1) + .5 + r.uniform(-.5, .5, (gy, gx, 2)) * jit); X, Y = xx * gx, yy * gy; ci, cj = X.astype(int), Y.astype(int)
    d1 = np.full((N, N), 9.); d2 = d1.copy(); idx = np.zeros((N, N), int)
    for a in range(-2, 3):
        for b in range(-2, 3):
            i, j = ci + a, cj + b; p = P[j % gy, i % gx] + np.stack([(i // gx) * gx, (j // gy) * gy], -1); d = np.hypot(p[..., 0] - X, p[..., 1] - Y); c = d < d1; d2 = np.where(c, d1, np.minimum(d2, d)); idx = np.where(c, (j % gy) * gx + i % gx, idx); d1 = np.where(c, d, d1)
    return d1, d2 - d1, idx, r.uniform(size=gx * gy)
def plaster():
    a, b, c = noise(2.2, 1, 60, seed=1), noise(1.6, 20, 300, seed=2), noise(2.4, 3, 80, 1, .3, seed=3)
    crack = 1 - sm(0, .005, np.abs(noise(2.6, 2, 40, seed=4))); crack *= sm(.25, .6, noise(2, 1, 6, seed=5)); h = a * .3 + b * .1 + c * .3 - crack * .4
    col = mix(np.ones(3) * .97, lin(0xe6dcc6), np.clip(.2 + a * .35 + c * .2, 0, 1)); col *= (1 - .3 * crack + b * .04)[..., None]; save('plaster', col, h, .86 + b * .08, .9)
def tiles():
    U, V = 8, 6; u = xx * U; v = yy * V; col = u.astype(int); fu = u % 1; off = (rng.uniform(-.09, .09, U))[col]; vv = (v + off) % V; row = vv.astype(int); fv = vv % 1  # v grows down-slope
    arch = np.sqrt(np.clip(1 - ((fu - .5) / .5) ** 2, 0, 1)); h = arch * .75 + fv * .32 + noise(1.6, 10, 200, seed=6) * .05; r = rng.uniform(size=(V, U))[row, col]; r2 = rng.uniform(size=(V, U))[row, col]
    c = mix(mix(lin(0xb4573a), lin(0xd48a5c), r), np.ones(3) * lin(0x8c4632), (r2 > .82) * .8); c = mix(c, lin(0xe2b58c), np.clip(noise(2, 2, 60, seed=7) * .4 - .05, 0, .5)); ao = (.42 + .58 * arch ** .8) * (1 - .55 * sm(.16, 0, fv)); c = c * ao[..., None] * (1 + noise(1.5, 30, 300, seed=8) * .08)[..., None]; save('tiles', c, h, .78 + r * .1, 5)
def cobble():
    d, e, i, r = voro(9, .75, seed=3); k = sm(.02, .2, e); h = k * .5 + (1 - d) * .25 * k + noise(1.7, 10, 250, seed=9) * .06; c = mix(lin(0xb7a88c), lin(0xd6c8ab), r[i]); c = mix(c, lin(0x9f9684), (r[(i * 7) % len(r)] > .75) * .7); c = mix(lin(0x7f7054), c, k) * (.8 + .2 * k + noise(1.6, 8, 200, seed=10) * .1)[..., None]; save('cobble', c, h, .82 - k * .14, 3, height=True)
def grass():
    a, b, c = noise(2, 2, 40, seed=12), noise(1.3, 40, 400, 1, .35, seed=13), noise(1.3, 40, 400, .35, 1, seed=14); t = np.clip(.5 + a * .35 + (b + c) * .28, 0, 1); col = mix(lin(0x5f7434), lin(0xa3ab58), t); col = mix(col, lin(0xc2b276), np.clip(noise(2, 2, 30, seed=15) * .8 - .25, 0, .6)); save('grass', col * (.86 + .28 * t)[..., None], (b + c) * .5, .92, 1.6)
def soil():
    d, e, i, r = voro(26, .9, seed=5); a = noise(2, 2, 200, seed=16); p = sm(.3, .12, d) * (r[i] > .55); c = mix(lin(0xa88760), lin(0xcbb08a), np.clip(.5 + a * .5, 0, 1)); c = mix(c, lin(0xd8cbb2), p * .7) * (1 + noise(1.4, 30, 400, seed=17) * .1)[..., None]; save('soil', c, a * .3 + p * .5, .93, 2.2)
def sand():
    w = np.sin((yy * 22 + noise(2.6, 1, 8, seed=18) * .9) * 2 * np.pi); a = noise(1.4, 20, 400, seed=19); c = mix(lin(0xdcc79a), lin(0xf0e0ba), .5 + w * .2 + a * .2); save('sand', c, w * .16 + a * .08, .9, 1.6)
def cliff():
    a, b = noise(2.2, 1, 40, .45, 1.6, seed=20), noise(1.8, 4, 300, seed=21); rid = 1 - np.abs(noise(2.3, 2, 60, .8, 1.3, seed=22)) * 2; st = np.sin((yy * 9 + a * .8) * 2 * np.pi); h = rid * .5 + st * .15 + b * .2 + a * .3; t = np.clip(.45 + h * .4, 0, 1); c = mix(lin(0x86765f), lin(0xd3c3a3), t); c = mix(c, lin(0xb98e62), np.clip(a * .6, 0, .5)); save('cliff', c * (.72 + .4 * t)[..., None], h, .9, 3.4)
def planks():
    n = 5; k = (yy * n).astype(int); fy = yy * n % 1; s = rng.uniform(size=n)[k]; gr = noise(1.9, 2, 400, .12, 1.8, seed=23); e = sm(0, .05, fy) * sm(1, .95, fy); jx = (xx + s) % 1; j = 1 - sm(.006, .0, np.abs(jx - .5)); knot = np.exp(-((jx - .25) ** 2 * 900 + (fy - .5) ** 2 * 30)); c = mix(lin(0xa57848), lin(0xcfa46c), np.clip(.5 + gr * .45 + (s - .5) * .7 - knot * .5, 0, 1)); m = e * j; save('planks', c * (.35 + .65 * m)[..., None], m * .6 + gr * .14, .72 + gr * .06, 2.6)
def blocks():
    V = 6; r = (yy * V).astype(int); fy = yy * V % 1; w = 4; x = xx * w + (r % 2) * .5; ci = x.astype(int) % w; fx = x % 1; e = sm(0, .045, fx) * sm(1, .955, fx) * sm(0, .07, fy) * sm(1, .93, fy); q = rng.uniform(size=(V, w))[r, ci]; b = noise(1.8, 4, 300, seed=24); c = mix(lin(0xbcae92), lin(0xddd0b5), np.clip(q + b * .2, 0, 1)); save('blocks', c * (.55 + .45 * e + b * .07)[..., None], e * .6 + b * .15, .88, 2.8)
def sheet():
    w = np.sin(xx * 16 * 2 * np.pi); b = noise(1.8, 2, 200, seed=25); rust = np.clip(noise(2, 2, 40, seed=26) * 1.2 - .3, 0, 1); c = mix(lin(0x7fa3a2), lin(0x9dbab4), np.clip(.5 + b * .4, 0, 1)); c = mix(c, lin(0xa4623a), rust * .8) * (.82 + .18 * w)[..., None]; save('sheet', c, w * .35 + b * .05, .42 + rust * .45, 3)
def bark():
    a = noise(1.9, 3, 300, 1.6, .28, seed=27); rid = 1 - np.abs(a) * 2; c = mix(lin(0x5a4634), lin(0xa08466), np.clip(.45 + rid * .4, 0, 1)); save('bark', c, rid * .7, .93, 4, size=512)
def brick():
    V = 12; r = (yy * V).astype(int); fy = yy * V % 1; w = 5; x = xx * w + (r % 2) * .5; ci = x.astype(int) % w; fx = x % 1; wob = noise(1.8, 6, 200, seed=31) * .05; e = sm(.0, .07, fx + wob) * sm(1, .93, fx + wob) * sm(0, .16, fy + wob) * sm(1, .84, fy + wob); q = rng.uniform(size=(V, w))[r, ci]; b = noise(1.7, 6, 400, seed=32)
    c = mix(mix(lin(0xa4583c), lin(0xc98a62), q), lin(0x7a3f2e), (q > .8) * .6) * (1 + b * .16)[..., None]; c = mix(lin(0xb9ab92) * .85, c, e); save('brick', c, e * .6 + b * .2, .9, 3)
def cloth():  # fabric: weave plus soft folds (normal only)
    wv = np.sin(xx * 2 * np.pi * 128) * np.sin(yy * 2 * np.pi * 128) * .035; f = noise(2.8, 2, 24, 1, .45, seed=33); rid = 1 - np.abs(noise(2.6, 2, 18, .5, 1.2, seed=34)) * 1.6; h = f * .35 + rid * .35 + wv; save('cloth', np.ones((N, N, 3)), h, .8 + wv * 2, 1.5); os.remove(f'{OUT}/cloth.webp')
def detail():  # r: broad mottling, g: fine grain, b: streaks and scratches
    a, b = noise(2, 1, 24, seed=35), noise(1.2, 16, 256, seed=36); st = noise(1.6, 2, 300, 3.2, .22, seed=37)
    Image.fromarray((np.clip(np.stack([a, b, st], -1) * .5 + .5, 0, 1) * 255).astype('u1')).resize((512, 512), Image.LANCZOS).save(f'{OUT}/detail.webp', quality=88, method=6)
# --- leaf cards: 2x2 atlas (pine, cypress, olive, blossom shrub). colour is near-white luminance, tinted in game
def leaves():
    S = 1024; im = Image.new('RGBA', (S * 2, S * 2), (110, 120, 90, 0)); r = np.random.default_rng(5)
    def leaf(d, x, y, a, l, w, v):
        ca, sa = math.cos(a), math.sin(a); P = [(t, math.sin(math.pi * t ** .8) * w) for t in np.linspace(0, 1, 9)]; f = lambda t, k: (x + ca * t * l - sa * k, y + sa * t * l + ca * k); c = tuple(int(255 * min(1, q * v)) for q in (.86, .95, .74)); dk = tuple(int(q * .82) for q in c)
        d.polygon([f(t, k) for t, k in P] + [f(t, 0) for t, _ in P[::-1]], fill=c + (255,)); d.polygon([f(t, -k) for t, k in P] + [f(t, 0) for t, _ in P[::-1]], fill=dk + (255,))
    for q, kind in enumerate(('pine', 'cypress', 'olive', 'shrub')):
        L = Image.new('RGBA', (S, S), (0, 0, 0, 0)); d = ImageDraw.Draw(L); c = S / 2
        if kind == 'pine':
            for k in range(80):
                a0 = r.uniform(0, 6.283); rr = S * .33 * math.sqrt(r.uniform()); bx, by = c + math.cos(a0) * rr, c + math.sin(a0) * rr; v = .55 + .45 * k / 34; ba = a0 + r.uniform(-.6, .6)
                for i in range(46): a = ba + r.normal() * .75; l = r.uniform(70, 135); d.line([(bx, by), (bx + math.cos(a) * l, by + math.sin(a) * l)], fill=tuple(int(255 * v * r.uniform(.8, 1) * z) for z in (.84, .97, .72)) + (255,), width=5)
        elif kind == 'cypress':
            for k in range(520): a0 = r.uniform(0, 6.283); rr = S * .36 * math.sqrt(r.uniform()); leaf(d, c + math.cos(a0) * rr, c + math.sin(a0) * rr, -math.pi / 2 + r.normal() * .45, r.uniform(60, 110), r.uniform(9, 15), .5 + .5 * k / 240)
        else:
            n = 330 if kind == 'olive' else 240
            for k in range(n): a0 = r.uniform(0, 6.283); rr = S * .33 * math.sqrt(r.uniform()); leaf(d, c + math.cos(a0) * rr, c + math.sin(a0) * rr, a0 + r.normal() * .8, r.uniform(95, 150) if kind == 'olive' else r.uniform(90, 130), r.uniform(13, 19) if kind == 'olive' else r.uniform(24, 34), .5 + .5 * k / n)
            if kind == 'shrub':
                for k in range(60):
                    a0 = r.uniform(0, 6.283); rr = S * .34 * math.sqrt(r.uniform()); x, y = c + math.cos(a0) * rr, c + math.sin(a0) * rr; s = r.uniform(15, 24)
                    for p in range(5): t = p * 1.257 + a0; d.ellipse([x + math.cos(t) * s * .7 - s * .6, y + math.sin(t) * s * .7 - s * .6, x + math.cos(t) * s * .7 + s * .6, y + math.sin(t) * s * .7 + s * .6], fill=(255, int(r.uniform(90, 130)), int(r.uniform(150, 190)), 255))
                    d.ellipse([x - 6, y - 6, x + 6, y + 6], fill=(255, 220, 120, 255))
        im.paste(L, ((q % 2) * S, (q // 2) * S))
    im = im.resize((S, S), Image.LANCZOS); a = np.array(im).astype('f'); al = a[..., 3:] / 255; blur = np.array(Image.fromarray((a[..., :3] * al).astype('u1')).filter(ImageFilter.GaussianBlur(12))).astype('f'); wb = np.array(Image.fromarray((al[..., 0] * 255).astype('u1')).filter(ImageFilter.GaussianBlur(12))).astype('f')[..., None] / 255
    rgb = np.where(al > .5, a[..., :3], blur / np.maximum(wb, .02)); Image.fromarray(np.concatenate([np.clip(rgb, 0, 255), a[..., 3:]], -1).astype('u1')).save(f'{OUT}/leaves.webp', quality=82, alpha_quality=80, method=6, exact=True)
if __name__ == '__main__':
    for f in (plaster, tiles, cobble, grass, soil, sand, cliff, planks, blocks, sheet, bark, brick, cloth, detail, leaves): f()
    fs = sorted(os.listdir(OUT)); print(sum(os.path.getsize(f'{OUT}/{f}') for f in fs) // 1024, 'KB')
    if len(sys.argv) > 1:
        W = Image.new('RGB', (1600, 1200), (90, 130, 170)); k = 0
        for f in fs:
            if '_n' in f and 'cloth' not in f: continue
            im = Image.open(f'{OUT}/{f}').convert('RGBA').resize((400, 400)); W.paste(im, ((k % 4) * 400, (k // 4) * 400), im); k += 1
        W.save(sys.argv[1])
