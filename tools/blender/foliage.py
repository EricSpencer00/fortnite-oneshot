"""Trees as trunk mesh + leaf cards. Card normals point out from the canopy centre so a
clump lights like one soft volume rather than a pile of planes."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
CELL = {'pine': (0, 0), 'cypress': (1, 0), 'olive': (0, 1), 'shrub': (1, 1)}
def cards(kind, blobs, seed, density, size, up=.35):
    """blobs: (centre, radii). Returns bake()-style dict, y-up."""
    rng = np.random.default_rng(seed); P, N, C, U, I = [], [], [], [], []; allc = np.mean([b[0] for b in blobs], 0); cx, cy = CELL[kind]
    lo = min(b[0][2] - b[1][2] for b in blobs); hi = max(b[0][2] + b[1][2] for b in blobs)
    for c, r in blobs:
        c = np.array(c, 'f'); r = np.array(r, 'f'); n = max(3, int(density * (r[0] * r[1] + r[1] * r[2] + r[0] * r[2])))
        for i in range(n):
            z = 1 - 2 * (i + .5) / n; t = i * 2.39996; d = np.array([math.sqrt(1 - z * z) * math.cos(t), math.sqrt(1 - z * z) * math.sin(t), z]); q = c + d * r * rng.uniform(.72, 1.0); s = size * rng.uniform(.75, 1.25)
            nn = d * .7 + rng.normal(size=3) * .45; nn /= np.linalg.norm(nn); a = np.cross(nn, [0, 0, 1.0]); a /= np.linalg.norm(a) + 1e-6; b = np.cross(a, nn)
            if kind != 'cypress': w = rng.uniform(0, 6.283); a, b = a * math.cos(w) + b * math.sin(w), b * math.cos(w) - a * math.sin(w)
            lit = d * .75 + (q - allc) / (np.linalg.norm(q - allc) + 1e-6) * .5 + np.array([0, 0, up]); lit /= np.linalg.norm(lit); k = len(P); h = (q[2] - lo) / (hi - lo); v = (.5 + .5 * h) * (.75 + .25 * max(0, d[2] + .3)) * rng.uniform(.88, 1.06)
            for x, y in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
                P.append(q + (a * x + b * y) * s); N.append(lit); C.append((min(1, v), h, rng.uniform(), 1)); U.append(((cx + .02 + .96 * (x + 1) / 2) / 2, 1 - (cy + .02 + .96 * (1 - y) / 2) / 2))
            I += [k, k + 1, k + 2, k, k + 2, k + 3]
    f = lambda a: np.stack([np.array(a)[:, 0], np.array(a)[:, 2], -np.array(a)[:, 1]], 1).astype('f'); return dict(pos=f(P), nrm=f(N), col=np.array(C, 'f'), uv=np.array(U, 'f'), idx=np.array(I, 'u4'))
def wood(name, paths, col=0x7b6450, n=8):
    m = Model(name)
    for p in paths: m.loft([(q[0], q[1], q[1], None) for q in p], col, n=n, rough=.95)
    return m
def build(seed=1):
    r = np.random.default_rng(seed); T = {}
    # umbrella pine: leaning bare trunk, wide flat crown (7.5 m)
    top = (.35, .1, 5.0); tr = [((0, 0, -.4), .34), ((.03, 0, .3), .25), ((.12, .03, 1.8), .2), ((.24, .02, 3.4), .17), (top, .13)]; br, bl = [], []
    for i in range(9): a = i * 2.4; l = .9 + .22 * i ** .7 * 1.05; e = (top[0] + math.cos(a) * l, top[1] + math.sin(a) * l, 5.75 + .25 * r.uniform() + (.35 if l < 1.6 else 0)); br.append([((.24, .02, 3.7 + .12 * i), .1), ((top[0] + math.cos(a) * l * .5, top[1] + math.sin(a) * l * .5, 5.0), .065), (e, .03)]); bl.append((e, (1.15, 1.15, .55)))
    bl.append(((top[0], top[1], 6.3), (1.4, 1.4, .6))); T['pine'] = (wood('pine_t', [tr] + br), 'pine', bl, 13, .5)
    # cypress: flame shape (8 m)
    bl = [((0, 0, z), (w, w, .95)) for z, w in ((1.1, .62), (2.1, .82), (3.2, .85), (4.3, .76), (5.4, .6), (6.4, .42), (7.2, .22))]; T['cypress'] = (wood('cypress_t', [[((0, 0, -.4), .2), ((0, 0, 1), .15), ((0, 0, 5), .06)]]), 'cypress', bl, 24, .42)
    # olive: gnarled fork, loose silver crown (4.8 m)
    P = [[((0, 0, -.4), .46), ((.02, .0, .25), .34), ((-.05, .05, .9), .28), ((-.45, .1, 1.7), .19), ((-.9, .1, 2.5), .1)], [((-.02, .03, .8), .24), ((.35, -.12, 1.6), .17), ((.85, -.3, 2.5), .09)], [((0, .05, .9), .2), ((.05, .55, 1.8), .13), ((.1, .95, 2.6), .07)]]
    T['olive'] = (wood('olive_t', P, 0x8a7a68), 'olive', [((-1.0, .1, 3.0), (1.15, 1.1, .85)), ((.95, -.35, 3.0), (1.15, 1.1, .85)), ((.1, 1.0, 3.1), (1.05, 1, .8)), ((.0, -.1, 3.75), (1.2, 1.15, .75)), ((-.1, -1.0, 2.8), (.9, .85, .65))], 14, .46)
    T['shrub'] = (None, 'shrub', [((0, 0, .5), (.8, .75, .55)), ((.55, .2, .4), (.55, .5, .45)), ((-.5, -.2, .38), (.55, .5, .42))], 34, .26)
    # bougainvillea: a sheet of blossom climbing a wall 3 m wide, 3.4 m tall (wall at y=0, facing -y)
    T['vine'] = (wood('vine_t', [[((.9, -.06, -.2), .05), ((.8, -.07, 1), .04), ((.3, -.08, 2.2), .03), ((-.6, -.08, 3.0), .015)], [((.8, -.07, 1), .03), ((1.1, -.08, 2.2), .02), ((.9, -.08, 3.1), .012)]]), 'shrub', [((.75, -.12, 1.2), (.38, .14, .5)), ((.8, -.14, 2.1), (.7, .2, .6)), ((.2, -.16, 2.7), (.8, .24, .5)), ((-.6, -.16, 3.0), (.7, .22, .38)), ((1.0, -.15, 3.0), (.55, .2, .45))], 30, .22)
    return T
if __name__ == '__main__':
    reset(); P = Pack('foliage')
    for k, (t, kind, bl, dens, sz) in build().items():
        if t: P.add(k + '_t', bake(t.object(60), ao=False))
        P.add(k + '_0', cards(kind, bl, 3, dens, sz)); P.add(k + '_1', cards(kind, bl, 4, dens * .28, sz * 1.75))
    P.save()
