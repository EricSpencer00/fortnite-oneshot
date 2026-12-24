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
ZONES = ['jacket', 'trim', 'pants', 'leather', 'skin', 'hair', 'metal', 'glass', 'eye', 'iris', 'lip', 'sole']
def Z(name): return ((ZONES.index(name) + .5) / 12, 1.0, 0.0)
flip = lambda w: {(k[:-1] + ('R' if k[-1] == 'L' else 'L') if k[-1] in 'LR' and k not in ('Hips',) else k): v for k, v in w.items()}

def body():
    m = Model('body')
    H, S, C = {'Hips': 1}, {'Spine': 1}, {'Chest': 1}
    HS, SC = {'Hips': .5, 'Spine': .5}, {'Spine': .5, 'Chest': .5}
    # torso: field jacket, flared hem over the trousers
    m.loft([((0, .008, .862), .186, .15, H, 2.6), ((0, .008, .875), .199, .16, H, 2.6), ((0, .006, .95), .182, .14, H, 2.6), ((0, 0, 1.02), .153, .113, HS, 2.4), ((0, 0, 1.08), .152, .110, S, 2.4),
            ((0, 0, 1.15), .165, .117, S, 2.4), ((0, 0, 1.23), .184, .128, SC, 2.5), ((0, 0, 1.31), .198, .134, C, 2.5), ((0, .004, 1.375), .196, .126, C, 2.4), ((0, .008, 1.425), .165, .106, C, 2.2), ((0, .012, 1.462), .105, .084, C, 2), ((0, .012, 1.49), .072, .07, {'Chest': .5, 'Neck': .5}, 2)], Z('jacket'), n=32)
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
            ((.109, -.006, .43), .068, .074, {'UpLegL': .15, 'LoLegL': .85}), ((.111, .004, .34), .07, .077, L), ((.112, .008, .27), .069, .074, L), ((.112, .01, .235), .063, .067, L)], Z('pants'), n=22)
    m.box((.034, .1, .13), (.192, .0, .72), Z('pants'), bevel=.012, weights=U); m.box((.038, .104, .03), (.194, .0, .785), Z('trim'), bevel=.008, weights=U)
    m.loft([((.107, -.085, .575), .05, .012, UL, 3), ((.108, -.093, .55), .056, .02, UL, 3), ((.108, -.096, .5), .058, .024, UL, 3), ((.109, -.088, .45), .052, .02, L, 3), ((.109, -.08, .43), .044, .01, L, 3)], Z('leather'), n=14)  # knee pad
    # boot: shaft, foot, sole
    m.loft([((.112, .01, .3), .072, .076, L), ((.112, .01, .305), .078, .082, L), ((.112, .012, .275), .079, .083, L), ((.112, .014, .2), .067, .074, L), ((.112, .014, .13), .06, .072, {'LoLegL': .4, 'FootL': .6}), ((.112, .01, .07), .058, .08, F)], Z('leather'), n=16, cap=(False, True))
    m.loft([((.112, .083, .055), .036, .035, F, 2.6), ((.112, .07, .062), .05, .05, F, 2.6), ((.113, .0, .068), .053, .058, F, 2.6), ((.115, -.075, .058), .056, .046, F, 2.6), ((.117, -.135, .046), .053, .034, F, 2.6), ((.117, -.172, .036), .036, .02, F, 2.4)], Z('leather'), n=16, up=(0, 0, 1))
    m.loft([((.112, .096, .016), .038, .015, F, 4), ((.112, .06, .016), .055, .016, F, 4), ((.114, -.06, .016), .06, .016, F, 4), ((.117, -.14, .018), .058, .016, F, 4), ((.117, -.186, .022), .034, .012, F, 4)], Z('sole'), n=16, up=(0, 0, 1))
    # arm (left)
    UA, LA, HA = {'UpArmL': 1}, {'LoArmL': 1}, {'HandL': 1}; p = lambda t: tuple(SH + D * t)
    m.loft([(tuple(SH - D * .1 + Vector((0, 0, -.012))), .07, .062, C), (tuple(SH - D * .05), .082, .074, {'Chest': .5, 'ClavL': .3, 'UpArmL': .2}), (p(.0), .079, .076, {'ClavL': .3, 'UpArmL': .7}), (p(.05), .071, .072, UA), (p(.13), .063, .065, UA), (p(.22), .058, .06, {'UpArmL': .8, 'LoArmL': .2}), (p(.27), .056, .059, {'UpArmL': .5, 'LoArmL': .5}),
            (p(.32), .055, .057, {'UpArmL': .2, 'LoArmL': .8}), (p(.4), .051, .053, LA), (p(.455), .046, .048, LA), (p(.46), .051, .053, LA), (p(.495), .05, .052, LA), (p(.5), .04, .042, LA)], Z('jacket'), n=22)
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
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=36, v_segments=28, radius=1)
    bmesh.ops.subdivide_edges(bm, edges=[e for e in bm.edges if all(v.co.y < -.35 and abs(v.co.x) < .8 and -.9 < v.co.z < .6 for v in e.verts)], cuts=2, use_grid_fill=True)
    G = lambda d, s: math.exp(-(d / s) ** 2 / 2)
    # (x, z, width x, width z, forward metres), mirrored; z relative to the head centre
    F = [(.030, .037, .017, .0075, .0065), (.0, .040, .012, .008, .002), (.033, .013, .0145, .0105, -.0135), (.046, -.010, .015, .013, .0065), (.030, -.040, .012, .016, -.0035), (.0, .012, .0052, .017, .0085), (.0, -.006, .0058, .012, .0095), (.0, -.021, .0075, .0075, .0175), (.0105, -.0245, .0052, .0052, .0085), (.0, -.049, .019, .011, .0065), (.0, -.0665, .014, .0045, -.0032), (.0, -.086, .0135, .011, .0095), (.0, -.036, .0035, .006, -.0018)]
    for v in bm.verts:
        n = v.co.normalized(); x, y, z = n; w = .0745 + .006 * max(0, y) + .004 * max(0, z); X, Yy, Zz = x * w, y * (.090 if y < 0 else .108), z * (.121 if z < 0 else .126)
        if Zz < -.02: k = min(1, (-Zz - .02) / .1); X *= 1 - .36 * k ** 1.5; X += math.copysign(.0075, X) * G(Zz + .066, .022) * min(1, abs(x) * 1.6); Yy *= 1 - .10 * k if y < 0 else 1 - .42 * k  # jaw, nape
        X *= 1 - .05 * G(Zz - .03, .02) * (y < .2)  # temples
        if y < 0:
            fr = min(1, -y * 1.5)
            for fx, fz, sx, sz, am in F: Yy -= am * fr * G(abs(X) - fx, sx) * G(Zz - fz, sz)
        v.co = Vector((X, Yy, Zz)) + c
    m.bm(bm, Z('skin'), weights=W, rough=.55)
    for x in (-1, 1):
        m.loft([((.0745 * x, .012, 1.640), .004, .006, W), ((.0785 * x, .010, 1.650), .006, .011, W), ((.0815 * x, .012, 1.668), .0055, .016, W), ((.0835 * x, .016, 1.688), .005, .0165, W), ((.080 * x, .018, 1.698), .003, .008, W)], Z('skin'), n=12, rough=.55)
        ec = Vector((.0325 * x, -.0815, 1.678))  # eyeball, iris, pupil, lids
        m.sph(.0135, tuple(ec), Z('eye'), u=14, v=10, weights=W, rough=.15); m.sph(.0072, tuple(ec + Vector((-.0008 * x, -.0088, 0))), Z('iris'), scale=(1, .72, 1), u=12, v=8, weights=W, rough=.1); m.sph(.0036, tuple(ec + Vector((-.0009 * x, -.0128, 0))), Z('glass'), scale=(1, .55, 1), u=8, v=6, weights=W, rough=.05)
        m.loft([(tuple(ec + Vector((-.017 * x, -.004, .001))), .002, .003, W), (tuple(ec + Vector((-.009 * x, -.0125, .0075))), .0035, .0042, W), (tuple(ec + Vector((0, -.0145, .0092))), .0038, .0046, W), (tuple(ec + Vector((.010 * x, -.0105, .007))), .0035, .0042, W), (tuple(ec + Vector((.0185 * x, -.001, .001))), .002, .003, W)], Z('skin'), n=8, up=(0, 0, 1), rough=.55)
        m.loft([(tuple(ec + Vector((-.016 * x, -.004, -.002))), .0018, .0025, W), (tuple(ec + Vector((0, -.0125, -.0088))), .003, .0032, W), (tuple(ec + Vector((.018 * x, -.001, -.001))), .0018, .0025, W)], Z('skin'), n=8, up=(0, 0, 1), rough=.55)
        m.loft([((.013 * x, -.1065, 1.6995), .004, .0025, W), ((.027 * x, -.1050, 1.7045), .0052, .0032, W), ((.042 * x, -.0965, 1.7055), .0042, .0028, W), ((.054 * x, -.0835, 1.7000), .0015, .0012, W)], Z('hair'), n=8, up=(0, 0, 1))
    for z, h, y in ((1.6195, .0036, -.1085), (1.6125, .0046, -.1078)):  # lips
        m.loft([((-.022, y + .0095, 1.6162), .0014, .0012, W), ((-.011, y + .001, z), h, .004, W), ((0, y - .0008, z - (.0008 if z > 1.616 else 0)), h, .0046, W), ((.011, y + .001, z), h, .004, W), ((.022, y + .0095, 1.6162), .0014, .0012, W)], Z('lip'), n=8, up=(0, 0, 1), rough=.4)

def hair_short():
    m = Model('hair'); W = {'Head': 1}; rng = np.random.default_rng(4); C = Vector((0, -.004, 1.668))
    bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=28, v_segments=18, radius=1)
    bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < -.22 + .92 * max(0, -v.co.y) + .1 * math.sin(v.co.x * 14) - .3 * max(0, v.co.y)], context='VERTS')
    for v in bm.verts: v.co = Vector((v.co.x * .0815, v.co.y * (.098 if v.co.y < 0 else .114), v.co.z * .131)) + C
    m.bm(bm, Z('hair'), weights=W)
    for i in range(150):
        z = rng.uniform(-.1, .98); a = i * 2.39996; r = math.sqrt(1 - z * z); d = Vector((math.cos(a) * r, math.sin(a) * r, z))
        if d.z < -.05 + .8 * max(0, -d.y): continue
        p = Vector((d.x * .080, d.y * (.096 if d.y < 0 else .112), d.z * .130)) + C; side = 1 - max(0, d.z); t = (Vector((.30, -.62, .02 - .75 * side)) + d * .34 + Vector(rng.normal(size=3)) * .16); t = (t - d * t.dot(d) * .55).normalized(); l = rng.uniform(.026, .046) * (1 + .6 * max(0, d.z)); w = rng.uniform(.007, .0115)
        m.loft([(tuple(p - t * .012 - d * .004), w * .8, .004, W), (tuple(p + t * l * .35 + d * .0065), w, .0055, W), (tuple(p + t * l * .75 + d * .0075), w * .7, .0042, W), (tuple(p + t * l * 1.12 + d * .0035), .0015, .0012, W)], Z('hair'), n=6, up=tuple(d))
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
    if m.name in ('cap', 'helmet', 'hood'): m.v = [(x * (1 - .13 * min(1, max(0, (z - 1.5) / .08))), y * (1 - .11 * min(1, max(0, (z - 1.5) / .08))), z) for x, y, z in m.v]  # fit the skull
    def big(v):  # slightly heroic head
        t = min(1, max(0, (v[2] - 1.5) / .08)); k = 1 + .03 * t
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
        pal = dict(jacket=0x35564f, trim=0xc9702f, pants=0x4a4438, leather=0x3a2a20, skin=0xc98f68, hair=0x2a1c15, metal=0x9a9690, glass=0x0c1214, eye=0xe8e2d8, iris=0x5a3d24, lip=0xa8654f, sole=0x2a2622)
        lut = [srgb(pal[z]) for z in ZONES]
        for m, o in zip(ms, obs):
            a = o.data.color_attributes['Col'].data
            for i, d in enumerate(a): d.color = (*lut[int(m.c[i][0] * 12)], 1)
        for o in obs[2:]: o.hide_render = True
        for i, o in enumerate(obs[2:]): c = o.copy(); c.hide_render = False; c.location = (.9 * (i + 1), 0, 0); bpy.context.collection.objects.link(c); b = obs[0].copy(); b.location = c.location; bpy.context.collection.objects.link(b)
        a = obs[0].copy(); a.location = (-.9, 0, 0); a.rotation_euler = (0, 0, 2.7); bpy.context.collection.objects.link(a); a = obs[1].copy(); a.location = (-.9, 0, 0); a.rotation_euler = (0, 0, 2.7); bpy.context.collection.objects.link(a)
        preview(obs, sys.argv[1], cam=(.6, -7, 1.5), look=(.9, 0, .93), lens=62, res=(1500, 800), samples=16)
