"""The islander: one body plus swappable headgear, analytically skinned to a 19-bone rig.
Colours are *zones* (see ZONES): the game recolours them per character."""
import sys, os; sys.path.insert(0, os.path.dirname(__file__))
from lib import *

# bone: (parent, head position) in Blender space, facing -y, arms in a 38 degree A-pose
A = math.radians(38); D = Vector((math.cos(A), 0, -math.sin(A)))
SH = Vector((.185, .005, 1.415)); EL = SH + D * .27; WR = EL + D * .25
BONES = [('Hips', None, (0, 0, .95)), ('Spine', 'Hips', (0, 0, 1.05)), ('Chest', 'Spine', (0, .005, 1.22)), ('Neck', 'Chest', (0, .012, 1.47)), ('Head', 'Neck', (0, .005, 1.56))]
for s, x in (('L', 1), ('R', -1)):
    m = lambda v: (v[0] * x, v[1], v[2])
    BONES += [('Clav' + s, 'Chest', m((.05, .005, 1.41))), ('UpArm' + s, 'Clav' + s, m(SH)), ('LoArm' + s, 'UpArm' + s, m(EL)), ('Hand' + s, 'LoArm' + s, m(WR)),
              ('UpLeg' + s, 'Hips', m((.1, 0, .92))), ('LoLeg' + s, 'UpLeg' + s, m((.108, -.012, .5))), ('Foot' + s, 'LoLeg' + s, m((.112, .012, .1)))]
IDX = {b[0]: i for i, b in enumerate(BONES)}
# zones are encoded as grey levels in red; AO goes to green
ZONES = ['jacket', 'trim', 'pants', 'leather', 'skin', 'hair', 'metal', 'glass']
def Z(name): return ((ZONES.index(name) + .5) / 8, 1.0, 0.0)
flip = lambda w: {(k[:-1] + ('R' if k[-1] == 'L' else 'L') if k[-1] in 'LR' and k not in ('Hips',) else k): v for k, v in w.items()}

def body():
    m = Model('body')
    H, S, C = {'Hips': 1}, {'Spine': 1}, {'Chest': 1}
    HS, SC = {'Hips': .5, 'Spine': .5}, {'Spine': .5, 'Chest': .5}
    # torso: field jacket, flared hem over the trousers
    m.loft([((0, .008, .862), .186, .15, H, 2.6), ((0, .008, .875), .199, .16, H, 2.6), ((0, .006, .95), .182, .14, H, 2.6), ((0, 0, 1.02), .153, .113, HS, 2.4), ((0, 0, 1.08), .152, .110, S, 2.4),
            ((0, 0, 1.15), .165, .117, S, 2.4), ((0, 0, 1.23), .184, .128, SC, 2.5), ((0, 0, 1.31), .198, .134, C, 2.5), ((0, .004, 1.375), .196, .126, C, 2.4), ((0, .008, 1.425), .165, .106, C, 2.2), ((0, .012, 1.462), .105, .084, C, 2), ((0, .012, 1.49), .072, .07, {'Chest': .5, 'Neck': .5}, 2)], Z('jacket'), n=24)
    m.loft([((0, .008, 1.435), .118, .1, C, 2), ((0, .006, 1.475), .104, .097, {'Chest': .6, 'Neck': .4}), ((0, .002, 1.518), .1, .096, {'Chest': .3, 'Neck': .7}), ((0, .002, 1.522), .088, .084, {'Chest': .3, 'Neck': .7}), ((0, .004, 1.47), .08, .076, {'Chest': .5, 'Neck': .5})], Z('trim'), n=20, cap=(False, False))  # tall collar
    m.loft([((0, .01, 1.44), .058, .06, C), ((0, .006, 1.52), .054, .058, {'Neck': 1}), ((0, 0, 1.58), .054, .06, {'Head': 1})], Z('skin'), n=12)
    m.box((.012, .012, .5), (0, -.128, 1.17), Z('metal'), rot=(.03, 0, 0), bevel=.003, weights=S, rough=.4)  # zip
    for x in (-1, 1):  # chest and hip pockets
        m.box((.088, .022, .09), (.092 * x, -.127, 1.29), Z('jacket'), rot=(-.02, 0, .16 * x), bevel=.008, weights=C)
        m.box((.092, .026, .03), (.092 * x, -.13, 1.335), Z('trim'), rot=(-.02, 0, .16 * x), bevel=.007, weights=C)
        m.box((.1, .024, .085), (.1 * x, -.116, .955), Z('jacket'), rot=(.06, 0, .3 * x), bevel=.008, weights=H)
        m.box((.036, .27, .018), (.092 * x, .0, 1.437), Z('leather'), rot=(0, .32 * x, 0), bevel=.005, weights=C)      # straps
        m.box((.034, .016, .17), (.105 * x, -.133, 1.37), Z('leather'), rot=(-.12, 0, .17 * x), bevel=.005, weights=C)
    # belt + pouches
    m.loft([((0, 0, .995), .163, .121, H, 2.5), ((0, 0, 1.0), .170, .128, H, 2.5), ((0, 0, 1.032), .167, .126, H, 2.5), ((0, 0, 1.036), .158, .118, H, 2.5)], Z('leather'), n=24, cap=(False, False))
    m.box((.05, .02, .044), (0, -.13, 1.016), Z('metal'), bevel=.006, weights=H, rough=.35)
    for x, y, w in ((.155, -.06, .07), (-.155, -.06, .07), (.165, .05, .06)): m.box((.045, w, .09), (x, y, .985), Z('leather'), rot=(0, 0, -.35 if x * y < 0 else .35), bevel=.012, weights=H)
    # pack: soft main body, roll on top, side bottle
    m.box((.27, .15, .31), (0, .195, 1.25), Z('trim'), bevel=.05, seg=4, weights=C); m.box((.2, .06, .15), (0, .272, 1.19), Z('trim'), bevel=.025, seg=3, weights=C)
    m.box((.24, .07, .05), (0, .245, 1.36), Z('leather'), rot=(-.3, 0, 0), bevel=.018, weights=C)
    m.cyl(.058, .34, (0, .19, 1.45), Z('jacket'), rot=(0, math.pi / 2, 0), bevel=.015, weights=C, n=16)
    for x in (-.1, .1): m.cyl(.0615, .024, (x, .19, 1.45), Z('leather'), rot=(0, math.pi / 2, 0), weights=C, n=16)
    m.cyl(.034, .17, (.165, .2, 1.17), Z('metal'), bevel=.01, weights=C, n=12, rough=.35)
    st = m.n
    # leg (left)
    U, L, F = {'UpLegL': 1}, {'LoLegL': 1}, {'FootL': 1}; UL = {'UpLegL': .5, 'LoLegL': .5}
    m.loft([((.075, .004, .955), .1, .118, H), ((.09, .003, .9), .1, .116, {'Hips': .55, 'UpLegL': .45}), ((.1, 0, .82), .094, .106, {'Hips': .12, 'UpLegL': .88}), ((.104, -.004, .7), .085, .096, U), ((.107, -.01, .57), .074, .082, {'UpLegL': .85, 'LoLegL': .15}), ((.108, -.012, .5), .07, .077, UL),
            ((.109, -.006, .43), .068, .074, {'UpLegL': .15, 'LoLegL': .85}), ((.111, .004, .34), .07, .077, L), ((.112, .008, .27), .069, .074, L), ((.112, .01, .235), .063, .067, L)], Z('pants'), n=16)
    m.box((.034, .1, .13), (.192, .0, .72), Z('pants'), bevel=.012, weights=U); m.box((.038, .104, .03), (.194, .0, .785), Z('trim'), bevel=.008, weights=U)
    m.loft([((.107, -.085, .575), .05, .012, UL, 3), ((.108, -.093, .55), .056, .02, UL, 3), ((.108, -.096, .5), .058, .024, UL, 3), ((.109, -.088, .45), .052, .02, L, 3), ((.109, -.08, .43), .044, .01, L, 3)], Z('leather'), n=14)  # knee pad
    # boot: shaft, foot, sole
    m.loft([((.112, .01, .3), .072, .076, L), ((.112, .01, .305), .078, .082, L), ((.112, .012, .275), .079, .083, L), ((.112, .014, .2), .067, .074, L), ((.112, .014, .13), .06, .072, {'LoLegL': .4, 'FootL': .6}), ((.112, .01, .07), .058, .08, F)], Z('leather'), n=16, cap=(False, True))
    m.loft([((.112, .083, .055), .036, .035, F, 2.6), ((.112, .07, .062), .05, .05, F, 2.6), ((.113, .0, .068), .053, .058, F, 2.6), ((.115, -.075, .058), .056, .046, F, 2.6), ((.117, -.135, .046), .053, .034, F, 2.6), ((.117, -.172, .036), .036, .02, F, 2.4)], Z('leather'), n=16, up=(0, 0, 1))
    m.loft([((.112, .096, .016), .038, .015, F, 4), ((.112, .06, .016), .055, .016, F, 4), ((.114, -.06, .016), .06, .016, F, 4), ((.117, -.14, .018), .058, .016, F, 4), ((.117, -.186, .022), .034, .012, F, 4)], Z('trim'), n=16, up=(0, 0, 1))
    # arm (left)
    UA, LA, HA = {'UpArmL': 1}, {'LoArmL': 1}, {'HandL': 1}; p = lambda t: tuple(SH + D * t)
    m.loft([(tuple(SH - D * .1 + Vector((0, 0, -.012))), .07, .062, C), (tuple(SH - D * .05), .082, .074, {'Chest': .5, 'ClavL': .3, 'UpArmL': .2}), (p(.0), .079, .076, {'ClavL': .3, 'UpArmL': .7}), (p(.05), .071, .072, UA), (p(.13), .063, .065, UA), (p(.22), .058, .06, {'UpArmL': .8, 'LoArmL': .2}), (p(.27), .056, .059, {'UpArmL': .5, 'LoArmL': .5}),
            (p(.32), .055, .057, {'UpArmL': .2, 'LoArmL': .8}), (p(.4), .051, .053, LA), (p(.455), .046, .048, LA), (p(.46), .051, .053, LA), (p(.495), .05, .052, LA), (p(.5), .04, .042, LA)], Z('jacket'), n=16)
    m.loft([(p(.105), .066, .068, UA), (p(.11), .07, .072, UA), (p(.15), .068, .07, UA), (p(.155), .062, .064, UA)], Z('trim'), n=16, cap=(False, False))  # arm band
    m.loft([(p(.475), .035, .037, LA), (p(.51), .034, .038, {'LoArmL': .4, 'HandL': .6}), (p(.53), .03, .044, HA, 2.5), (p(.565), .028, .05, HA, 2.8), (p(.6), .025, .049, HA, 2.8), (p(.615), .02, .044, HA, 2.6)], Z('leather'), n=14)
    N = Vector((D.z, 0, -D.x))  # palm side
    for i in range(4):  # curled fingers
        y = -.034 + i * .0225; b = SH + D * .605 + Vector((0, y, 0)); l = (.036, .04, .038, .031)[i]
        q = b + D * l; e = q + (D * .4 + N * .9).normalized() * l * .85
        m.loft([(tuple(b), .0125, .0125, HA), (tuple(q), .0125, .012, HA), (tuple(e), .010, .010, HA)], Z('leather'), n=8)
    t0 = SH + D * .54 + Vector((0, -.045, 0)); m.loft([(tuple(t0), .015, .016, HA), (tuple(t0 + D * .03 + Vector((0, -.022, 0)) + N * .01), .0135, .014, HA), (tuple(t0 + D * .062 + Vector((0, -.022, 0)) + N * .022), .011, .011, HA)], Z('leather'), n=8)
    m.mirror_x(st, flip)
    head(m)
    return m

def head(m):
    W = {'Head': 1}; c = Vector((0, -.012, 1.665))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=20, radius=1)
    for v in bm.verts:
        x, y, z = v.co
        k = 1 - .26 * max(0, -z) ** 1.3; jaw = max(0, -z) * max(0, -y)
        v.co = Vector((x * .094 * k, y * .112 * (1 - .12 * max(0, -z)) - jaw * .012, z * .128)) + c
        d = (abs(x) - .4) ** 2 + (z - .08) ** 2  # eye sockets, brow, nose bridge
        if y < 0: v.co.y += .014 * math.exp(-d / .035) - .012 * math.exp(-(x * x) / .012 - (z + .12) ** 2 / .05) - .006 * math.exp(-(z - .34) ** 2 / .01) * (abs(x) < .75)
    m.bm(bm, Z('skin'), weights=W, rough=.55)
    m.loft([((0, -.12, 1.672), .008, .006, W), ((0, -.128, 1.65), .0125, .010, W), ((0, -.137, 1.633), .017, .014, W), ((0, -.128, 1.62), .014, .01, W)], Z('skin'), n=10, rough=.55)
    for x in (-1, 1):
        m.sph(.0165, (.0375 * x, -.099, 1.676), Z('glass'), scale=(1.1, .5, 1), u=10, v=8, weights=W, rough=.2)
        m.box((.042, .012, .010), (.0385 * x, -.114, 1.708), Z('hair'), rot=(.2, -.1 * x, .22 * x), bevel=.004, weights=W)
        m.sph(.026, (.095 * x, .004, 1.662), Z('skin'), scale=(.4, .75, 1.15), u=10, v=8, weights=W)
    m.box((.042, .008, .008), (0, -.113, 1.588), Z('leather'), bevel=.003, weights=W)

def hair_short():
    m = Model('hair'); W = {'Head': 1}; rng = np.random.default_rng(4)
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=24, v_segments=16, radius=1)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.1 + .75 * max(0, -v.co.y) - .35 * max(0, v.co.y)], context='VERTS')
    for v in bm.verts: v.co = Vector((v.co.x * .102, v.co.y * .12, v.co.z * .137)) + Vector((0, -.008, 1.672))
    m.bm(bm, Z('hair'), weights=W)
    for i in range(46):  # chunky swept locks
        a = rng.uniform(0, 6.283); e = rng.uniform(.25, 1.45); d = Vector((math.cos(a) * math.cos(e), math.sin(a) * math.cos(e), math.sin(e)))
        if d.y < -.55 and d.z < .55: continue
        p = Vector((d.x * .1, d.y * .117, d.z * .135)) + Vector((0, -.008, 1.672)); t = (Vector((.35, -.75, .1)) + d * .55).normalized(); l = rng.uniform(.05, .085)
        m.loft([(tuple(p - t * .02), .017, .010, W), (tuple(p + t * l * .4 + d * .012), .02, .012, W), (tuple(p + t * l + d * .008), .004, .003, W)], Z('hair'), n=6, up=tuple(d))
    return m

def goggles(m, z=1.745, y=0, tilt=-.25):
    W = {'Head': 1}
    m.loft([((0, -.004, z - .02), .107, .124, W), ((0, -.004, z - .016), .111, .128, W), ((0, -.004, z + .016), .108, .125, W), ((0, -.004, z + .02), .103, .12, W)], Z('leather'), n=24, cap=(False, False))
    for x in (-1, 1):
        r = (math.pi / 2 + tilt, 0, .28 * x); p = (.044 * x, -.121 + y, z)
        m.cyl(.036, .034, p, Z('metal'), rot=r, n=18, bevel=.005, weights=W, rough=.3); m.cyl(.0295, .038, p, Z('glass'), rot=r, n=18, bevel=.004, weights=W, rough=.1)
    m.box((.03, .012, .012), (0, -.134 + y, z), Z('metal'), bevel=.004, weights=W, rough=.3)

def cap():
    m = Model('cap'); W = {'Head': 1}
    m.loft([((0, -.004, 1.7), .104, .122, W), ((0, -.004, 1.735), .107, .125, W), ((0, -.002, 1.775), .1, .117, W), ((0, .002, 1.805), .078, .092, W), ((0, .004, 1.82), .04, .05, W)], Z('trim'), n=24)
    m.loft([((0, -.004, 1.697), .106, .124, W), ((0, -.004, 1.699), .11, .128, W), ((0, -.004, 1.718), .11, .128, W), ((0, -.004, 1.72), .105, .123, W)], Z('jacket'), n=24, cap=(False, False))
    m.loft([((0, -.095, 1.708), .088, .009, W, 2.4), ((0, -.15, 1.704), .082, .008, W, 2.4), ((0, -.19, 1.694), .055, .006, W, 2.2), ((0, -.2, 1.69), .025, .004, W)], Z('jacket'), n=16, up=(0, 0, 1))
    m.sph(.012, (0, .004, 1.823), Z('jacket'), scale=(1, 1, .6), u=8, v=6, weights=W); hairline(m); return m

def hairline(m):
    W = {'Head': 1}
    m.loft([((0, .02, 1.60), .08, .086, W), ((0, .018, 1.64), .096, .098, W), ((0, .012, 1.70), .1, .106, W), ((0, .01, 1.72), .1, .108, W)], Z('hair'), n=20, cap=(False, False))

def helmet():
    m = Model('helmet'); W = {'Head': 1}
    m.loft([((0, .008, 1.655), .116, .134, W, 2.2), ((0, .006, 1.66), .124, .142, W, 2.2), ((0, .002, 1.71), .124, .143, W, 2.2), ((0, 0, 1.76), .115, .133, W, 2.2), ((0, 0, 1.8), .09, .106, W), ((0, 0, 1.826), .05, .06, W)], Z('jacket'), n=24)
    m.v = [(x, y, max(z, 1.712 + .02 * min(1, (-.02 - y) * 12)) if y < -.02 else z) for x, y, z in m.v]  # brow line
    m.box((.05, .24, .02), (0, 0, 1.815), Z('trim'), bevel=.008, weights=W); m.box((.012, .02, .12), (.106, -.02, 1.61), Z('leather'), rot=(0, .2, 0), bevel=.003, weights=W); m.box((.012, .02, .12), (-.106, -.02, 1.61), Z('leather'), rot=(0, -.2, 0), bevel=.003, weights=W)
    goggles(m, 1.752, -.018); return m

def scarfhood():
    m = Model('hood'); W = {'Head': 1}
    m.loft([((0, .03, 1.5), .12, .13, {'Neck': .6, 'Chest': .4}), ((0, .03, 1.57), .122, .132, {'Neck': .3, 'Head': .7}), ((0, .02, 1.65), .118, .132, W), ((0, .012, 1.73), .116, .132, W), ((0, .008, 1.79), .1, .115, W), ((0, .01, 1.825), .06, .072, W)], Z('trim'), n=24)
    # open the face
    keep = [f for f in range(len(m.f))]; bad = set(i for i, v in enumerate(m.v) if v[1] < -.05 and 1.52 < v[2] < 1.745 and abs(v[0]) < .098)
    fs = [(f, s) for f, s in zip(m.f, m.smooth) if not any(i in bad for i in f)]; m.f = [f for f, _ in fs]; m.smooth = [s for _, s in fs]
    m.loft([((0, -.004, 1.555), .092, .115, W), ((0, -.006, 1.56), .098, .122, W), ((0, -.008, 1.605), .1, .13, W), ((0, -.008, 1.628), .098, .136, W), ((0, -.008, 1.63), .09, .126, W)], Z('jacket'), n=24, cap=(False, False))  # scarf over the nose
    goggles(m, 1.765, -.004); return m

def finish(m, pack, against=None):
    def big(v):  # slightly heroic head
        t = min(1, max(0, (v[2] - 1.5) / .08)); k = 1 + .13 * t
        return (v[0] * k, v[1] * k, 1.54 + (v[2] - 1.54) * k if t else v[2])
    m.v = [big(v) if (m.w[i].get('Head') or m.w[i].get('Neck')) else v for i, v in enumerate(m.v)]
    ob = m.object(angle=50)
    b = bake(ob, dist=.16, strength=1.0, weights=True)
    # AO multiplied both channels: recover zone from the source colour, keep AO in green
    src = np.array(m.c, 'f')[b['src']]; ao = b['col'][:, 1].copy()
    b['col'] = np.stack([src[:, 0] ** 2, (.25 + .75 * ao) ** 2, np.zeros(len(ao)), src[:, 3]], 1)  # Pack takes sqrt
    J = np.zeros((len(src), 4), 'u1'); Wt = np.zeros((len(src), 4), 'u1')
    for i, s in enumerate(b['src']):
        w = sorted(m.w[s].items(), key=lambda t: -t[1])[:4]; tot = sum(x for _, x in w)
        q = [round(x / tot * 255) for _, x in w]; q[0] += 255 - sum(q)
        for k, (n, _) in enumerate(w): J[i, k] = IDX[n]; Wt[i, k] = q[k]
    pack.add(m.name, b, J, Wt); return ob

if __name__ == '__main__':
    reset(); P = Pack('islander')
    P.meta['bones'] = [[n, IDX[p] if p else -1, [round(h[0], 4), round(h[2], 4), round(-h[1], 4)]] for n, p, h in BONES]; P.meta['zones'] = ZONES
    ms = [body(), hair_short(), cap(), helmet(), scarfhood()]; obs = [finish(m, P) for m in ms]; P.save()
    if len(sys.argv) > 1:
        pal = dict(jacket=0x35564f, trim=0xc9702f, pants=0x4a4438, leather=0x3a2a20, skin=0xc98f68, hair=0x2a1c15, metal=0x9a9690, glass=0x1d2b30)
        lut = [srgb(pal[z]) for z in ZONES]
        for m, o in zip(ms, obs):
            a = o.data.color_attributes['Col'].data
            for i, d in enumerate(a): d.color = (*lut[int(m.c[i][0] * 8)], 1)
        for o in obs[2:]: o.hide_render = True
        for i, o in enumerate(obs[2:]): c = o.copy(); c.hide_render = False; c.location = (.9 * (i + 1), 0, 0); bpy.context.collection.objects.link(c); b = obs[0].copy(); b.location = c.location; bpy.context.collection.objects.link(b)
        a = obs[0].copy(); a.location = (-.9, 0, 0); a.rotation_euler = (0, 0, 2.7); bpy.context.collection.objects.link(a); a = obs[1].copy(); a.location = (-.9, 0, 0); a.rotation_euler = (0, 0, 2.7); bpy.context.collection.objects.link(a)
        preview(obs, sys.argv[1], cam=(.6, -7, 1.5), look=(.9, 0, .93), lens=62, res=(1500, 800), samples=16)
