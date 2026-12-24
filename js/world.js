// The island: towns of limewashed villas, landmarks, groves, props, chests and loot
// spots. Built once per page load; match state resets separately.
import * as THREE from 'three';
import { POIS, HALF, ROADS, GROVES } from './config.js';
import { terrainHeight, setFlatPads, padHeight, terrainNormal, stampRoads, roadAt, lavenderAt } from './terrain.js';
import { addCollider, removeCollider } from './physics.js';
import { GeoBatch } from './geom.js';
import { kit, kitMat, kitMaterial, joinGeo, pack } from './assets.js';

export function mulberry32(a) {
  return function () {
    a |= 0; a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Bend each road around hills and the sea: try a few curves, keep the flattest.
function layRoad(a, b) {
  const len = Math.hypot(b.x - a.x, b.z - a.z), ux = (b.x - a.x) / len, uz = (b.z - a.z) / len;
  let best = null, bs = Infinity;
  for (const amp of [0, 14, -14, 28, -28, 44, -44]) {
    const pts = []; let cost = Math.abs(amp) * 0.15, prev = null;
    for (let d = 10; d <= len - 10; d += 4) {
      const off = Math.sin(d / len * Math.PI) * amp + Math.sin(d * 0.09) * 2.2;
      const x = a.x + ux * d - uz * off, z = a.z + uz * d + ux * off, h = terrainHeight(x, z);
      if (prev !== null) cost += Math.abs(h - prev) * 2;
      if (h < 2.4) cost += 20;
      prev = h; pts.push([x, z]);
    }
    if (cost < bs) { bs = cost; best = pts; }
  }
  return best;
}


const lin = (h) => { const c = new THREE.Color(h); return [c.r, c.g, c.b]; };
const WALLS = [0xfaf3e6, 0xf7ead0, 0xf3d9ac, 0xefc6a4, 0xf0d6c6, 0xfdf9f1, 0xe4e8dc].map(lin);
const PAINT = [0x2f6f78, 0x3f6b4f, 0x5d7f9a, 0x9c4a34, 0x6f5a8a, 0xc08a3c];
const YAW = [0, Math.PI / 2, Math.PI, -Math.PI / 2], DIR = [[0, 1], [1, 0], [0, -1], [-1, 0]];

export function buildWorld(scene, tex, mats) {
  const R = mulberry32(1337), rr = (a, b) => a + (b - a) * R();
  const pads = POIS.map((p) => ({ x: p.x, z: p.z, r: 40, y: Math.max(3, padHeight(p.x, p.z)) }));
  setFlatPads(pads); stampRoads(ROADS.map(([a, b]) => layRoad(POIS[a], POIS[b])));
  const world = { chests: [], lootSpots: [], nodes: [], pois: POIS, houses: [], landmarks: [], obstacles: null, meshes: [], details: [], spots: {} };
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p3 = new THREE.Vector3(), up = new THREE.Vector3(0, 1, 0), one = new THREE.Vector3(1, 1, 1);
  const M = (x, y, z, ry = 0, s = one) => new THREE.Matrix4().compose(new THREE.Vector3(x, y, z), new THREE.Quaternion().setFromAxisAngle(up, ry), s);
  const houseRects = [], blocked = [], vines = [];
  const near = (list, x, z, m) => list.some((o) => x > o.x0 - m && x < o.x1 + m && z > o.z0 - m && z < o.z1 + m);

  // landmarks claim the squares; Piazza Alta keeps a fountain in the middle
  POIS.forEach((p, i) => {
    const x = p.x + (i === 1 ? 14 : 0), z = p.z + (i === 1 ? 14 : 0), y = pads[i].y, h = 1.7;
    world.landmarks.push({ type: p.land, x, y, z, H: 9, x0: x - h, x1: x + h, z0: z - h, z1: z + h });
    houseRects.push({ x0: x - h - 2.5, z0: z - h - 2.5, x1: x + h + 2.5, z1: z + h + 2.5 });
    addCollider({ minX: x - h + 0.1, minY: y - 1, minZ: z - h + 0.1, maxX: x + h - 0.1, maxY: y + 9, maxZ: z + h - 0.1, kind: 'house' });
    const mesh = new THREE.Mesh(kit(p.land), kitMat()); mesh.position.set(x, y, z); mesh.castShadow = mesh.receiveShadow = true; scene.add(mesh);
  });
  houseRects.push({ x0: -4, z0: -4, x1: 4, z1: 4 });
  const onRoad = (r) => { for (let x = r.x0 + 2; x <= r.x1 - 2; x += 1) for (let z = r.z0 + 2; z <= r.z1 - 2; z += 1) if (roadAt(x, z) > 0.1) return true; return false; };

  // ------------------------------------------------------------ towns
  for (let pi = 0; pi < POIS.length; pi++) {
    const poi = POIS[pi], pad = pads[pi], inst = {}, n = pi === 1 ? 10 : 7; let placed = 0;
    const put = (name, m, color) => (inst[name] || (inst[name] = [])).push([m, color]);
    const wall = new GeoBatch(), roof = new GeoBatch(), floor = new GeoBatch(), trim = new GeoBatch(), dark = new GeoBatch();
    for (let attempt = 0; attempt < 220 && placed < n; attempt++) {
      const a = rr(0, Math.PI * 2), r = rr(11, 34);
      const w = Math.round(rr(8, 12) / 2) * 2, d = Math.round(rr(8, 12) / 2) * 2, x = Math.round(poi.x + Math.cos(a) * r), z = Math.round(poi.z + Math.sin(a) * r);
      const rect = { x0: x - w / 2 - 3, z0: z - d / 2 - 3, x1: x + w / 2 + 3, z1: z + d / 2 + 3 };
      if (houseRects.some((o) => rect.x0 < o.x1 && rect.x1 > o.x0 && rect.z0 < o.z1 && rect.z1 > o.z0) || onRoad(rect)) continue;
      houseRects.push(rect); placed++;
      const y = pad.y, twoStory = R() < 0.42, H = twoStory ? 7.6 : 4, t = 0.3, flat = R() < 0.4;
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2, batch = wall, paint = PAINT[Math.floor(R() * PAINT.length)];
      wall.tint = WALLS[Math.floor(R() * WALLS.length)];
      // cheap baked light: interiors are dimmer than facades
      wall.shade = (vx, vy, vz, nn) => {
        const inside = nn[0] * (vx - x) + nn[2] * (vz - z) < 0 && Math.abs(nn[1]) < 0.5;
        return inside ? 0.6 : 1;
      };
      wall.base = y;
      floor.shade = () => 0.72; trim.shade = (vx, vy) => (vy < y + 0.3 ? 0.7 : 1); trim.tint = lin(0xffffff);
      // two-storey stairs run along the east wall: never put the door there
      const doorSide = twoStory ? [0, 2, 3][Math.floor(R() * 3)] : Math.floor(R() * 4), dw = 1.8, dh = 2.7;
      floor.box(x0 + 0.03, y - 3, z0 + 0.03, x1 - 0.03, y + 0.15, z1 - 0.03, 0.25);
      addCollider({ minX: x0, minY: y - 3, minZ: z0, maxX: x1, maxY: y + 0.15, maxZ: z1, kind: 'house' });
      const wallSeg = (ax0, az0, ax1, az1, hasDoor, winY) => {
        // wall along x if az0==az1-t else along z
        const alongX = ax1 - ax0 > az1 - az0;
        const len = alongX ? ax1 - ax0 : az1 - az0;
        const mid = alongX ? (ax0 + ax1) / 2 : (az0 + az1) / 2;
        const parts = [];
        if (hasDoor) {
          parts.push([alongX ? ax0 : az0, mid - dw / 2, y + 0.15, y + H]);
          parts.push([mid + dw / 2, alongX ? ax1 : az1, y + 0.15, y + H]);
          parts.push([mid - dw / 2, mid + dw / 2, y + 0.15 + dh, y + H]);
        } else {
          // window opening on long walls
          if (len > 7) {
            const wy0 = y + 1.3, wy1 = y + 2.5;
            parts.push([alongX ? ax0 : az0, mid - 1, y + 0.15, y + H]);
            parts.push([mid + 1, alongX ? ax1 : az1, y + 0.15, y + H]);
            parts.push([mid - 1, mid + 1, y + 0.15, wy0]);
            parts.push([mid - 1, mid + 1, wy1, y + H]);
          } else parts.push([alongX ? ax0 : az0, alongX ? ax1 : az1, y + 0.15, y + H]);
        }
        for (const [s0, s1, py0, py1] of parts) {
          if (s1 - s0 < 0.01) continue;
          const b = alongX ? [s0, py0, az0, s1, py1, az1] : [ax0, py0, s0, ax1, py1, s1];
          batch.box(b[0], b[1], b[2], b[3], b[4], b[5], 0.27);
          addCollider({ minX: b[0], minY: b[1], minZ: b[2], maxX: b[3], maxY: b[4], maxZ: b[5], kind: 'house' });
        }
      };
      wallSeg(x0, z1 - t, x1, z1, doorSide === 0);
      wallSeg(x0, z0, x1, z0 + t, doorSide === 2);
      wallSeg(x1 - t, z0 + t, x1, z1 - t, doorSide === 1);
      wallSeg(x0, z0 + t, x0 + t, z1 - t, doorSide === 3);
      if (twoStory) {
        const fy = y + 3.8;
        floor.box(x0 + t, fy, z0 + t, x1 - t - 2.4, fy + 0.2, z1 - t, 0.25);
        addCollider({ minX: x0 + t, minY: fy, minZ: z0 + t, maxX: x1 - t - 2.4, maxY: fy + 0.2, maxZ: z1 - t, kind: 'house' });
        const sx0 = x1 - t - 2.4, sx1 = x1 - t, sz0 = z0 + t + 0.5, sz1 = sz0 + 4.2, steps = 12, rise = fy + 0.2 - y - 0.15;
        for (let s = 0; s < steps; s++) {
          const sy = y + 0.15 + ((s + 1) / steps) * rise, za = sz0 + (s / steps) * (sz1 - sz0), zb = sz0 + ((s + 1) / steps) * (sz1 - sz0);
          trim.box(sx0, y + 0.15, za, sx1, sy, zb, 0.3);
          addCollider({ minX: sx0, minY: y + 0.15, minZ: za, maxX: sx1, maxY: sy, maxZ: zb, kind: 'house' });
        }
        addCollider({ minX: sx0, minY: y + 0.15 + rise / steps, minZ: sz0, maxX: sx1, maxY: fy + 0.2 + rise / steps, maxZ: sz1, kind: 'house', ramp: { dir: 0 }, noRay: true });
      }
      // roofs you can stand on exactly where you see them
      const top = y + H;
      if (flat) {
        floor.box(x0 + 0.03, top, z0 + 0.03, x1 - 0.03, top + 0.3, z1 - 0.03, 0.25); addCollider({ minX: x0, minY: top, minZ: z0, maxX: x1, maxY: top + 0.3, maxZ: z1, kind: 'house' });
        const pw = 0.3, ph = 0.95;
        for (const [a0, b0, a1, b1] of [[x0, z0, x1, z0 + pw], [x0, z1 - pw, x1, z1], [x0, z0 + pw, x0 + pw, z1 - pw], [x1 - pw, z0 + pw, x1, z1 - pw]]) { wall.box(a0, top, b0, a1, top + ph, b1, 0.27); trim.box(a0 - 0.06, top + ph, b0 - 0.06, a1 + 0.06, top + ph + 0.1, b1 + 0.06, 0.3); addCollider({ minX: a0, minY: top, minZ: b0, maxX: a1, maxY: top + ph + 0.1, maxZ: b1, kind: 'house' }); }
        put('pot', M(x0 + 0.9, top + 0.3, z0 + 0.9)); put('pot', M(x1 - 0.9, top + 0.3, z1 - 0.9, 2)); if (R() < 0.6) put('bench', M(x, top + 0.3, z1 - 0.8, Math.PI));
      } else {
        const rise = w / 2 * 0.42, o = 0.55, ey = top + 0.3 - o * 0.42;
        roof.gable(x0, z0, x1, z1, ey, rise + o * 0.42, 0.3, o); wall.gableEnds(x0, z0 + 0.02, x1, z1 - 0.02, top, rise + 0.25, 0.27);
        const rr2 = rise + o * 0.42, hx = w / 2 + o; for (const zz of [z0 - o, z1 + o - 0.14]) for (const s of [-1, 1]) trim.slab(x + s * hx, ey + 0.02, x, ey + rr2 + 0.02, zz, zz + 0.14, 0.2);
        for (const s of [-1, 1]) roof.slab(x + s * (hx + 0.02), ey + 0.05, x + s * (hx - 0.18), ey + 0.13, z0 - o, z1 + o, 0.2);
        roof.box(x - 0.16, ey + rise + o * 0.42 - 0.05, z0 - o, x + 0.16, ey + rise + o * 0.42 + 0.12, z1 + o, 0.3);
        addCollider({ minX: x0, minY: top, minZ: z0, maxX: x1, maxY: top + 0.25, maxZ: z1, kind: 'house' });
        addCollider({ minX: x0, minY: top + 0.3, minZ: z0, maxX: x, maxY: top + 0.3 + rise, maxZ: z1, kind: 'house', ramp: { dir: 1 } });
        addCollider({ minX: x, minY: top + 0.3, minZ: z0, maxX: x1, maxY: top + 0.3 + rise, maxZ: z1, kind: 'house', ramp: { dir: 3 } });
        const cx = x + (R() < 0.5 ? -1 : 1) * w * 0.27, cz = z + rr(-d * 0.3, d * 0.3); put('chimney', M(cx, top + 0.3 + rise * 0.46, cz));
      }
      // stone plinth and string course
      trim.box(x0 - 0.07, y - 1, z0 - 0.07, x1 + 0.07, y + 0.17, z1 + 0.07, 0.3, 63 - 8);
      if (twoStory) for (const [a0, b0, a1, b1] of [[x0 - 0.08, z0 - 0.08, x1 + 0.08, z0], [x0 - 0.08, z1, x1 + 0.08, z1 + 0.08], [x0 - 0.08, z0, x0, z1], [x1, z0, x1 + 0.08, z1]]) trim.box(a0, y + 3.86, b0, a1, y + 4.06, b1, 0.3);
      for (const [qx, qz, qr] of [[x0, z0, 0], [x1, z0, -Math.PI / 2], [x1, z1, Math.PI], [x0, z1, Math.PI / 2]]) for (let k = 0; k < H / 0.8 - 0.4; k++) put('quoin', M(qx + (qx < x ? 0.12 : -0.12), y + 0.1 + k * 0.8, qz + (qz < z ? 0.12 : -0.12), qr));
      const dn = DIR[doorSide], dc = { x: x + dn[0] * w / 2, z: z + dn[1] * d / 2 };
      put('doorframe', M(dc.x + dn[0] * 0.02, y + 0.15, dc.z + dn[1] * 0.02, YAW[doorSide]), paint);
      if (R() < 0.45) put('awning', M(dc.x + dn[0] * 0.05, y - 0.1, dc.z + dn[1] * 0.05, YAW[doorSide]), paint);
      for (let s = 0; s < 4; s++) {
        const [nx, nz] = DIR[s], ox = x + nx * w / 2, oz = z + nz * d / 2, len = nx ? d - (s === 1 || s === 3 ? 0.6 : 0) : w;
        if (s !== doorSide && len > 7) { put('shutters', M(ox + nx * 0.03, y + 1.9, oz + nz * 0.03, YAW[s]), paint); if (R() < 0.55) put('flowerbox', M(ox + nx * 0.03, y + 1.9, oz + nz * 0.03, YAW[s])); }
        if (twoStory) for (const f of len > 9 ? [-0.24, 0.24] : [0]) {
          const wx = ox + (nx ? 0 : f * w), wz = oz + (nz ? 0 : f * d), e = 0.95, k = 0.6, yy = y + 5.7, g = 0.02; dark.box(wx - (nx ? 0 : e) - (nx < 0 ? g : 0), yy - k, wz - (nz ? 0 : e) - (nz < 0 ? g : 0), wx + (nx ? 0 : e) + (nx > 0 ? g : 0), yy + k, wz + (nz ? 0 : e) + (nz > 0 ? g : 0), 1);
          put('shutters', M(wx + nx * 0.03, yy, wz + nz * 0.03, YAW[s]), paint); if (R() < 0.5) put('flowerbox', M(wx + nx * 0.03, yy, wz + nz * 0.03, YAW[s]));
        }
      }
      if (R() < 0.62) { const s = (doorSide + 1 + Math.floor(R() * 3)) % 4, [nx, nz] = DIR[s], f = rr(-0.18, 0.18) * (nx ? d : w); vines.push(M(x + nx * (w / 2 + 0.02) + (nx ? 0 : f), y, z + nz * (d / 2 + 0.02) + (nz ? 0 : f), YAW[s], new THREE.Vector3(1, twoStory ? 1.55 : 1.08, 1))); }
      { const k = doorSide, tx = -DIR[k][1], tz = DIR[k][0]; if (R() < 0.7) vines.push(M(dc.x + dn[0] * 0.02 + tx * 2.1, y, dc.z + dn[1] * 0.02 + tz * 2.1, YAW[k], new THREE.Vector3(0.8, 1.02, 0.9))); }
      put('pot', M(dc.x + dn[0] * 0.7 - dn[1] * 1.7, y, dc.z + dn[1] * 0.7 + dn[0] * 1.7, R() * 6));
      world.houses.push({
        x, z, w, d, y, H, x0, x1, z0, z1, flat, doorOut: { x: dc.x + dn[0] * 1.6, z: dc.z + dn[1] * 1.6 }, doorIn: { x: dc.x - dn[0] * 1.3, z: dc.z - dn[1] * 1.3 },
        stair: twoStory ? { x: x1 - t - 1.2, z0: z0 + t + 0.5, z1: z0 + t + 4.7, top: y + 4.0, floorX: x1 - t - 3.4 } : null,
      });
      if (R() < 0.7) world.chests.push({ x: rr(x0 + 1.2, twoStory ? x1 - 3.7 : x1 - 3), y: y + 0.15, z: rr(z0 + 1.2, z1 - 1.2), rot: Math.floor(R() * 4) * Math.PI / 2 });
      world.lootSpots.push({ x: rr(x0 + 1, x1 - 3), y: y + 0.15, z: rr(z0 + 1, z1 - 1) });
      if (twoStory) { world.lootSpots.push({ x: rr(x0 + 1, x1 - 4), y: y + 4.0, z: rr(z0 + 1, z1 - 1) }); if (R() < 0.6) world.chests.push({ x: rr(x0 + 1, x1 - 4), y: y + 4.0, z: rr(z0 + 1.2, z1 - 1.2), rot: 0 }); }
      else if (flat && R() < 0.5) world.lootSpots.push({ x, y: top + 0.3, z });
    }
    // ---- street furniture
    const prop = (name, x, z, ry, hx, hz, h, m = 1, color) => {
      if (near(houseRects, x, z, -2.2) || near(blocked, x, z, m) || (h && world.houses.some((o) => Math.hypot(o.doorOut.x - x, o.doorOut.z - z) < 3.2))) return false;
      const y = terrainHeight(x, z); if (y < 0.8 && name !== 'boat') return false; if (h && roadAt(x, z) > 0.4) return false;
      put(name, M(x, y, z, ry), color); const c = { x0: x - hx, x1: x + hx, z0: z - hz, z1: z + hz }; blocked.push(c);
      if (h) { addCollider({ minX: c.x0, minY: y - 1, minZ: c.z0, maxX: c.x1, maxY: y + h, maxZ: c.z1, kind: 'house' }); if (h > 1.3) world.landmarks.push({ prop: true, x, z, y, H: h, ...c }); }
      return true;
    };
    if (pi === 1) { put('fountain', M(0, pad.y, 0)); addCollider({ minX: -1.6, minY: pad.y - 1, minZ: -1.6, maxX: 1.6, maxY: pad.y + 0.8, maxZ: 1.6, kind: 'house' }); addCollider({ minX: -0.35, minY: pad.y, minZ: -0.35, maxX: 0.35, maxY: pad.y + 2.7, maxZ: 0.35, kind: 'house' }); blocked.push({ x0: -1.8, x1: 1.8, z0: -1.8, z1: 1.8 }); world.landmarks.push({ prop: true, x: 0, z: 0, y: pad.y, x0: -1.7, x1: 1.7, z0: -1.7, z1: 1.7 }); }
    for (let i = 0, k = 0; i < 40 && k < (pi === 1 ? 5 : 2); i++) { const a = rr(0, 6.28), r = rr(6, 13), s = Math.floor(R() * 4); if (prop('stall', poi.x + Math.cos(a) * r, poi.z + Math.sin(a) * r, YAW[s], s % 2 ? 0.85 : 1.25, s % 2 ? 1.25 : 0.85, 2.3, 1.6)) k++; }
    for (let i = 0, k = 0; i < 50 && k < 6; i++) { const a = rr(0, 6.28), r = rr(5, 17); if (prop('bench', poi.x + Math.cos(a) * r, poi.z + Math.sin(a) * r, YAW[Math.floor(R() * 4)], 0.9, 0.9, 0, 0.6)) k++; }
    for (let i = 0; i < 9; i++) { const a = i / 9 * 6.283 + 0.2; prop('lamp', poi.x + Math.cos(a) * 16, poi.z + Math.sin(a) * 16, Math.atan2(Math.cos(a), Math.sin(a)) + Math.PI, 0.15, 0.15, 3, 0.8); }
    for (let i = 0, k = 0; i < 60 && k < 12; i++) { const a = rr(0, 6.28), r = rr(9, 34), x = poi.x + Math.cos(a) * r, z = poi.z + Math.sin(a) * r; if (prop('barrel', x, z, R() * 6, 0.32, 0.32, 0.9, 0.5)) { k++; if (R() < 0.6) prop('barrel', x + 0.74, z + 0.1, R() * 6, 0.32, 0.32, 0.9, 0); } }
    for (let i = 0, k = 0; i < 80 && k < 11; i++) {
      const a = rr(0, 6.28), r = rr(20, 40), v = R() < 0.5, l = 2 + Math.floor(R() * 3), x = Math.round(poi.x + Math.cos(a) * r), z = Math.round(poi.z + Math.sin(a) * r); let ok = 0;
      for (let j = 0; j < l; j++) if (prop('drywall', x + (v ? 0 : j * 2), z + (v ? j * 2 : 0), v ? Math.PI / 2 : 0, v ? 0.22 : 1, v ? 1 : 0.22, 0.9, 0)) ok++; if (ok) k++;
    }
    if (pi === 6) for (let i = 0, k = 0; i < 60 && k < 7; i++) { const a = rr(0, 6.28), r = rr(8, 36), s = Math.floor(R() * 4); if (prop('boat', poi.x + Math.cos(a) * r, poi.z + Math.sin(a) * r, YAW[s], s % 2 ? 2.1 : 0.85, s % 2 ? 0.85 : 2.1, 1.0, 0.8)) k++; }

    const add = (b, m, shadow = true) => { if (!b.pos.length) return; const mesh = new THREE.Mesh(b.build(), m); mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false; scene.add(mesh); };
    add(wall, mats.plaster); add(roof, mats.tiles); add(floor, mats.cobble, false); add(trim, mats.blocks); add(dark, mats.dark, false);
    for (const [name, list] of Object.entries(inst)) {
      const tinted = list.some((l) => l[1] !== undefined), im = new THREE.InstancedMesh(kit(name), tinted ? mats.kitPaint : kitMat(), list.length);
      list.forEach(([m, c], i) => { im.setMatrixAt(i, m); if (tinted) im.setColorAt(i, new THREE.Color(c ?? 0xffffff)); }); im.computeBoundingSphere();
      im.castShadow = !['quoin', 'flowerbox', 'shutters'].includes(name); im.receiveShadow = true; scene.add(im); world.details.push({ mesh: im, x: poi.x, z: poi.z, far: name === 'flowerbox' ? 85 : ['quoin', 'pot', 'bench', 'barrel', 'doorframe'].includes(name) ? 110 : name === 'shutters' || name === 'stall' || name === 'drywall' ? 170 : 330 });
    }
    for (let i = 0; i < 6; i++) { const lx = poi.x + rr(-38, 38), lz = poi.z + rr(-38, 38); if (near(houseRects, lx, lz, 0) || near(blocked, lx, lz, 0.6)) continue; world.lootSpots.push({ x: lx, y: terrainHeight(lx, lz), z: lz }); }
  }
  const inHouse = (world.inHouse = (x, z, m = 0) => near(houseRects, x, z, m));
  const free = (x, z, m) => !inHouse(x, z, m) && !near(blocked, x, z, m);
  world.obstacles = [...world.houses, ...world.landmarks];

  // ------------------------------------------------------------ trees
  const trees = [], F = pack('foliage').geo, taken = (x, z, d) => trees.some((t) => (t.x - x) ** 2 + (t.z - z) ** 2 < d * d);
  const plant = (kind, x, z, s, gap) => {
    const h = terrainHeight(x, z); if (h < 2.2 || Math.hypot(x, z) > HALF - 8 || !free(x, z, kind === 'cypress' ? 1.6 : 3) || roadAt(x, z) > 0 || taken(x, z, gap) || terrainNormal(x, z).y < 0.78) return false;
    trees.push({ kind, x, z, y: h, s, r: rr(0, 6.28) }); return true;
  };
  // cypress avenues along the roads, olive groves in rows, pines by the sea and on the hills
  for (const [a, b] of ROADS) { const pts = layRoad(POIS[a], POIS[b]); for (let i = 1; i < pts.length - 1; i += 2) { if (R() < 0.25) continue; const [x, z] = pts[i], [nx, nz] = pts[i + 1], l = Math.hypot(nx - x, nz - z) || 1; for (const s of [-1, 1]) if (R() < 0.8) plant('cypress', x - (nz - z) / l * 5.2 * s, z + (nx - x) / l * 5.2 * s, rr(0.85, 1.25), 3); } }
  for (const g of GROVES) for (let i = -g.r; i <= g.r; i += 6.5) for (let j = -g.r; j <= g.r; j += 6.5) if (i * i + j * j < g.r * g.r) plant('olive', g.x + i + rr(-0.6, 0.6), g.z + j + rr(-0.6, 0.6), rr(0.85, 1.2), 4);
  for (let i = 0, k = 0; i < 6000 && k < 190; i++) { const x = rr(-HALF, HALF), z = rr(-HALF, HALF), d = Math.hypot(x, z) / HALF, f = Math.sin(x * 0.021) * Math.cos(z * 0.017) + Math.sin((x + z) * 0.013); if (lavenderAt(x, z) > 0 || (d < 0.72 && f < 0.15 && R() < 0.8)) continue; if (plant(R() < 0.8 ? 'pine' : 'olive', x, z, rr(0.8, 1.3), 4.5)) k++; }
  const kinds = {}; const TR = { pine: 0.3, cypress: 0.32, olive: 0.36 }, CR = { pine: [2.2, 4.9, 7], cypress: [0.7, 1, 7.4], olive: [1.9, 2.3, 4.5] };
  for (const kind of ['pine', 'cypress', 'olive']) {
    const list = trees.filter((t) => t.kind === kind), mk = (g, m, n, sh) => { const im = new THREE.InstancedMesh(g, m, n); im.castShadow = sh; im.receiveShadow = true; im.frustumCulled = false; im.count = 0; im.userData.farShade = true; scene.add(im); return im; };
    const leaf = mats['leaf_' + kind], nearN = Math.min(list.length, 90);
    const k = (kinds[kind] = { list, trunk: mk(F[kind + '_t'], mats.trunk, list.length, true), near: mk(F[kind + '_0'], leaf, nearN, true), far: mk(F[kind + '_1'], leaf, list.length, false), cap: nearN }); k.near.customDepthMaterial = leaf.userData.depth;
    for (const t of list) {
      t.m = M(t.x, t.y, t.z, t.r, new THREE.Vector3(t.s, t.s, t.s)); const r = TR[kind] * t.s + 0.08, [cr, c0, c1] = CR[kind];
      const node = { kind: 'tree', species: kind, mat: 0, hp: 160, maxHp: 160, x: t.x, y: t.y, z: t.z, s: t.s, parts: [], alive: true }; t.node = node;
      node.collider = addCollider({ minX: t.x - r, minY: t.y - 1, minZ: t.z - r, maxX: t.x + r, maxY: t.y + (kind === 'olive' ? 2.4 : 4.5) * t.s, maxZ: t.z + r, kind: 'node', ref: node });
      node.collider2 = addCollider({ minX: t.x - cr * t.s * 0.75, minY: t.y + c0 * t.s, minZ: t.z - cr * t.s * 0.75, maxX: t.x + cr * t.s * 0.75, maxY: t.y + c1 * t.s, maxZ: t.z + cr * t.s * 0.75, kind: 'node', ref: node, noBlock: true });
      world.nodes.push(node);
    }
  }
  world.trees = kinds; world.treeT = 0;

  // ------------------------------------------------------------ limestone boulders
  for (let v = 0; v < 3; v++) {
    const rocks = []; for (let i = 0; rocks.length < 48 && i < 2500; i++) { const x = rr(-HALF - 6, HALF + 6), z = rr(-HALF - 6, HALF + 6), h = terrainHeight(x, z), shore = h > -0.8 && h < 2.2; if (h < -0.8 || (!shore && R() < 0.55) || !free(x, z, 3.2) || roadAt(x, z) > 0 || taken(x, z, 2.5)) continue; rocks.push({ x, z, y: h, s: rr(0.75, shore ? 2.4 : 1.9) }); }
    const im = new THREE.InstancedMesh(kit('rock' + v), kitMat(), rocks.length);
    rocks.forEach((r, i) => {
      im.setMatrixAt(i, M(r.x, r.y + r.s * 0.32, r.z, rr(0, 6.28), new THREE.Vector3(r.s * 1.25, r.s * 0.95, r.s * 1.2)));
      const node = { kind: 'rock', mat: 1, hp: 220, maxHp: 220, x: r.x, y: r.y, z: r.z, s: r.s, parts: [[im, i]], alive: true };
      node.collider = addCollider({ minX: r.x - r.s * 0.95, minY: r.y - 2, minZ: r.z - r.s * 0.95, maxX: r.x + r.s * 0.95, maxY: r.y + r.s * 1.05, maxZ: r.z + r.s * 0.95, kind: 'node', ref: node }); world.nodes.push(node);
    });
    im.castShadow = im.receiveShadow = true; scene.add(im); world.meshes.push(im);
  }

  // ------------------------------------------------------------ cars and crates
  const cars = [], carC = [0xc9d6c4, 0x7fa6a3, 0xe2b75a, 0xb4482f, 0xeee4cc, 0x4d6f86];
  for (const poi of POIS) for (let i = 0; i < 4; i++) { const x = poi.x + rr(-36, 36), z = poi.z + rr(-36, 36); if (!free(x, z, 2.6) || Math.hypot(x - poi.x, z - poi.z) < 7) continue; cars.push({ x, y: terrainHeight(x, z), z, rot: R() < 0.5 ? 0 : Math.PI / 2, c: carC[Math.floor(R() * carC.length)] }); blocked.push({ x0: x - 2.2, x1: x + 2.2, z0: z - 2.2, z1: z + 2.2 }); }
  const carM = new THREE.InstancedMesh(kit('car'), mats.kitPaint, cars.length);
  cars.forEach((c, i) => {
    carM.setMatrixAt(i, M(c.x, c.y, c.z, c.rot)); carM.setColorAt(i, new THREE.Color(c.c)); const hx = c.rot ? 0.95 : 2.0, hz = c.rot ? 2.0 : 0.95;
    const node = { kind: 'car', mat: 2, hp: 300, maxHp: 300, x: c.x, y: c.y, z: c.z, s: 1, parts: [[carM, i]], alive: true };
    node.collider = addCollider({ minX: c.x - hx, minY: c.y - 0.5, minZ: c.z - hz, maxX: c.x + hx, maxY: c.y + 1.68, maxZ: c.z + hz, kind: 'node', ref: node }); world.nodes.push(node);
  });
  carM.castShadow = carM.receiveShadow = true; scene.add(carM); world.meshes.push(carM);
  const crates = [], tryCrate = (x, z) => {
    const h = terrainHeight(x, z); if (h < 2 || !free(x, z, 0) || inHouse(x, z, -1) || roadAt(x, z) > 0.5) return;
    if (world.nodes.some((n) => Math.abs(n.x - x) < 2.6 && Math.abs(n.z - z) < 2.6) || crates.some((c) => Math.abs(c.x - x) < 1.2 && Math.abs(c.z - z) < 1.2) || world.houses.some((o) => Math.hypot(o.doorOut.x - x, o.doorOut.z - z) < 3)) return; crates.push({ x, y: h, z });
  };
  const cluster = (x, z) => { const n = 1 + Math.floor(R() * 3), v = R() < 0.5; for (let k = 0; k < n; k++) tryCrate(x + (v ? 0 : k * 1.22), z + (v ? k * 1.22 : 0)); };
  for (const poi of POIS) for (let i = 0; i < 7; i++) { const a = rr(0, 6.28), r = rr(7, 34); cluster(poi.x + Math.cos(a) * r, poi.z + Math.sin(a) * r); }
  for (let i = 0; i < 500 && crates.length < 130; i++) { const x = rr(-190, 190), z = rr(-190, 190), v = roadAt(x, z); if (v > 0.02 && v < 0.5) cluster(x, z); }
  const crateM = new THREE.InstancedMesh(kit('crate'), kitMat(), crates.length);
  crates.forEach((c, i) => {
    crateM.setMatrixAt(i, M(c.x, c.y - 0.03, c.z)); const node = { kind: 'crate', mat: 0, hp: 100, maxHp: 100, x: c.x, y: c.y, z: c.z, s: 1, parts: [[crateM, i]], alive: true };
    node.collider = addCollider({ minX: c.x - 0.6, minY: c.y - 0.5, minZ: c.z - 0.6, maxX: c.x + 0.6, maxY: c.y + 1.15, maxZ: c.z + 0.6, kind: 'node', ref: node }); world.nodes.push(node);
  });
  crateM.castShadow = crateM.receiveShadow = true; scene.add(crateM); world.meshes.push(crateM);
  world.clear = (x, z, m = 0.7) => !near(blocked, x, z, m - 0.1) && !world.nodes.some((n) => { const c = n.collider; return x > c.minX - m && x < c.maxX + m && z > c.minZ - m && z < c.maxZ + m; });
  world.lootSpots = world.lootSpots.filter((s) => world.clear(s.x, s.z));

  { const n = vines.length, vl = new THREE.InstancedMesh(F.vine_0, mats.leaf_vine, n), vt = new THREE.InstancedMesh(F.vine_t, kitMat(), n); vines.forEach((m, i) => { vl.setMatrixAt(i, m); vt.setMatrixAt(i, m); }); vl.castShadow = vl.receiveShadow = vt.receiveShadow = true; vl.customDepthMaterial = mats.leaf_vine.userData.depth; scene.add(vl, vt); }

  // ------------------------------------------------------------ oleander (decor)
  const bushes = []; for (let i = 0; bushes.length < 260 && i < 4000; i++) { const x = rr(-HALF, HALF), z = rr(-HALF, HALF), h = terrainHeight(x, z); if (h < 2.4 || !free(x, z, 0.8) || roadAt(x, z) > 0.1 || lavenderAt(x, z) > 0 || !world.clear(x, z, 0.4)) continue; bushes.push({ x, y: h, z, s: rr(0.7, 1.35) }); }
  const bm = new THREE.InstancedMesh(F.shrub_0, mats.leaf_shrub, bushes.length); bushes.forEach((b, i) => bm.setMatrixAt(i, M(b.x, b.y - 0.05, b.z, rr(0, 6.28), new THREE.Vector3(b.s, b.s, b.s)))); bm.receiveShadow = true; bm.castShadow = true; bm.customDepthMaterial = mats.leaf_shrub.userData.depth; scene.add(bm);

  // ------------------------------------------------------------ islands on the horizon
  const isles = []; for (let i = 0; i < 9; i++) {
    const a = i * 0.72 + rr(-0.2, 0.2), D = rr(1000, 2300), hgt = rr(90, 260), rad = rr(200, 480), g = new THREE.PlaneGeometry(2, 2, 40, 40).rotateX(-Math.PI / 2), pos = g.attributes.position, sx = rr(0, 90), st = rr(0.7, 1.8), col = [];
    for (let k = 0; k < pos.count; k++) { const u = pos.getX(k), v = pos.getZ(k), r = Math.min(1, Math.hypot(u, v)), th = Math.atan2(v, u); const nz = Math.sin(th * 3 + sx) * 0.12 + Math.sin(th * 7 + sx * 2) * 0.06 + Math.sin(u * 9 + sx) * Math.sin(v * 8) * 0.12; const e = Math.max(0, 1 - r * (1.1 + nz)), y = (Math.pow(e, 0.8) * (0.75 + nz * 1.6) + (e > 0 ? 0.10 : 0)) * hgt; pos.setXYZ(k, u * rad * st, y - 4, v * rad); }
    g.computeVertexNormals(); for (let k = 0; k < pos.count; k++) { const s = g.attributes.normal.getY(k); const c = s > 0.72 ? [0.16, 0.18, 0.07] : [0.46, 0.38, 0.27]; col.push(...c); } g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.rotateY(rr(0, 6)); g.translate(Math.cos(a) * D, 0, Math.sin(a) * D); isles.push(g);
  }
  for (const g of isles) { const m = new THREE.Mesh(g, mats.isle); m.matrixAutoUpdate = false; scene.add(m); }

  // ------------------------------------------------------------ wild loot
  for (let i = 0, k = 0; k < 40 && i < 4000; i++) { const x = rr(-HALF * 0.8, HALF * 0.8), z = rr(-HALF * 0.8, HALF * 0.8), h = terrainHeight(x, z); if (h < 1.5 || inHouse(x, z, 1) || !world.clear(x, z)) continue; world.lootSpots.push({ x, y: h, z }); k++; }
  for (let i = 0, k = 0; k < 14 && i < 4000; i++) { const x = rr(-HALF * 0.75, HALF * 0.75), z = rr(-HALF * 0.75, HALF * 0.75), h = terrainHeight(x, z); if (h < 2 || inHouse(x, z, 2) || !world.clear(x, z, 1)) continue; world.chests.push({ x, y: h, z, rot: rr(0, 6.28) }); k++; }
  world.saved = world.meshes.map((m) => m.instanceMatrix.array.slice());
  void joinGeo; void kitMaterial; void m4; void q; void sc; void p3;
  return world;
}

// Trees near the camera get full crowns and shadows, the rest a quarter of the cards.
const NEAR = 62;
export function updateWorld(world, cam, dt, force = false, all = false) {
  if (!force && (world.treeT -= dt) > 0) return; world.treeT = 0.3; const cx = cam.x, cz = cam.z;
  for (const k of Object.values(world.trees)) {
    let a = 0, b = 0, c = 0;
    for (const t of k.list) { if (!t.node.alive) continue; const d2 = (t.x - cx) ** 2 + (t.z - cz) ** 2; k.trunk.setMatrixAt(c++, t.m); if (d2 < NEAR * NEAR && a < k.cap) k.near.setMatrixAt(a++, t.m); else k.far.setMatrixAt(b++, t.m); }
    k.trunk.count = c; k.near.count = a; k.far.count = b; for (const m of [k.trunk, k.near, k.far]) m.instanceMatrix.needsUpdate = true;
  }
  for (const d of world.details) d.mesh.visible = all || (d.x - cx) ** 2 + (d.z - cz) ** 2 < d.far * d.far;
}

export function restoreNodes(world) {
  world.meshes.forEach((m, i) => { m.instanceMatrix.array.set(world.saved[i]); m.instanceMatrix.needsUpdate = true; });
  for (const n of world.nodes) { if (!n.alive) { addCollider(n.collider); if (n.collider2) addCollider(n.collider2); } n.alive = true; n.hp = n.maxHp; }
  world.treeT = 0;
}

const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
export function destroyNode(world, node) {
  node.alive = false; world.treeT = 0;
  removeCollider(node.collider); if (node.collider2) removeCollider(node.collider2);
  for (const [mesh, i] of node.parts) { mesh.setMatrixAt(i, hidden); mesh.instanceMatrix.needsUpdate = true; }
}
