"""Shared modelling helpers. Every asset ends up as one mesh whose vertex colours carry
albedo * baked AO in rgb and surface type in alpha: a<0.5 metal, a>=0.5 dielectric,
with roughness = fract(a*2). One material can then draw everything."""
import bpy, bmesh, math, json, os
import numpy as np
from mathutils import Vector, Matrix
from mathutils.bvhtree import BVHTree

ROOT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..'))

def srgb(h):
    c = [((h >> s) & 255) / 255 for s in (16, 8, 0)]
    return tuple(x / 12.92 if x <= .04045 else ((x + .055) / 1.055) ** 2.4 for x in c)

def surf(rough=.8, metal=False):
    r = min(.99, max(.02, rough))
    return r / 2 if metal else .5 + r / 2

class Model:
    """Accumulates parts. Coordinates: x right, y back->front is -y, z up (Blender). facing -y."""
    def __init__(self, name):
        self.name = name; self.v = []; self.f = []; self.c = []; self.w = []; self.smooth = []; self.n = 0
    def add_mesh(self, verts, faces, col, rough=.8, metal=False, weights=None, smooth=True):
        base = self.n
        self.v += [tuple(v) for v in verts]; self.n += len(verts)
        for f in faces: self.f.append([base + i for i in f]); self.smooth.append(smooth)
        c = srgb(col) if isinstance(col, int) else col
        self.c += [(*c, surf(rough, metal))] * len(verts)
        self.w += (weights if isinstance(weights, list) else [weights or {}] * len(verts))
    def bm(self, bm, col, rough=.8, metal=False, m=None, bevel=0, seg=2, weights=None, smooth=True, sub=0):
        if m is not None: bm.transform(m)
        if bevel: bmesh.ops.bevel(bm, geom=[e for e in bm.edges if e.is_manifold and e.calc_face_angle(0) > .5], offset=bevel, segments=seg, affect='EDGES', profile=.6, clamp_overlap=True)
        if sub: bmesh.ops.subdivide_edges(bm, edges=bm.edges[:], cuts=sub, use_grid_fill=True)
        bm.verts.index_update()
        self.add_mesh([v.co[:] for v in bm.verts], [[v.index for v in f.verts] for f in bm.faces], col, rough, metal, weights, smooth)
        bm.free()
    def box(self, size, at=(0, 0, 0), col=0xffffff, rot=(0, 0, 0), bevel=.01, taper=None, **k):
        bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1)
        for v in bm.verts:
            if taper and v.co.z > 0: v.co.x *= taper[0]; v.co.y *= taper[1]
        self.bm(bm, col, m=Matrix.Translation(at) @ euler(rot) @ Matrix.Diagonal((*size, 1)) if not bevel else None, **k) if not bevel else self._bbox(bm, size, at, rot, col, bevel, k)
    def _bbox(self, bm, size, at, rot, col, bevel, k):
        bm.transform(Matrix.Diagonal((*size, 1)))
        seg = k.pop('seg', 2)
        bmesh.ops.bevel(bm, geom=bm.edges[:], offset=min(bevel, min(size) * .45), segments=seg, affect='EDGES', profile=.6, clamp_overlap=True)
        self.bm(bm, col, m=Matrix.Translation(at) @ euler(rot), **k)
    def cyl(self, r, h, at=(0, 0, 0), col=0xffffff, rot=(0, 0, 0), r2=None, n=16, bevel=0, **k):
        bm = bmesh.new(); bmesh.ops.create_cone(bm, cap_ends=True, segments=n, radius1=r, radius2=r if r2 is None else max(r2, 1e-4), depth=h)
        self.bm(bm, col, m=Matrix.Translation(at) @ euler(rot), bevel=bevel, **k)
    def sph(self, r, at=(0, 0, 0), col=0xffffff, scale=(1, 1, 1), rot=(0, 0, 0), u=16, v=10, **k):
        bm = bmesh.new(); bmesh.ops.create_uvsphere(bm, u_segments=u, v_segments=v, radius=r)
        self.bm(bm, col, m=Matrix.Translation(at) @ euler(rot) @ Matrix.Diagonal((*scale, 1)), **k)
    def loft(self, rings, col, n=16, cap=(True, True), rough=.8, metal=False, up=(0, -1, 0)):
        """rings: (center, rx, ry, weights[, squareness][, tilt vec]). Smooth tube through them."""
        V = []; W = []; P = [Vector(r[0]) for r in rings]
        for i, r in enumerate(rings):
            t = (P[min(i + 1, len(P) - 1)] - P[max(i - 1, 0)]).normalized()
            if len(r) > 5 and r[5]: t = Vector(r[5]).normalized()
            u = Vector(up); u = (u - t * u.dot(t)).normalized(); s = u.cross(t)
            e = r[4] if len(r) > 4 and r[4] else 2
            for k in range(n):
                a = 2 * math.pi * k / n; ca, sa = math.cos(a), math.sin(a)
                x = math.copysign(abs(ca) ** (2 / e), ca) * r[1]; y = math.copysign(abs(sa) ** (2 / e), sa) * r[2]
                V.append(P[i] + s * x + u * y); W.append(r[3])
        F = [[i * n + k, i * n + (k + 1) % n, (i + 1) * n + (k + 1) % n, (i + 1) * n + k] for i in range(len(rings) - 1) for k in range(n)]
        if cap[0]: F.append(list(range(n))[::-1])
        if cap[1]: F.append([(len(rings) - 1) * n + k for k in range(n)])
        self.add_mesh(V, F, col, rough, metal, W)
    def mirror_x(self, start, wmap=lambda w: w):
        """copy everything added since vertex `start` to the other side"""
        fs = [(f, s) for f, s in zip(self.f, self.smooth) if min(f) >= start]; off = self.n - start
        self.v += [(-x, y, z) for x, y, z in self.v[start:]]; self.c += self.c[start:]; self.w += [wmap(w) for w in self.w[start:]]
        self.n = len(self.v)
        for f, s in fs: self.f.append([i + off for i in f][::-1]); self.smooth.append(s)

    def object(self, angle=38, weld=False):
        me = bpy.data.meshes.new(self.name); me.from_pydata(self.v, [], self.f); me.update()
        bm = bmesh.new(); bm.from_mesh(me); bmesh.ops.recalc_face_normals(bm, faces=bm.faces[:]); bm.to_mesh(me); bm.free()
        me.polygons.foreach_set('use_smooth', self.smooth)
        me.set_sharp_from_angle(angle=math.radians(angle))
        a = me.color_attributes.new('Col', 'FLOAT_COLOR', 'POINT'); a.data.foreach_set('color', np.array(self.c, 'f').ravel())
        ob = bpy.data.objects.new(self.name, me); bpy.context.collection.objects.link(ob); return ob

def euler(r): return Matrix.Rotation(r[2], 4, 'Z') @ Matrix.Rotation(r[1], 4, 'Y') @ Matrix.Rotation(r[0], 4, 'X')

def bake(ob, ao=True, dist=.35, strength=.75, floor=None, rays=48, weights=None, uv=False):
    """→ dict of numpy arrays, y-up, AO multiplied into colour"""
    me = ob.data; me.calc_loop_triangles()
    L = np.empty(len(me.loop_triangles) * 3, 'i'); me.loop_triangles.foreach_get('loops', L)
    lv = np.empty(len(me.loops), 'i'); me.loops.foreach_get('vertex_index', lv)
    co = np.empty(len(me.vertices) * 3, 'f'); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    nr = np.empty(len(me.loops) * 3, 'f'); me.corner_normals.foreach_get('vector', nr); nr = nr.reshape(-1, 3)
    col = np.empty(len(me.vertices) * 4, 'f'); me.color_attributes['Col'].data.foreach_get('color', col); col = col.reshape(-1, 4)
    li = L; vi = lv[li]
    key = np.concatenate([vi[:, None], np.round(nr[li] * 100).astype('i')], 1)
    if uv:
        u = np.empty(len(me.loops) * 2, 'f'); me.uv_layers.active.data.foreach_get('uv', u); u = u.reshape(-1, 2)
        key = np.concatenate([key, np.round(u[li] * 4096).astype('i')], 1)
    _, first, inv = np.unique(key, axis=0, return_index=True, return_inverse=True)
    V = vi[first]; P = co[V]; N = nr[li][first]; C = col[V].copy()
    if ao:
        bvh = BVHTree.FromPolygons([tuple(v) for v in co], [tuple(p.vertices) for p in me.polygons])
        rng = np.random.default_rng(3); d = rng.normal(size=(rays, 3)); d /= np.linalg.norm(d, axis=1)[:, None]
        for i in range(len(P)):
            n = Vector(N[i]); p = Vector(P[i]) + n * .004; occ = 0; tot = 0
            for q in d:
                q = Vector(q); k = q.dot(n)
                if k < 0: q = -q; k = -k
                tot += k; h = bvh.ray_cast(p, q, dist)
                if h[0] is not None: occ += k * (1 - h[3] / dist * .6)
                elif floor is not None and q.z < 0 and (p.z - floor) / -q.z < dist: occ += k * .7
            C[i, :3] *= 1 - strength * occ / tot
    out = dict(pos=np.stack([P[:, 0], P[:, 2], -P[:, 1]], 1), nrm=np.stack([N[:, 0], N[:, 2], -N[:, 1]], 1), col=C, idx=inv.reshape(-1).astype('u4'))
    if uv: out['uv'] = u[li][first]
    if weights is not None: out['src'] = V
    return out

class Pack:
    """assets/<name>.bin + .json: quantised vertex buffers, loaded straight into BufferGeometry"""
    def __init__(self, name): self.name = name; self.blob = bytearray(); self.meta = {'meshes': {}}
    def put(self, a):
        while len(self.blob) % 4: self.blob.append(0)
        o = len(self.blob); self.blob += a.tobytes(); return o
    def add(self, name, m, joints=None, wts=None):
        p = m['pos']; lo, hi = p.min(0), p.max(0); c = (lo + hi) / 2; s = float(max((hi - lo).max() / 2, 1e-6))
        q = np.zeros((len(p), 4), 'i2'); q[:, :3] = np.round((p - c) / s * 32767)
        n = np.zeros((len(p), 4), 'i1'); n[:, :3] = np.round(m['nrm'] * 127)
        C = m['col'].copy(); C[:, :3] = np.sqrt(np.clip(C[:, :3], 0, 1))  # gamma 2: 8 bits go further in the darks
        e = dict(n=len(p), i=len(m['idx']), c=[round(float(x), 5) for x in c], s=round(s, 6),
                 pos=self.put(q), nrm=self.put(n), col=self.put(np.round(np.clip(C, 0, 1) * 255).astype('u1')))
        big = len(p) > 65535; e['idx'] = self.put(m['idx'].astype('u4' if big else 'u2')); e['big'] = int(big)
        if 'uv' in m: e['uv'] = self.put(np.round(np.clip(m['uv'], 0, 1) * 65535).astype('u2'))
        if joints is not None: e['ji'] = self.put(joints.astype('u1')); e['jw'] = self.put(wts.astype('u1'))
        self.meta['meshes'][name] = e; print(f'{name:16s} {len(p):6d} verts {len(m["idx"]) // 3:6d} tris')
    def save(self):
        open(f'{ROOT}/assets/{self.name}.bin', 'wb').write(self.blob); json.dump(self.meta, open(f'{ROOT}/assets/{self.name}.json', 'w'), separators=(',', ':'))
        print(self.name, len(self.blob) // 1024, 'KB')

def reset(): bpy.ops.wm.read_factory_settings(use_empty=True)

def preview(obs, path, cam=(2, -4, 1.6), look=(0, 0, .9), res=(900, 700), lens=60, samples=24):
    s = bpy.context.scene; s.render.engine = 'CYCLES'; s.cycles.samples = samples; s.cycles.use_denoising = False
    mat = bpy.data.materials.new('p'); mat.use_nodes = True; nt = mat.node_tree; b = nt.nodes['Principled BSDF']
    a = nt.nodes.new('ShaderNodeVertexColor'); a.layer_name = 'Col'; nt.links.new(a.outputs[0], b.inputs['Base Color']); b.inputs['Roughness'].default_value = .6
    for o in obs: o.data.materials.clear(); o.data.materials.append(mat)
    w = bpy.data.worlds.new('w'); s.world = w; w.use_nodes = True; w.node_tree.nodes['Background'].inputs[0].default_value = (.55, .68, .85, 1); w.node_tree.nodes['Background'].inputs[1].default_value = .7
    l = bpy.data.lights.new('s', 'SUN'); l.energy = 4; l.angle = .05; l.color = (1, .86, .68); lo = bpy.data.objects.new('s', l); lo.rotation_euler = (.9, .2, -.7); s.collection.objects.link(lo)
    c = bpy.data.cameras.new('c'); c.lens = lens; co = bpy.data.objects.new('c', c); co.location = cam; co.rotation_euler = (Vector(look) - Vector(cam)).to_track_quat('-Z', 'Y').to_euler(); s.collection.objects.link(co); s.camera = co
    s.render.resolution_x, s.render.resolution_y = res; s.render.filepath = path; s.view_settings.view_transform = 'AgX'; bpy.ops.render.render(write_still=True)
