"""Weapons, props, the drop plane, landmarks and the house kit."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *
GUN, DARK, STEEL, WOOD, BRASS = 0x34383c, 0x1f2224, 0x8d9296, 0x7a4a2a, 0xc79a4b
ACC = (0.02, 0.9, 0.02)  # keyed green: replaced by the rarity colour in game
pi = math.pi; X = (0, pi / 2, 0); Yr = (pi / 2, 0, 0)

# Weapons point along -y (forward in game), origin at the pistol grip.
def grip(m, y=.02, z=-.055, col=DARK): m.box((.032, .046, .11), (0, y, z), col, rot=(-.28, 0, 0), bevel=.009, seg=3, rough=.75); m.loft([((0, y - .03, -.018), .004, .004, None), ((0, y - .062, -.022), .004, .004, None), ((0, y - .07, -.004), .004, .004, None)], DARK, n=6, metal=True, rough=.4)
def sight(m, y, z, r=.02): m.cyl(r, .1, (0, y, z), GUN, rot=Yr, n=16, bevel=.003, metal=True, rough=.4); m.cyl(r * 1.25, .02, (0, y - .045, z), DARK, rot=Yr, n=16, bevel=.003); m.cyl(r * .85, .102, (0, y, z), 0x3aa7c9, rot=Yr, n=14, rough=.08); m.box((.018, .05, .02), (0, y, z - r - .006), GUN, metal=True, rough=.4)
def ar():
    m = Model('ar'); grip(m)
    m.box((.046, .27, .062), (0, -.03, .034), GUN, bevel=.008, metal=True, rough=.42); m.box((.05, .13, .05), (0, .15, .024), DARK, bevel=.01)
    m.box((.044, .17, .085), (0, .255, .006), ACC, rot=(.09, 0, 0), bevel=.014, seg=3, rough=.6); m.box((.046, .02, .1), (0, .345, -.002), DARK, bevel=.007)
    m.box((.05, .24, .052), (0, -.275, .036), ACC, bevel=.012, seg=3, rough=.6)
    for i in range(5): m.box((.054, .022, .014), (0, -.19 - i * .042, .044), DARK, bevel=.003)
    m.cyl(.011, .2, (0, -.48, .04), STEEL, rot=Yr, n=12, metal=True, rough=.35); m.cyl(.018, .07, (0, -.585, .04), DARK, rot=Yr, n=12, bevel=.004, metal=True)
    m.box((.032, .06, .15), (0, -.085, -.065), DARK, rot=(.2, 0, 0), bevel=.007); m.box((.034, .062, .03), (0, -.1, -.135), GUN, rot=(.2, 0, 0), bevel=.006, metal=True)
    m.box((.02, .3, .012), (0, -.05, .071), DARK, bevel=.002); sight(m, -.03, .105); m.box((.012, .02, .045), (0, -.37, .085), DARK, bevel=.003); return m
def smg():
    m = Model('smg'); grip(m, .03)
    m.box((.05, .3, .07), (0, -.05, .034), GUN, bevel=.018, seg=3, metal=True, rough=.4); m.box((.054, .12, .045), (0, -.15, .02), ACC, bevel=.012, seg=3, rough=.6)
    m.cyl(.0135, .1, (0, -.24, .038), DARK, rot=Yr, n=12, metal=True, rough=.4); m.box((.03, .044, .2), (0, -.105, -.09), DARK, rot=(.06, 0, 0), bevel=.007); m.box((.038, .05, .03), (0, -.1, -.19), ACC, bevel=.008, rough=.6)
    for s in (-1, 1): m.cyl(.006, .2, (.02 * s, .19, .04), STEEL, rot=Yr, n=8, metal=True, rough=.35)
    m.box((.052, .02, .09), (0, .295, .02), DARK, bevel=.008); m.box((.016, .025, .025), (0, -.17, .082), DARK, bevel=.003); m.box((.022, .03, .02), (0, .06, .079), DARK, bevel=.003); return m
def shotgun():
    m = Model('shotgun'); grip(m, .04, col=WOOD)
    m.box((.048, .24, .07), (0, -.03, .03), GUN, bevel=.012, seg=3, metal=True, rough=.38); m.cyl(.0165, .56, (0, -.42, .046), STEEL, rot=Yr, n=16, metal=True, rough=.3); m.cyl(.015, .46, (0, -.37, .012), GUN, rot=Yr, n=14, metal=True, rough=.4)
    m.box((.056, .17, .052), (0, -.33, .012), ACC, bevel=.016, seg=3, rough=.6)
    for i in range(5): m.box((.06, .011, .04), (0, -.27 - i * .03, .008), DARK, bevel=.004)
    m.loft([((0, .08, .03), .021, .03, None, 3), ((0, .14, .015), .02, .03, None, 3), ((0, .24, -.012), .022, .045, None, 3), ((0, .34, -.03), .023, .062, None, 3)], WOOD, n=14, up=(0, 0, 1), rough=.5); m.box((.046, .02, .125), (0, .345, -.03), DARK, bevel=.008)
    for i in range(4): m.cyl(.0095, .045, (.03, .01 - i * .024, .034), 0xb03a2e, n=10); m.cyl(.0098, .012, (.03, .01 - i * .024, .012), BRASS, n=10, metal=True, rough=.3)
    m.sph(.007, (0, -.69, .067), BRASS, u=8, v=6, metal=True, rough=.3); return m
def sniper():
    m = Model('sniper'); grip(m, .05, col=DARK)
    m.loft([((0, -.36, .01), .022, .02, None, 3), ((0, -.2, .008), .026, .028, None, 3), ((0, .02, .008), .026, .032, None, 3), ((0, .12, -.002), .022, .03, None, 3), ((0, .24, -.012), .024, .052, None, 3), ((0, .37, -.02), .024, .062, None, 3)], ACC, n=14, up=(0, 0, 1), rough=.55); m.box((.046, .02, .125), (0, .375, -.02), DARK, bevel=.008); m.box((.036, .13, .03), (0, .25, .046), DARK, bevel=.012, seg=3)
    m.cyl(.02, .3, (0, -.06, .046), GUN, rot=Yr, n=14, metal=True, rough=.35); m.cyl(.0125, .62, (0, -.5, .046), GUN, rot=Yr, n=14, metal=True, rough=.35); m.box((.034, .085, .034), (0, -.83, .046), DARK, bevel=.008, metal=True, rough=.4)
    m.cyl(.021, .24, (0, -.03, .11), DARK, rot=Yr, n=18, rough=.5); m.cyl(.031, .08, (0, -.17, .11), DARK, rot=Yr, n=18, bevel=.004, rough=.5); m.cyl(.027, .05, (0, .1, .11), DARK, rot=Yr, n=18, bevel=.004, rough=.5); m.cyl(.027, .082, (0, -.17, .11), 0x5a3fa8, rot=Yr, n=16, rough=.05)
    for y in (-.09, .04): m.box((.018, .022, .045), (0, y, .078), GUN, bevel=.003, metal=True, rough=.4)
    m.cyl(.006, .055, (.036, .045, .03), STEEL, rot=(0, 1.9, 0), n=8, metal=True, rough=.3); m.sph(.012, (.064, .045, .02), DARK, u=10, v=8); m.box((.03, .07, .06), (0, -.07, -.04), DARK, bevel=.006)
    for s in (-1, 1): m.cyl(.006, .22, (.03 * s, -.36, -.08), STEEL, rot=(.35, .28 * s, 0), n=8, metal=True, rough=.35)
    return m
def pistol():
    m = Model('pistol'); grip(m, .025, -.05); m.box((.034, .2, .036), (0, -.055, .036), ACC, bevel=.006, seg=3, metal=True, rough=.35); m.box((.031, .17, .022), (0, -.045, .01), DARK, bevel=.005)
    for i in range(5): m.box((.0365, .005, .026), (0, .012 + i * .009, .038), DARK, bevel=.001)
    m.cyl(.009, .03, (0, -.158, .036), STEEL, rot=Yr, n=10, metal=True, rough=.3); m.box((.006, .012, .01), (0, -.14, .058), DARK, bevel=.002); m.box((.02, .012, .01), (0, .03, .058), DARK, bevel=.002); return m
def pickaxe():
    m = Model('pickaxe'); m.loft([((0, .14, 0), .017, .02, None), ((0, .1, 0), .015, .018, None), ((0, -.3, 0), .014, .018, None), ((0, -.56, 0), .018, .022, None)], WOOD, n=12, up=(0, 0, 1), rough=.55)
    for y in (.08, .05, .02, -.01): m.cyl(.0185, .022, (0, y, 0), 0x35564f, rot=Yr, n=12)
    m.box((.05, .075, .07), (0, -.52, 0), GUN, bevel=.012, seg=3, metal=True, rough=.4)
    m.loft([((0, -.52, .02), .02, .028, None, 3), ((0, -.525, .13), .017, .026, None, 3), ((0, -.5, .23), .011, .018, None, 3), ((0, -.45, .31), .003, .004, None, 3)], STEEL, n=10, metal=True, rough=.28)
    m.loft([((0, -.52, -.02), .02, .028, None, 3), ((0, -.525, -.1), .018, .03, None, 3), ((0, -.52, -.17), .008, .05, None, 3), ((0, -.515, -.21), .002, .06, None, 3)], STEEL, n=10, metal=True, rough=.28); return m
def bandage():
    m = Model('bandage'); m.cyl(.05, .07, (0, 0, .02), 0xeee6d2, rot=X, n=20, bevel=.006, rough=.95); m.cyl(.02, .074, (0, 0, .02), 0xb9a98a, rot=X, n=14); m.box((.066, .012, .07), (0, -.05, -.006), 0xeee6d2, bevel=.004, rough=.95); m.box((.03, .1, .003), (0, 0, .071), 0xc2402e, bevel=0, smooth=False); return m
def medkit():
    m = Model('medkit'); m.box((.3, .11, .2), (0, 0, .06), 0xd9d2c0, bevel=.028, seg=4, rough=.6); m.box((.306, .116, .022), (0, 0, .085), 0xb23a2a, bevel=.008)
    m.box((.03, .118, .1), (0, 0, .045), 0xb23a2a, bevel=.004); m.box((.1, .118, .03), (0, 0, .045), 0xb23a2a, bevel=.004); m.box((.1, .026, .02), (0, 0, .19), DARK, bevel=.008)
    for x in (-.045, .045): m.box((.016, .024, .04), (x, 0, .173), DARK, bevel=.005)
    return m
def shield():
    m = Model('shield'); m.loft([((0, 0, -.06), .045, .045, None), ((0, 0, -.052), .058, .058, None), ((0, 0, .04), .06, .06, None), ((0, 0, .075), .05, .05, None), ((0, 0, .1), .024, .024, None), ((0, 0, .13), .022, .022, None)], 0x2fb6d8, n=20, rough=.1)
    m.cyl(.027, .035, (0, 0, .145), WOOD, n=14, bevel=.005); m.cyl(.0615, .02, (0, 0, .02), BRASS, n=20, metal=True, rough=.3); m.cyl(.059, .012, (0, 0, -.045), BRASS, n=20, metal=True, rough=.3); return m
def ammobox():
    m = Model('ammobox'); m.box((.3, .17, .17), (0, 0, .09), ACC, bevel=.012, rough=.6); m.box((.312, .182, .035), (0, 0, .172), DARK, bevel=.01); m.box((.1, .02, .014), (0, 0, .198), STEEL, bevel=.004, metal=True, rough=.4)
    for x in (-.1, .1): m.box((.02, .186, .1), (x, 0, .11), DARK, bevel=.004)
    return m
def matpile():
    m = Model('matpile')
    for i in range(3):
        for j in range(3 - i): m.box((.44, .11, .06), (0, (j - (2 - i) / 2) * .125, .035 + i * .065), ACC, rot=(0, 0, .05 * (j - i)), bevel=.01, rough=.8)
    m.box((.03, .4, .012), (.1, 0, .2), DARK, bevel=.003); return m

# --- props (z up, y-forward irrelevant) -------------------------------------------------
def chest():
    m = Model('chest'); m.box((1.1, .68, .5), (0, 0, .27), 0x5b3a22, bevel=.03, seg=3, rough=.6)
    for x in (-.42, .42): m.box((.1, .72, .54), (x, 0, .27), BRASS, bevel=.014, metal=True, rough=.32)
    m.box((1.14, .72, .06), (0, 0, .05), BRASS, bevel=.014, metal=True, rough=.32); m.box((1.02, .6, .03), (0, 0, .51), 0xffc84a, bevel=0, rough=.3); return m
def chestlid():  # pivots on its back edge at the origin
    m = Model('chestlid'); R = [((x, -.34, 0), .34, .2, None, 2.6) for x in (-.55, -.54, .54, .55)]; m.loft([((-.55, -.34, .01), .33, .2, None, 2.6), ((-.535, -.34, .01), .345, .215, None, 2.6), ((.535, -.34, .01), .345, .215, None, 2.6), ((.55, -.34, .01), .33, .2, None, 2.6)], 0x6b4427, n=24, up=(0, 0, 1), rough=.6)
    m.v = [(x, y, max(0, z)) for x, y, z in m.v]
    for x in (-.42, .42): s = m.n; m.loft([((x - .05, -.34, .01), .36, .23, None, 2.6), ((x + .05, -.34, .01), .36, .23, None, 2.6)], BRASS, n=24, up=(0, 0, 1), metal=True, rough=.32); m.v[s:] = [(a, b, max(0, c)) for a, b, c in m.v[s:]]
    m.box((.16, .06, .16), (0, -.7, .02), BRASS, bevel=.02, metal=True, rough=.3); m.cyl(.025, .07, (0, -.71, .02), DARK, rot=Yr, n=12); return m
def crate():
    m = Model('crate'); s = 1.16; m.box((s - .1,) * 3, (0, 0, .58), 0xc79a64, bevel=.01, rough=.85)
    for a in (-1, 1):
        for b in (-1, 1): e = (s - .1) / 2; m.box((.12, .12, s), (a * e, b * e, .58), 0xa9794a, bevel=.015, seg=1, rough=.85); m.box((s, .12, .12), (0, a * e, .58 + b * e), 0xa9794a, bevel=.015, seg=1, rough=.85); m.box((.12, s, .12), (a * e, 0, .58 + b * e), 0xa9794a, bevel=.015, seg=1, rough=.85)
    for a in (-1, 1): m.box((1.3, .03, .1), (0, a * .545, .58), 0xb58550, rot=(0, .78, 0), bevel=.008); m.box((.03, 1.3, .1), (a * .545, 0, .58), 0xb58550, rot=(.78, 0, 0), bevel=.008)
    return m
def car(name='car', body=ACC):  # tiny old two-box city car, length along x to match its collider
    m = Model(name); L = lambda x, w, z0, z1, e=4: ((x, 0, (z0 + z1) / 2), w, (z1 - z0) / 2, None, e)
    m.loft([L(-1.98, .74, .42, .72), L(-1.93, .84, .34, .86), L(-1.4, .9, .28, .94), L(0, .92, .26, .95), L(1.3, .9, .28, .9), L(1.82, .84, .34, .82), L(1.93, .7, .42, .7)], body, n=28, up=(0, 0, 1), rough=.28)
    m.loft([L(-1.62, .7, .86, 1.1), L(-1.34, .76, .84, 1.5), L(-.95, .77, .84, 1.62), L(.1, .77, .84, 1.62), L(.45, .75, .84, 1.5), L(.95, .74, .84, .98)], 0x1a2a30, n=28, up=(0, 0, 1), rough=.08)
    m.loft([L(-1.38, .7, 1.48, 1.56), L(-1.0, .775, 1.56, 1.67), L(.1, .775, 1.56, 1.67), L(.4, .7, 1.48, 1.56)], body, n=28, up=(0, 0, 1), rough=.28)
    for y in (-1, 1):
        for x, t in ((-.45, 0), (.62, -.62), (-1.45, .35)): m.box((.07, .05, .8), (x, .755 * y, 1.22), body, rot=(0, t, 0), bevel=.012, rough=.28)
        m.box((.16, .03, .035), (-.2, .925 * y, .78), STEEL, bevel=.01, metal=True, rough=.25)
        for x in (-1.22, 1.2): m.cyl(.45, .1, (x, .86 * y, .42), DARK, rot=Yr, n=28); m.cyl(.36, .24, (x, .84 * y, .36), 0x1c1c1c, rot=Yr, n=24, bevel=.05, rough=.9); m.cyl(.2, .26, (x, .85 * y, .36), STEEL, rot=Yr, n=18, bevel=.02, metal=True, rough=.3)
        m.sph(.13, (1.86, .58 * y, .66), 0xf4ecd0, scale=(.45, 1, 1), rough=.1); m.cyl(.15, .06, (1.83, .58 * y, .66), STEEL, rot=X, n=18, metal=True, rough=.2); m.box((.04, .2, .11), (-1.96, .6 * y, .64), 0xb02418, bevel=.012, rough=.2)
    for x in (-2.02, 1.99): m.box((.08, 1.66, .1), (x, 0, .42), STEEL, bevel=.03, seg=3, metal=True, rough=.2)
    m.box((.02, .5, .14), (1.95, 0, .6), DARK, bevel=.004); m.box((1.0, .9, .03), (-.45, 0, 1.7), WOOD, bevel=.01)
    for x, y, w, h, c in ((-.7, -.15, .5, .26, 0x8b5a34), (-.2, .15, .42, .2, 0x35564f)): m.box((w, .5, h), (x, y, 1.72 + h / 2), c, bevel=.03, seg=3); m.box((.04, .52, h + .02), (x - .1, y, 1.72 + h / 2), 0x3a2a20, bevel=.006)
    return m
def boat():
    m = Model('boat'); R = []
    for t in np.linspace(0, 1, 9): w = .82 * (1 - max(0, (t - .45) / .55) ** 2.2) * (.82 + .18 * min(1, t * 4)); R.append(((0, 1.9 - t * 4.2, .36 + .22 * t ** 3), max(w, .03), .36 + .05 * t, None, 2.6))
    m.loft(R, 0xe9e2d0, n=24, up=(0, 0, 1), rough=.5); m.v = [(x, y, min(z, .58 + .2 * max(0, (1.9 - y) / 4.2) ** 2.5)) for x, y, z in m.v]
    for y in (1.1, .1, -.8): m.box((1.4 - abs(y) * .15, .26, .05), (0, y, .6), 0x9c6b3e, bevel=.012)
    s = m.n; m.loft([(r[0][:2] + (.6 + .2 * i / 8,), r[1] * 1.0 + .03, .05, None, 3) for i, r in enumerate(R[:-1])], 0x2c6e78, n=16, up=(0, 0, 1), rough=.45); return m
def barrel():
    m = Model('barrel'); m.loft([((0, 0, 0), .26, .26, None), ((0, 0, .02), .29, .29, None), ((0, 0, .45), .36, .36, None), ((0, 0, .88), .29, .29, None), ((0, 0, .9), .26, .26, None)], 0x8a5f38, n=20, rough=.75)
    for z, r in ((.12, .318), (.32, .352), (.58, .352), (.78, .318)): m.cyl(r + .008, .045, (0, 0, z), 0x3c3f42, n=20, metal=True, rough=.5)
    return m
def pot():  # terracotta pot with an agave
    m = Model('pot'); m.loft([((0, 0, 0), .2, .2, None), ((0, 0, .35), .31, .31, None), ((0, 0, .36), .35, .35, None), ((0, 0, .46), .35, .35, None), ((0, 0, .46), .28, .28, None), ((0, 0, .4), .27, .27, None)], 0xb5633c, n=18, cap=(True, True), rough=.85)
    for i in range(16): a = i * 2.4; e = .35 + .75 * (i / 16); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e))); p = Vector((0, 0, .4)); m.loft([(tuple(p + d * .04), .05, .016, None), (tuple(p + d * .3 + Vector((0, 0, .02))), .055, .012, None), (tuple(p + d * .62 + Vector((0, 0, -.04))), .003, .003, None)], 0x6f9a72, n=6, up=(0, 0, 1), rough=.6)
    return m
def bench():
    m = Model('bench')
    for i in range(4): m.box((1.7, .1, .04), (0, -.18 + i * .12, .46), 0x9c6b3e, bevel=.01)
    for i in range(3): m.box((1.7, .035, .1), (0, .27 + i * .03, .62 + i * .13), 0x9c6b3e, rot=(-.2, 0, 0), bevel=.01)
    for x in (-.7, .7): m.box((.06, .5, .06), (x, 0, .42), DARK, bevel=.01); m.box((.06, .06, .44), (x, -.2, .21), DARK, bevel=.01); m.box((.06, .06, .92), (x, .27, .46), DARK, rot=(-.12, 0, 0), bevel=.01)
    return m
def lamp():
    m = Model('lamp'); m.cyl(.14, .3, (0, 0, .15), DARK, r2=.08, n=12, bevel=.01); m.cyl(.045, 3.1, (0, 0, 1.7), DARK, n=10, r2=.035, metal=True, rough=.5); m.box((.05, .5, .05), (0, -.2, 3.2), DARK, bevel=.01); m.cyl(.17, .06, (0, -.42, 3.14), DARK, n=14, r2=.05); m.sph(.13, (0, -.42, 3.0), 0xffdf9a, u=12, v=8, rough=.2); return m
def stall():  # market stall with striped awning
    m = Model('stall')
    for x in (-1.15, 1.15):
        for y, h in ((-.7, 2.1), (.7, 2.5)): m.box((.08, .08, h), (x, y, h / 2), 0x7a5632, bevel=.012)
    m.box((2.4, 1.0, .08), (0, .05, .92), 0x9c7448, bevel=.012); m.box((2.3, .05, .8), (0, -.42, .5), 0x8a6238, bevel=.01)
    for i in range(8): m.loft([((-1.225 + i * .35, .85, 2.56), .16, .015, None, 6), ((-1.225 + i * .35, 0, 2.38), .175, .015, None, 6), ((-1.225 + i * .35, -1.0, 2.1), .175, .015, None, 6), ((-1.225 + i * .35, -1.04, 1.9), .175, .012, None, 6)], (0xf1e6cf, 0xc65b3a)[i % 2], n=8, up=(0, 0, 1), rough=.9)
    rng = np.random.default_rng(2)
    for k, (x, c) in enumerate(((-.8, 0xe08a2c), (-.27, 0xc93b2b), (.27, 0x7da33c), (.8, 0xf0c33c))):
        m.box((.46, .7, .16), (x, 0, 1.03), 0x7a5632, rot=(-.12, 0, 0), bevel=.012)
        for i in range(16): m.sph(.062, (x + rng.uniform(-.17, .17), rng.uniform(-.27, .27), 1.13 + rng.uniform(0, .05)), c, u=8, v=6, rough=.45)
    return m
def fountain():
    m = Model('fountain'); S = 0xd8c7a6
    m.loft([((0, 0, 0), 1.68, 1.68, None), ((0, 0, .2), 1.68, 1.68, None), ((0, 0, .22), 1.55, 1.55, None), ((0, 0, .62), 1.55, 1.55, None), ((0, 0, .66), 1.66, 1.66, None), ((0, 0, .78), 1.66, 1.66, None), ((0, 0, .8), 1.62, 1.62, None), ((0, 0, .8), 1.38, 1.38, None), ((0, 0, .5), 1.36, 1.36, None)], S, n=32, cap=(True, False), rough=.85)
    m.cyl(1.38, .03, (0, 0, .64), 0x3f9aa0, n=32, rough=.05); m.loft([((0, 0, .4), .34, .34, None), ((0, 0, .9), .2, .2, None), ((0, 0, 1.5), .16, .16, None), ((0, 0, 1.62), .3, .3, None), ((0, 0, 1.75), .82, .82, None), ((0, 0, 1.86), .86, .86, None), ((0, 0, 1.86), .76, .76, None), ((0, 0, 1.78), .7, .7, None)], S, n=28, cap=(True, False), rough=.85); m.cyl(.76, .02, (0, 0, 1.82), 0x3f9aa0, n=28, rough=.05)
    m.loft([((0, 0, 1.75), .15, .15, None), ((0, 0, 2.3), .1, .1, None), ((0, 0, 2.4), .22, .22, None), ((0, 0, 2.62), .24, .24, None), ((0, 0, 2.86), .02, .02, None)], S, n=18, rough=.85); return m
def llama():  # the loot goat: a painted festival figure
    m = Model('llama'); C, G, R = 0xf2e8d2, BRASS, 0xc4452f
    m.loft([((0, .62, 1.12), .2, .24, None), ((0, .5, 1.1), .33, .34, None), ((0, 0, 1.05), .36, .36, None), ((0, -.45, 1.12), .34, .36, None), ((0, -.62, 1.2), .22, .26, None)], C, n=20, up=(0, 0, 1), rough=.6)
    m.loft([((0, -.42, 1.2), .2, .22, None), ((0, -.62, 1.55), .15, .17, None), ((0, -.7, 1.85), .13, .14, None)], C, n=14, rough=.6)
    m.loft([((0, -.56, 1.98), .1, .11, None), ((0, -.7, 1.98), .15, .16, None), ((0, -.92, 1.9), .11, .11, None), ((0, -1.08, 1.84), .075, .07, None)], C, n=14, up=(0, 0, 1), rough=.6)
    m.cyl(.375, .3, (0, 0, 1.06), R, rot=Yr, n=22, bevel=.01); m.cyl(.385, .04, (0, -.13, 1.06), G, rot=Yr, n=22, metal=True, rough=.3); m.cyl(.385, .04, (0, .13, 1.06), G, rot=Yr, n=22, metal=True, rough=.3); m.cyl(.19, .07, (0, -.56, 1.42), R, rot=(.5, 0, 0), n=16, bevel=.01); m.sph(.06, (0, -.77, 1.36), G, u=10, v=8, metal=True, rough=.25)
    for s in (-1, 1):
        m.loft([((.07 * s, -.62, 2.1), .04, .04, None), ((.13 * s, -.52, 2.32), .034, .034, None), ((.22 * s, -.34, 2.36), .024, .024, None), ((.28 * s, -.22, 2.22), .006, .006, None)], G, n=10, metal=True, rough=.3); m.loft([((.13 * s, -.64, 2.0), .03, .015, None), ((.25 * s, -.62, 1.95), .045, .015, None), ((.36 * s, -.62, 1.86), .008, .006, None)], C, n=8, up=(0, 0, 1)); m.sph(.026, (.125 * s, -.8, 2.0), DARK, u=8, v=6, rough=.2)
        for y in (.38, -.38): m.loft([((.2 * s, y, .95), .11, .12, None), ((.21 * s, y, .5), .07, .075, None), ((.21 * s, y, .16), .065, .07, None)], C, n=12, rough=.6); m.cyl(.085, .16, (.21 * s, y, .08), G, n=12, r2=.07, metal=True, rough=.3)
    m.loft([((0, -1.0, 1.8), .05, .04, None), ((0, -.98, 1.68), .035, .03, None), ((0, -.95, 1.56), .004, .004, None)], C, n=8); m.loft([((0, .66, 1.25), .06, .05, None), ((0, .8, 1.36), .05, .04, None), ((0, .84, 1.5), .006, .006, None)], C, n=8); return m
def supply():
    m = Model('supply'); m.box((1.4, 1.4, 1.05), (0, 0, .56), 0x2f5d63, bevel=.05, seg=3, rough=.45)
    for x in (-.5, .5): m.box((.1, 1.46, 1.1), (x, 0, .56), 0xe0a13a, bevel=.02, rough=.5); m.box((1.46, .1, 1.1), (0, x, .56), 0xe0a13a, bevel=.02, rough=.5)
    for x in (-.62, .62):
        for y in (-.62, .62): m.box((.24, .24, .16), (x, y, .08), DARK, bevel=.02); m.box((.22, .22, .14), (x, y, 1.05), DARK, bevel=.02)
    return m
def plane():  # twin-engined flying boat, nose toward -y, ~18 m span
    m = Model('plane'); W, B, O = 0xefe6d2, 0x1f4c56, 0xd8702c; R = lambda y, z, a, b, e=2.4: ((0, y, z), a, b, None, e)
    m.loft([R(-7.2, .1, .1, .1), R(-6.9, .1, .55, .5), R(-6, .1, 1.05, 1.0), R(-4.4, .15, 1.4, 1.4), R(-1, .2, 1.5, 1.5), R(2, .4, 1.35, 1.3), R(5, .9, .8, .85), R(7.2, 1.4, .3, .4), R(7.6, 1.5, .1, .2)], W, n=32, up=(0, 0, 1), rough=.35)
    m.loft([R(-6.6, -.55, .5, .3, 3), R(-5, -.85, 1.15, .55, 3), R(-1, -.95, 1.25, .6, 3), R(1.5, -.7, 1.0, .5, 3), R(3.4, -.2, .5, .3, 3)], B, n=28, up=(0, 0, 1), rough=.4)
    m.loft([R(-6.35, .62, .5, .15, 3), R(-5.6, 1.0, .85, .35, 3), R(-4.6, 1.42, .95, .28, 3), R(-3.9, 1.5, .8, .15, 3)], 0x15262c, n=20, up=(0, 0, 1), rough=.05)
    for s in (-1, 1):
        for i in range(6): m.cyl(.23, .1, (1.44 * s, -3.4 + i * 1.0, .5), 0x15262c, rot=X, n=14, rough=.06)
        m.box((.06, 1.2, .5), (1.46 * s, 2.7, .4), O, bevel=.02)
        m.loft([((.3 * s, -1.2, 1.95), .2, 1.5, None, 2), ((4 * s, -1.1, 2.1), .17, 1.3, None, 2), ((8 * s, -.9, 2.3), .1, .85, None, 2), ((9 * s, -.8, 2.36), .03, .4, None, 2)], W, n=16, up=(0, 1, 0), rough=.4) if False else m.box((9, 2.5, .28), (4.5 * s, -1, 2.1), W, rot=(0, -.05 * s, 0), bevel=.12, seg=4, rough=.4)
        m.box((1.8, 2.52, .29), (8.1 * s, -1, 2.28), O, rot=(0, -.05 * s, 0), bevel=.12, seg=4, rough=.4)
        m.loft([((3.2 * s, -3.3, 2.2), .3, .3, None), ((3.2 * s, -3.1, 2.2), .5, .5, None), ((3.2 * s, -2, 2.2), .55, .55, None), ((3.2 * s, .8, 2.3), .1, .15, None)], B, n=20, up=(0, 0, 1), rough=.35); m.sph(.2, (3.2 * s, -3.4, 2.2), O, scale=(1, 1.6, 1), u=12, v=8)
        for k in range(3): m.box((.06, .03, .1), (3.2 * s, -3.45, 2.2), DARK)
        m.loft([((6.4 * s, -2.2, .55), .06, .06, None), ((6.4 * s, -1.9, .55), .28, .26, None), ((6.4 * s, -.8, .6), .3, .3, None), ((6.4 * s, .6, .75), .05, .08, None)], B, n=16, up=(0, 0, 1)); m.box((.08, .3, 1.5), (6.4 * s, -1, 1.45), W, bevel=.02); m.box((.08, .3, 2.2), (2.4 * s, -1, 1.3), W, rot=(0, .7 * s, 0), bevel=.02)
        m.box((3.2, 1.2, .14), (1.7 * s, 6.7, 1.9), W, bevel=.06, seg=3)
    m.box((.16, 1.7, 2.4), (0, 6.8, 2.7), O, rot=(-.2, 0, 0), bevel=.07, seg=3); m.box((.17, 1.0, .5), (0, 6.95, 3.2), W, rot=(-.2, 0, 0), bevel=.05); return m
def prop():
    m = Model('prop')
    for k in range(3): a = k * 2.094; m.box((.16, .05, 1.35), (math.sin(a) * .7, 0, math.cos(a) * .7), DARK, rot=(0, a, .25), bevel=.02)
    return m
def glider():  # a ram-air wing: cells, trim stripe, lines
    m = Model('glider'); n = 13
    for i in range(n):
        a = (i / (n - 1) - .5) * 2.0; x, z = math.sin(a) * 2.6, math.cos(a) * 2.6 + .15; s = 1 - .3 * abs(a) ** 2
        m.box((.42, 1.35 * s, .16), (x, .05, z), (0.0, .9, 0.0) if i % 3 else 0xf3e9d3, rot=(0, a, 0), bevel=.07, seg=3, rough=.8)
        if i % 3 == 0:
            for y in (-.45, .4): p = Vector((x, y * s, z - .08)); q = Vector((.22 * (1 if x > 0 else -1), 0, 1.75)); m.loft([(tuple(p), .008, .008, None), (tuple(q), .008, .008, None)], DARK, n=4)
    return m

# --- landmarks (footprint within 3.2 m, like their colliders) ---------------------------
LIME, CREAM, OCHRE, TERRA, TEAL = 0xefe7d6, 0xe3d3b4, 0xd9a860, 0xb9583a, 0x2f6f78
def campanile():
    m = Model('campanile'); m.box((3.3, 3.3, 1), (0, 0, .5), CREAM, bevel=.06, rough=.9); m.box((3.0, 3.0, 13), (0, 0, 7.3), LIME, bevel=.04, rough=.92)
    for z in (5, 9.2, 13.6): m.box((3.25, 3.25, .28), (0, 0, z), CREAM, bevel=.05, rough=.9)
    for z in (3, 7, 11):
        for a in range(4): r = Matrix.Rotation(a * pi / 2, 3, 'Z'); p = r @ Vector((0, -1.49, z)); m.box((.5, .08, 1.2), tuple(p), 0x2b2520, rot=(0, 0, a * pi / 2), bevel=0); m.box((.72, .14, .14), tuple(r @ Vector((0, -1.52, z - .68))), CREAM, rot=(0, 0, a * pi / 2), bevel=.02)
    for x in (-1.3, 1.3):
        for y in (-1.3, 1.3): m.box((.5, .5, 3), (x, y, 15.2), LIME, bevel=.03, rough=.9)
    m.loft([((0, 0, 14.4), .5, .5, None), ((0, 0, 14.6), .48, .48, None), ((0, 0, 15.2), .3, .3, None), ((0, 0, 15.5), .1, .1, None)], BRASS, n=18, metal=True, rough=.35); m.box((2.8, .12, .12), (0, 0, 15.6), DARK)
    m.box((3.5, 3.5, .35), (0, 0, 16.8), CREAM, bevel=.06); m.cyl(2.55, 2.6, (0, 0, 18.25), TERRA, r2=.02, n=4, rot=(0, 0, pi / 4), rough=.8, smooth=False); m.cyl(.05, 1.4, (0, 0, 20), DARK, n=8); m.box((.7, .06, .08), (0, 0, 20.3), DARK); return m
def lighthouse():
    m = Model('lighthouse'); m.loft([((0, 0, 0), 1.72, 1.72, None), ((0, 0, .5), 1.7, 1.7, None), ((0, 0, .55), 1.55, 1.55, None), ((0, 0, 5), 1.36, 1.36, None)], LIME, n=28, rough=.85); m.loft([((0, 0, 5), 1.38, 1.38, None), ((0, 0, 9), 1.2, 1.2, None)], TERRA, n=28, rough=.85); m.loft([((0, 0, 9), 1.2, 1.2, None), ((0, 0, 14.6), .98, .98, None)], LIME, n=28, rough=.85)
    m.cyl(1.6, .22, (0, 0, 14.7), DARK, n=28, bevel=.04); m.cyl(.85, 1.8, (0, 0, 15.7), 0xffe2a0, n=16, rough=.1)
    for i in range(12): a = i * pi / 6; m.cyl(.03, .9, (1.5 * math.cos(a), 1.5 * math.sin(a), 15.2), DARK, n=6)
    for i in range(8): a = i * pi / 4; m.box((.07, .07, 1.8), (.88 * math.cos(a), .88 * math.sin(a), 15.7), DARK)
    m.loft([((0, 0, 15.62), 1.52, 1.52, None), ((0, 0, 15.68), 1.52, 1.52, None)], DARK, n=28, cap=(False, False)); m.loft([((0, 0, 16.6), 1.15, 1.15, None), ((0, 0, 16.7), 1.1, 1.1, None), ((0, 0, 17.3), .5, .5, None), ((0, 0, 17.6), .1, .1, None), ((0, 0, 18.4), .03, .03, None)], TERRA, n=24, rough=.6)
    for z in (2.6, 6.8, 11): m.box((.45, .3, .8), (0, -1.42 + z * .04, z), 0x2b2520, bevel=.02)
    return m
def windmill():
    m = Model('windmill'); m.loft([((0, 0, 0), 1.75, 1.75, None), ((0, 0, .3), 1.72, 1.72, None), ((0, 0, 7.5), 1.45, 1.45, None), ((0, 0, 7.7), 1.62, 1.62, None), ((0, 0, 7.95), 1.62, 1.62, None)], LIME, n=28, rough=.92); m.cyl(1.75, 2.1, (0, 0, 9), 0x7d6a50, r2=.05, n=28, rough=.95); m.box((1, .16, 2.2), (0, -1.66, 1.1), TEAL, bevel=.02); m.cyl(.1, 1.4, (0, -1.7, 8), WOOD, rot=Yr, n=10)
    for z in (4, 6.2): m.box((.55, .3, .7), (0, -1.5, z), TEAL, bevel=.02)
    for k in range(8):
        a = k * pi / 4; d = Vector((math.sin(a), 0, math.cos(a))); c = Vector((0, -2.3, 8)); m.cyl(.05, 4.2, tuple(c + d * 2.1), WOOD, rot=(0, a, 0), n=8, r2=.03)
        s = Vector((math.cos(a), 0, -math.sin(a))); m.add_mesh([tuple(c + d * .9), tuple(c + d * 4.1), tuple(c + d * 1.4 + s * 1.5 + Vector((0, .25, 0)))], [[0, 1, 2]], srgb(0xf3e9d3), .9, smooth=False); m.add_mesh([tuple(c + d * .9 + Vector((0, .01, 0))), tuple(c + d * 1.4 + s * 1.5 + Vector((0, .26, 0))), tuple(c + d * 4.1 + Vector((0, .01, 0)))], [[0, 1, 2]], srgb(0xf3e9d3), .9, smooth=False)
    return m
def obelisk():  # ruined temple corner
    m = Model('obelisk'); m.box((3.3, 3.3, .5), (0, 0, .25), CREAM, bevel=.06, rough=.92); m.box((2.9, 2.9, .4), (0, 0, .7), CREAM, bevel=.06, rough=.92)
    for i, (x, y, h) in enumerate(((-1, -1, 7), (1, -1, 7), (-1, 1, 7), (1, 1, 4.2))):
        m.box((.95, .95, .25), (x, y, 1), CREAM, bevel=.05, rough=.9)
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=32, radius1=.4, radius2=.34, depth=h)
        for v in bm.verts:
            k = math.hypot(v.co.x, v.co.y); 
            if k > .1 and (round(math.atan2(v.co.y, v.co.x) / (2 * pi / 32)) % 2): v.co.x *= .88; v.co.y *= .88
        m.bm(bm, LIME, m=Matrix.Translation((x, y, 1.1 + h / 2)), rough=.92, smooth=False)
        if h > 5: m.box((.95, .95, .3), (x, y, 1.2 + h), CREAM, bevel=.06, rough=.9)
    m.box((3.1, 1, .7), (0, -1, 8.8), LIME, bevel=.05, rough=.92); m.box((1, 2, .7), (-1, .5, 8.8), LIME, bevel=.05, rough=.92); m.box((3.4, 1.2, .25), (0, -1, 9.3), CREAM, bevel=.05, rough=.92)
    for p, r in (((1.2, .3, 1.2), .5), ((.3, 1.2, 1.1), 1.2)): m.cyl(.38, .8, p, LIME, rot=(pi / 2, 0, r), n=20, bevel=.03, rough=.92)
    return m
def cistern():  # water tower on arches
    m = Model('cistern')
    for x in (-1.2, 1.2):
        for y in (-1.2, 1.2): m.box((.8, .8, 8), (x, y, 4), CREAM, bevel=.04, rough=.92)
    for z in (4.6, 8): m.box((3.3, 3.3, .35), (0, 0, z), LIME, bevel=.05, rough=.9)
    m.cyl(1.75, 3.6, (0, 0, 10), LIME, n=28, rough=.9); m.cyl(1.9, .3, (0, 0, 11.7), CREAM, n=28, bevel=.05); m.cyl(1.95, 1.6, (0, 0, 12.65), TERRA, r2=.05, n=28, rough=.8); m.box((.35, .12, 8), (0, -1.6, 4), WOOD, bevel=.02)
    for i in range(16): m.box((.5, .06, .06), (0, -1.68, .4 + i * .48), WOOD, bevel=.01)
    m.cyl(1.77, .5, (0, 0, 9.6), TEAL, n=28); return m
def dovecote():
    m = Model('dovecote'); m.loft([((0, 0, 0), 1.7, 1.7, None), ((0, 0, 9), 1.5, 1.5, None)], OCHRE, n=28, rough=.92); m.cyl(1.85, .25, (0, 0, 9.1), CREAM, n=28, bevel=.04); m.cyl(1.85, 1.9, (0, 0, 10.15), TERRA, r2=.5, n=28, rough=.8); m.cyl(.5, 1, (0, 0, 11.5), LIME, n=16); m.cyl(.72, .8, (0, 0, 12.4), TERRA, r2=.03, n=16)
    for z in range(5):
        for i in range(12): a = i * pi / 6 + z * .26; m.box((.3, .2, .34), (1.55 * math.cos(a), 1.55 * math.sin(a), 4.2 + z), 0x2b2520, rot=(0, 0, a + pi / 2), bevel=.02)
    m.box((.95, .3, 2.1), (0, -1.62, 1.05), TEAL, bevel=.02); m.cyl(1.72, .25, (0, 0, 3.4), CREAM, n=28, bevel=.04); return m
def crane():  # boatyard derrick
    m = Model('crane'); m.box((3.3, 3.3, .7), (0, 0, .35), 0xa79d8c, bevel=.06, rough=.9)
    for x in (-.8, .8):
        for y in (-.8, .8): m.box((.18, .18, 9.5), (x, y, 5.4), TEAL, bevel=.02, metal=True, rough=.5)
    for i in range(6):
        for s in (-1, 1): m.box((.09, .09, 2.2), (0, .8 * s, 1.6 + i * 1.5), TEAL, rot=(0, .8 * (-1) ** i, 0), bevel=.01, metal=True, rough=.5); m.box((.09, .09, 2.2), (.8 * s, 0, 1.6 + i * 1.5), TEAL, rot=(.8 * (-1) ** i, 0, 0), bevel=.01, metal=True, rough=.5)
    m.box((2, 2, 1.6), (0, 0, 10.9), 0xe0a13a, bevel=.06, rough=.4); m.box((1.7, .1, .8), (0, -1, 11.1), 0x15262c, bevel=.02, rough=.05); m.box((.4, 10, .5), (0, -4.6, 12.2), 0xe0a13a, rot=(-.22, 0, 0), bevel=.05, rough=.4); m.box((1.2, 1.6, 1), (0, 1.7, 11), DARK, bevel=.06); m.cyl(.03, 5, (0, -9, 10.6), DARK, n=6); m.cyl(.2, .5, (0, -9, 8), 0xe0a13a, n=12, bevel=.03); return m

# --- house kit ---------------------------------------------------------------------------
def shutters():  # pair for a 2 x 1.2 opening; origin at opening centre, outside face toward -y
    m = Model('shutters')
    for s in (-1, 1):
        m.box((.62, .05, 1.3), (1.34 * s, -.03, 0), (0, .9, 0), bevel=.01, rough=.7)
        for i in range(7): m.box((.5, .03, .09), (1.34 * s, -.06, -.52 + i * .17), (0, .9, 0), rot=(.5, 0, 0), bevel=.006, seg=1, rough=.7)
    m.box((2.3, .22, .1), (0, -.06, -.66), CREAM, bevel=.02, rough=.9); m.box((2.3, .14, .16), (0, -.04, .69), CREAM, bevel=.02, rough=.9)
    for s in (-1, 1): m.box((.1, .12, 1.24), (1.02 * s, -.02, 0), CREAM, bevel=.015, rough=.9)
    return m
def flowerbox():
    m = Model('flowerbox'); m.box((1.7, .3, .26), (0, -.25, -.55), TERRA, bevel=.02, rough=.85); rng = np.random.default_rng(7)
    for i in range(40): x, y, z = rng.uniform(-.8, .8), rng.uniform(-.4, -.12), rng.uniform(-.45, -.15); m.sph(rng.uniform(.045, .085), (x, y, z), [0x5b8a3c, 0x6b9a45, 0xd6456a, 0xe86f8d, 0xf2e6e0][rng.choice(5, p=[.35, .2, .2, .15, .1])], u=6, v=5, rough=.8)
    return m
def doorframe():  # 1.8 x 2.7 opening, origin on the threshold
    m = Model('doorframe')
    for s in (-1, 1): m.box((.24, .3, 2.75), (1.0 * s, -.06, 1.37), CREAM, bevel=.03, rough=.9)
    m.box((2.5, .36, .28), (0, -.08, 2.84), CREAM, bevel=.03, rough=.9); m.box((2.2, .7, .12), (0, -.35, -.02), CREAM, bevel=.03, rough=.9)
    m.box((.08, .9, 2.5), (.93, .55, 1.27), (0, .9, 0), rot=(0, 0, .12), bevel=.012, rough=.65)
    for z in (.7, 1.9): m.box((.1, .7, .06), (.92, .55, z), DARK, rot=(0, 0, .12), bevel=.01)
    m.box((.16, .16, .3), (1.42, -.12, 2.3), DARK, bevel=.02); m.box((.12, .12, .2), (1.42, -.12, 2.3), 0xffdf9a, bevel=.01); return m
def awning():
    m = Model('awning')
    for i in range(7): m.loft([((-1.2 + i * .4, 0, 3.35), .2, .02, None, 6), ((-1.2 + i * .4, -.8, 3.1), .2, .02, None, 6), ((-1.2 + i * .4, -1.3, 2.8), .2, .02, None, 6), ((-1.2 + i * .4, -1.34, 2.6), .2, .015, None, 6)], [(0, .9, 0), srgb(0xf3e9d3)][i % 2], n=8, up=(0, 0, 1), rough=.95)
    return m
def chimney():
    m = Model('chimney'); m.box((.75, .75, 1.7), (0, 0, .3), LIME, bevel=.03, rough=.92); m.box((.95, .95, .14), (0, 0, 1.18), CREAM, bevel=.03); m.box((.8, .8, .1), (0, 0, 1.5), TERRA, bevel=.02)
    for x in (-.28, .28):
        for y in (-.28, .28): m.box((.14, .14, .3), (x, y, 1.36), TERRA, bevel=.01)
    return m
def cornerstones():  # quoins, unit height 0.8, stacked by the game
    m = Model('quoin'); m.box((.56, .36, .36), (.09, 0, .2), CREAM, bevel=.03, rough=.92); m.box((.36, .56, .36), (0, .09, .6), CREAM, bevel=.03, rough=.92); return m
def fence():  # low dry-stone wall, 2 m run
    m = Model('drywall'); rng = np.random.default_rng(5); z = 0
    for r in range(4):
        x = -1 - (r % 2) * .15; h = .23
        while x < 1: w = rng.uniform(.24, .46); m.box((w - .015, .4 - r * .025, h), (x + w / 2, rng.uniform(-.015, .015), z + h / 2), [0xcbbd9f, 0xb9aa8c, 0xd7cbb0, 0xa99b80][rng.integers(4)], rot=(0, 0, rng.uniform(-.04, .04)), bevel=.045, seg=1, rough=.95); x += w
        z += h - .012
    return m
def rock(i):
    m = Model(f'rock{i}'); rng = np.random.default_rng(20 + i); bm = bmesh.new(); bmesh.ops.create_icosphere(bm, subdivisions=4, radius=1)
    pl = [(Vector(d).normalized(), rng.uniform(.62, .86)) for d in rng.normal(size=(17, 3))]
    for v in bm.verts:
        n = v.co.normalized(); r = min([1.0] + [k / max(1e-3, n.dot(d)) for d, k in pl if n.dot(d) > .2]); r += .02 * math.sin(n.x * 21 + i) * math.sin(n.y * 17) * math.sin(n.z * 25); v.co = n * r
    m.bm(bm, 0xa79a86, rough=.95); m.c = [(*[c * (.82 + .3 * max(0, v[2])) for c in col[:3]], col[3]) for v, col in zip(m.v, m.c)]; return m

if __name__ == '__main__':
    reset(); P = Pack('kit'); G = {}
    guns = [ar(), smg(), shotgun(), sniper(), pistol(), pickaxe(), bandage(), medkit(), shield(), ammobox(), matpile()]
    small = [chest(), chestlid(), crate(), car(), boat(), barrel(), pot(), bench(), lamp(), stall(), fountain(), llama(), supply(), glider(), prop(), shutters(), flowerbox(), doorframe(), awning(), chimney(), cornerstones(), fence(), rock(0), rock(1), rock(2)]
    big = [plane(), campanile(), lighthouse(), windmill(), obelisk(), cistern(), dovecote(), crane()]
    for ms, d, fl in ((guns, .1, None), (small, .6, None), (big, 2.0, None)):
        for m in ms: o = m.object(angle=42); P.add(m.name, bake(o, dist=d, strength=.85, floor=0 if m.name in ('chest', 'crate', 'car', 'barrel', 'pot', 'stall', 'fountain', 'drywall', 'campanile', 'lighthouse', 'windmill', 'obelisk', 'cistern', 'dovecote', 'crane') else None, rays=32)); G[m.name] = o
    P.save()
    if len(sys.argv) > 1:
        out = sys.argv[1]
        for k, names, sc, cam, look, cols in (('guns', [m.name for m in guns], 1, (3.2, -.9, 1.6), (0, 0, -.35), 3), ('props', [m.name for m in small], 1, (6, -17, 13), (6, 5, 0), 5), ('big', [m.name for m in big], 1, (22, -62, 26), (22, 0, 7), 8)):
            for o in G.values(): o.hide_render = True
            for i, n in enumerate(names):
                o = G[n]; o.hide_render = False
                if k == 'guns': o.location = (0, -.9 + (i % 3) * 1.0, .1 - (i // 3) * .34)
                elif k == 'props': o.location = ((i % 6) * 3.4 - 2.5, (i // 6) * 3.6 - 3, 0)
                else: o.location = (i * 6.5 + (0 if i else -12), 0, 6 if n == 'plane' else 0)
            preview([G[n] for n in names], f'{out}/{k}.png', cam=cam, look=look, lens=45, res=(1400, 800), samples=16)
