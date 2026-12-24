// Static island content: towns (enterable houses), trees, rocks, cars, chests,
// loot spawn points. Built once per page load; match state resets separately.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { POIS, HALF, ROADS } from './config.js';
import { terrainHeight, setFlatPads, padHeight, terrainNormal, stampRoads, roadAt } from './terrain.js';
import { addCollider, removeCollider } from './physics.js';
import { GeoBatch } from './geom.js';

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

// One vertex-coloured mesh for every town's landmark: silhouettes to navigate by.
function buildLandmarks(scene, spots) {
  const geos = [], c = new THREE.Color();
  const put = (g, hex, x, y, z) => {
    if (g.index) g = g.toNonIndexed();
    g.deleteAttribute('uv'); g.translate(x, y, z);
    const n = g.attributes.position.count, col = new Float32Array(n * 3); c.set(hex);
    for (let i = 0; i < n; i++) col.set([c.r, c.g, c.b], i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(col, 3)); geos.push(g);
  };
  const box = (w, h, d, hex, x, y, z) => put(new THREE.BoxGeometry(w, h, d), hex, x, y + h / 2, z);
  const cyl = (rt, rb, h, hex, x, y, z, n = 16) => put(new THREE.CylinderGeometry(rt, rb, h, n), hex, x, y + h / 2, z);
  const make = {
    clock(x, y, z) { // Pleasant Plaza
      box(3, 11, 3, 0xe9dcc0, x, y, z); box(3.6, 0.5, 3.6, 0x8a5a3a, x, y + 11, z); cyl(0, 2.6, 3, 0x3b6ea8, x, y + 11.5, z, 4);
      for (const [dx, dz] of [[0, 1.55], [0, -1.55], [1.55, 0], [-1.55, 0]]) { box(dx ? 0.1 : 2, 2, dz ? 0.1 : 2, 0xffffff, x + dx, y + 8, z + dz); box(dx ? 0.16 : 0.18, 0.9, dz ? 0.16 : 0.18, 0x222222, x + dx, y + 9, z + dz); }
    },
    tower(x, y, z) { // Tilted Tiles
      for (let i = 0; i < 6; i++) { box(3.2 - i * 0.2, 3, 3.2 - i * 0.2, i % 2 ? 0x4a90c2 : 0xdfe7ee, x + i * 0.12, y + i * 3, z); }
      cyl(0.08, 0.12, 5, 0xd94343, x + 0.7, y + 18, z, 6);
    },
    lighthouse(x, y, z) { // Salty Sands
      for (let i = 0; i < 5; i++) cyl(1.5 - i * 0.12, 1.62 - i * 0.12, 3, i % 2 ? 0xd94343 : 0xffffff, x, y + i * 3, z);
      cyl(1.7, 1.7, 0.3, 0x333333, x, y + 15, z); cyl(0.9, 0.9, 1.6, 0xffe9a0, x, y + 15.3, z); cyl(0, 1.4, 1.2, 0xd94343, x, y + 16.9, z);
    },
    water(x, y, z) { // Retail Rows
      for (const [dx, dz] of [[1.3, 1.3], [-1.3, 1.3], [1.3, -1.3], [-1.3, -1.3]]) box(0.3, 9, 0.3, 0x6b6f76, x + dx, y, z + dz);
      box(3, 0.2, 0.2, 0x6b6f76, x, y + 4, z + 1.3); box(3, 0.2, 0.2, 0x6b6f76, x, y + 4, z - 1.3);
      cyl(2.6, 2.6, 4, 0x58b0a6, x, y + 9, z); cyl(0, 2.9, 1.5, 0x3d7f78, x, y + 13, z); cyl(2.64, 2.64, 0.7, 0xffffff, x, y + 10.6, z);
    },
    mast(x, y, z) { // Lonely Lodge
      for (let i = 0; i < 6; i++) { cyl(0.5 - i * 0.07, 0.57 - i * 0.07, 3.2, i % 2 ? 0xffffff : 0xe0502f, x, y + i * 3.2, z, 6); }
      box(2, 0.3, 2, 0x555a60, x, y, z); cyl(1.1, 0.3, 0.5, 0xe8eef2, x + 0.7, y + 13, z); box(0.4, 0.4, 0.4, 0xff3b3b, x, y + 19.2, z);
    },
    stones(x, y, z) { // Misty Meadow
      for (let i = 0; i < 6; i++) { const a = i / 6 * 6.283; box(0.9, 3.4 + (i % 3) * 0.6, 0.6, 0x8c9198, x + Math.cos(a) * 1.3, y, z + Math.sin(a) * 1.3); }
      cyl(0.1, 0.9, 9, 0xa6adb5, x, y, z, 5); cyl(0.5, 0.5, 0.8, 0x8ef0e0, x, y + 9, z, 6);
    },
    silo(x, y, z) { // Frenzy Farm
      cyl(1.6, 1.6, 9, 0xc9d1d8, x, y, z); put(new THREE.SphereGeometry(1.6, 16, 8, 0, 6.283, 0, 1.571), 0xb5432f, x, y + 9, z);
      for (let i = 1; i < 4; i++) cyl(1.65, 1.65, 0.18, 0x8a939b, x, y + i * 2.3, z);
    },
  };
  for (const s of spots) make[s.type](s.x, s.y, s.z);
  const mesh = new THREE.Mesh(mergeGeometries(geos), new THREE.MeshLambertMaterial({ vertexColors: true, side: THREE.FrontSide }));
  mesh.castShadow = mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
  scene.add(mesh);
}
const LANDMARKS = ['clock', 'tower', 'lighthouse', 'water', 'mast', 'stones', 'silo']; // same order as POIS

export function buildWorld(scene, tex, mats) {
  const R = mulberry32(1337);
  const rr = (a, b) => a + (b - a) * R();

  // flatten a pad under every town
  const pads = POIS.map((p) => ({ x: p.x, z: p.z, r: 40, y: Math.max(3, padHeight(p.x, p.z)) }));
  setFlatPads(pads);
  stampRoads(ROADS.map(([a, b]) => layRoad(POIS[a], POIS[b])));

  const world = {
    chests: [], lootSpots: [], nodes: [], pois: POIS, houses: [],
    landmarks: [], obstacles: null, meshes: [],
  };

  // ------------------------------------------------------------ towns
  const houseRects = [];
  // landmarks claim the plaza first (Tilted keeps a house in the middle, so its tower sits beside it)
  POIS.forEach((p, i) => {
    const x = p.x + (i === 1 ? 13 : 0), z = p.z + (i === 1 ? 13 : 0), y = pads[i].y, h = 1.7;
    world.landmarks.push({ type: LANDMARKS[i], x, y, z, H: 9, x0: x - h, x1: x + h, z0: z - h, z1: z + h });
    houseRects.push({ x0: x - h - 2, z0: z - h - 2, x1: x + h + 2, z1: z + h + 2 });
    addCollider({ minX: x - h + 0.1, minY: y - 1, minZ: z - h + 0.1, maxX: x + h - 0.1, maxY: y + 9, maxZ: z + h - 0.1, kind: 'house' });
  });
  buildLandmarks(scene, world.landmarks);
  const onRoad = (r) => { for (let x = r.x0 + 2; x <= r.x1 - 2; x += 1) for (let z = r.z0 + 2; z <= r.z1 - 2; z += 1) if (roadAt(x, z) > 0.1) return true; return false; };
  for (let pi = 0; pi < POIS.length; pi++) {
    const poi = POIS[pi], pad = pads[pi];
    const brick = new GeoBatch(), wood = new GeoBatch(), roof = new GeoBatch(), floor = new GeoBatch(), trim = new GeoBatch();
    const n = pi === 1 ? 10 : 7;
    let placed = 0;
    for (let attempt = 0; attempt < 160 && placed < n; attempt++) {
      const a = rr(0, Math.PI * 2), r = attempt === 0 && pi === 1 ? 0 : rr(8, 34);
      const w = Math.round(rr(8, 12) / 2) * 2, d = Math.round(rr(8, 12) / 2) * 2;
      const x = Math.round(poi.x + Math.cos(a) * r), z = Math.round(poi.z + Math.sin(a) * r);
      const rect = { x0: x - w / 2 - 3, z0: z - d / 2 - 3, x1: x + w / 2 + 3, z1: z + d / 2 + 3 };
      if (houseRects.some((o) => rect.x0 < o.x1 && rect.x1 > o.x0 && rect.z0 < o.z1 && rect.z1 > o.z0) || onRoad(rect)) continue;
      houseRects.push(rect);
      placed++;
      const y = pad.y;
      const twoStory = R() < 0.3;
      const H = twoStory ? 7.6 : 4;
      const t = 0.3;
      const x0 = x - w / 2, x1 = x + w / 2, z0 = z - d / 2, z1 = z + d / 2;
      const batch = R() < 0.5 ? brick : wood;
      // two-storey stairs run along the east wall: never put the door there
      const doorSide = twoStory ? [0, 2, 3][Math.floor(R() * 3)] : Math.floor(R() * 4);
      const dw = 1.8, dh = 2.7;
      // foundation slab (also floor) — goes down into terrain
      floor.box(x0, y - 3, z0, x1, y + 0.15, z1, 0.25);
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
          batch.box(b[0], b[1], b[2], b[3], b[4], b[5], 0.3);
          addCollider({ minX: b[0], minY: b[1], minZ: b[2], maxX: b[3], maxY: b[4], maxZ: b[5], kind: 'house' });
        }
      };
      wallSeg(x0, z1 - t, x1, z1, doorSide === 0);
      wallSeg(x0, z0, x1, z0 + t, doorSide === 2);
      wallSeg(x1 - t, z0 + t, x1, z1 - t, doorSide === 1);
      wallSeg(x0, z0 + t, x0 + t, z1 - t, doorSide === 3);
      if (twoStory) {
        // upper floor with a stair hole + a solid ramp-stair
        const fy = y + 3.8;
        floor.box(x0 + t, fy, z0 + t, x1 - t - 2.4, fy + 0.2, z1 - t, 0.25);
        addCollider({ minX: x0 + t, minY: fy, minZ: z0 + t, maxX: x1 - t - 2.4, maxY: fy + 0.2, maxZ: z1 - t, kind: 'house' });
        // stair along +z on the x1 side
        const sx0 = x1 - t - 2.4, sx1 = x1 - t, sz0 = z0 + t + 0.5, sz1 = sz0 + 4.2;
        const steps = 12, rise = fy + 0.2 - y - 0.15;
        for (let s = 0; s < steps; s++) {
          const sy = y + 0.15 + ((s + 1) / steps) * rise;
          const za = sz0 + (s / steps) * (sz1 - sz0), zb = sz0 + ((s + 1) / steps) * (sz1 - sz0);
          trim.box(sx0, y + 0.15, za, sx1, sy, zb, 0.5); // solid steps
          // each step is solid too: nobody gets under or inside the staircase
          addCollider({ minX: sx0, minY: y + 0.15, minZ: za, maxX: sx1, maxY: sy, maxZ: zb, kind: 'house' });
        }
        // smooth walking surface that touches every tread's nose (feet never sink into a step)
        addCollider({ minX: sx0, minY: y + 0.15 + rise / steps, minZ: sz0, maxX: sx1, maxY: fy + 0.2 + rise / steps, maxZ: sz1, kind: 'house', ramp: { dir: 0 }, noRay: true });
      }
      // roof (flat collider on top so you can stand on it)
      roof.gable(x0, z0, x1, z1, y + H, Math.min(w, 10) * 0.32, 0.3);
      batch.gableEnds(x0, z0, x1, z1, y + H, Math.min(w, 10) * 0.32, 0.3);
      addCollider({ minX: x0, minY: y + H, minZ: z0, maxX: x1, maxY: y + H + 0.3, maxZ: z1, kind: 'house' });
      trim.box(x0 - 0.15, y + 0.15, z0 - 0.15, x0 + 0.15, y + H, z0 + 0.15, 0.5);
      trim.box(x1 - 0.15, y + 0.15, z0 - 0.15, x1 + 0.15, y + H, z0 + 0.15, 0.5);
      trim.box(x0 - 0.15, y + 0.15, z1 - 0.15, x0 + 0.15, y + H, z1 + 0.15, 0.5);
      trim.box(x1 - 0.15, y + 0.15, z1 - 0.15, x1 + 0.15, y + H, z1 + 0.15, 0.5);
      // navigation metadata for bots: door in/out points and the stair column
      const dn = [[0, 1], [1, 0], [0, -1], [-1, 0]][doorSide];
      const dc = { x: x + dn[0] * w / 2, z: z + dn[1] * d / 2 };
      const house = {
        x, z, w, d, y, H, x0, x1, z0, z1,
        doorOut: { x: dc.x + dn[0] * 1.6, z: dc.z + dn[1] * 1.6 },
        doorIn: { x: dc.x - dn[0] * 1.3, z: dc.z - dn[1] * 1.3 },
        stair: twoStory ? { x: x1 - t - 1.2, z0: z0 + t + 0.5, z1: z0 + t + 4.7, top: y + 4.0, floorX: x1 - t - 3.4 } : null,
      };
      world.houses.push(house);

      // chest + loot inside
      if (R() < 0.7) {
        const cx = rr(x0 + 1.2, x1 - 3), cz = rr(z0 + 1.2, z1 - 1.2);
        world.chests.push({ x: cx, y: y + 0.15, z: cz, rot: Math.floor(R() * 4) * Math.PI / 2 });
      }
      world.lootSpots.push({ x: rr(x0 + 1, x1 - 3), y: y + 0.15, z: rr(z0 + 1, z1 - 1) });
      if (twoStory) {
        world.lootSpots.push({ x: rr(x0 + 1, x1 - 4), y: y + 4.0, z: rr(z0 + 1, z1 - 1) });
        if (R() < 0.6) world.chests.push({ x: rr(x0 + 1, x1 - 4), y: y + 4.0, z: rr(z0 + 1.2, z1 - 1.2), rot: 0 });
      }
    }
    const add = (b, m, shadow = true) => {
      if (!b.pos.length) return;
      const mesh = new THREE.Mesh(b.build(), m);
      mesh.castShadow = shadow; mesh.receiveShadow = true; mesh.matrixAutoUpdate = false;
      scene.add(mesh);
    };
    add(brick, mats.brick); add(wood, mats.wood); add(roof, mats.roof); add(floor, mats.floor, false); add(trim, mats.trim);
    // a few outdoor loot spots around town
    for (let i = 0; i < 6; i++) {
      const lx = poi.x + rr(-38, 38), lz = poi.z + rr(-38, 38);
      if (houseRects.some((o) => lx > o.x0 && lx < o.x1 && lz > o.z0 && lz < o.z1)) continue;
      world.lootSpots.push({ x: lx, y: terrainHeight(lx, lz), z: lz });
    }
  }
  const inHouse = (x, z, m = 0) => houseRects.some((o) => x > o.x0 - m && x < o.x1 + m && z > o.z0 - m && z < o.z1 + m);
  world.inHouse = inHouse;
  world.obstacles = [...world.houses, ...world.landmarks];

  // ------------------------------------------------------------ trees (instanced)
  const trees = [];
  for (let i = 0; trees.length < 380 && i < 4000; i++) {
    const x = rr(-HALF, HALF), z = rr(-HALF, HALF);
    const h = terrainHeight(x, z);
    if (h < 2.6 || inHouse(x, z, 3) || roadAt(x, z) > 0) continue;
    if (terrainNormal(x, z).y < 0.75) continue;
    // clustered forests
    const f = Math.sin(x * 0.021) * Math.cos(z * 0.017) + Math.sin((x + z) * 0.013);
    if (f < -0.2 && R() < 0.75) continue;
    trees.push({ x, z, y: h, s: rr(0.8, 1.35) });
  }
  const trunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4, 7, 1, true); trunkGeo.translate(0, 2, 0);
  const folGeo = new THREE.IcosahedronGeometry(2.3, 1);
  const trunkMesh = new THREE.InstancedMesh(trunkGeo, mats.bark, trees.length);
  const folMesh = new THREE.InstancedMesh(folGeo, mats.leaves, trees.length * 2);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion(), sc = new THREE.Vector3(), p3 = new THREE.Vector3();
  const up = new THREE.Vector3(0, 1, 0);
  trees.forEach((t, i) => {
    q.setFromAxisAngle(up, rr(0, 6.28));
    m4.compose(p3.set(t.x, t.y - 0.2, t.z), q, sc.set(t.s, t.s, t.s)); trunkMesh.setMatrixAt(i, m4);
    m4.compose(p3.set(t.x, t.y + 4.4 * t.s, t.z), q, sc.set(t.s * 1.15, t.s * 1.0, t.s * 1.15)); folMesh.setMatrixAt(i * 2, m4);
    m4.compose(p3.set(t.x + 0.3 * t.s, t.y + 6.3 * t.s, t.z - 0.2 * t.s), q, sc.set(t.s * 0.78, t.s * 0.8, t.s * 0.78)); folMesh.setMatrixAt(i * 2 + 1, m4);
    const node = { kind: 'tree', mat: 0, hp: 160, maxHp: 160, x: t.x, y: t.y, z: t.z, s: t.s, parts: [[trunkMesh, i], [folMesh, i * 2], [folMesh, i * 2 + 1]], alive: true };
    node.collider = addCollider({ minX: t.x - 0.45 * t.s, minY: t.y - 1, minZ: t.z - 0.45 * t.s, maxX: t.x + 0.45 * t.s, maxY: t.y + 4 * t.s, maxZ: t.z + 0.45 * t.s, kind: 'node', ref: node });
    node.collider2 = addCollider({ minX: t.x - 1.6 * t.s, minY: t.y + 3 * t.s, minZ: t.z - 1.6 * t.s, maxX: t.x + 1.6 * t.s, maxY: t.y + 7 * t.s, maxZ: t.z + 1.6 * t.s, kind: 'node', ref: node, noBlock: true });
    world.nodes.push(node);
  });
  trunkMesh.castShadow = folMesh.castShadow = true;
  trunkMesh.receiveShadow = folMesh.receiveShadow = true;
  scene.add(trunkMesh, folMesh);
  world.meshes.push(trunkMesh, folMesh);

  // ------------------------------------------------------------ rocks
  const rocks = [];
  for (let i = 0; rocks.length < 140 && i < 3000; i++) {
    const x = rr(-HALF, HALF), z = rr(-HALF, HALF);
    const h = terrainHeight(x, z);
    if (h < 1 || inHouse(x, z, 3) || roadAt(x, z) > 0) continue;
    rocks.push({ x, z, y: h, s: rr(0.8, 2.1) });
  }
  const rockGeo = new THREE.DodecahedronGeometry(1, 0);
  const rockMesh = new THREE.InstancedMesh(rockGeo, mats.rock, rocks.length);
  rocks.forEach((r, i) => {
    q.setFromEuler(new THREE.Euler(rr(0, 3), rr(0, 6), rr(0, 3)));
    m4.compose(p3.set(r.x, r.y + r.s * 0.3, r.z), q, sc.set(r.s * 1.12, r.s * 0.95, r.s * 1.08));
    rockMesh.setMatrixAt(i, m4);
    const node = { kind: 'rock', mat: 1, hp: 220, maxHp: 220, x: r.x, y: r.y, z: r.z, s: r.s, parts: [[rockMesh, i]], alive: true };
    node.collider = addCollider({ minX: r.x - r.s, minY: r.y - 2, minZ: r.z - r.s, maxX: r.x + r.s, maxY: r.y + r.s * 1.1, maxZ: r.z + r.s, kind: 'node', ref: node });
    world.nodes.push(node);
  });
  rockMesh.castShadow = true; rockMesh.receiveShadow = true;
  scene.add(rockMesh);
  world.meshes.push(rockMesh);

  // ------------------------------------------------------------ cars (metal, instanced)
  const carColors = [0xd94343, 0x3b7dd8, 0xf2c14e, 0x5cbf73, 0xeeeeee];
  const cars = [];
  for (const poi of POIS) for (let i = 0; i < 3; i++) {
    const x = poi.x + rr(-36, 36), z = poi.z + rr(-36, 36);
    if (inHouse(x, z, 2.5)) continue;
    cars.push({ x, y: terrainHeight(x, z), z, rot: R() < 0.5 ? 0 : Math.PI / 2, color: carColors[Math.floor(R() * carColors.length)] });
  }
  const at = (g, x, y, z) => g.translate(x, y, z);
  const wheel = (x, z) => at(new THREE.CylinderGeometry(0.42, 0.42, 0.3, 10).rotateX(Math.PI / 2), x, 0.42, z);
  const carMeshes = [
    new THREE.InstancedMesh(mergeGeometries([at(new THREE.BoxGeometry(4.2, 0.6, 2), 0, 0.72, 0), at(new THREE.BoxGeometry(2.3, 0.12, 1.84), -0.2, 1.98, 0), at(new THREE.BoxGeometry(1.1, 0.14, 1.8), 1.4, 1.08, 0)]), new THREE.MeshLambertMaterial(), cars.length),
    new THREE.InstancedMesh(at(new THREE.BoxGeometry(2.2, 0.95, 1.76), -0.2, 1.47, 0), mats.glass, cars.length),
    new THREE.InstancedMesh(mergeGeometries([wheel(1.4, 1), wheel(-1.4, 1), wheel(1.4, -1), wheel(-1.4, -1)]), mats.tire, cars.length),
  ];
  cars.forEach((c, i) => {
    q.setFromAxisAngle(up, c.rot); m4.compose(p3.set(c.x, c.y, c.z), q, sc.set(1, 1, 1));
    for (const m of carMeshes) m.setMatrixAt(i, m4);
    carMeshes[0].setColorAt(i, new THREE.Color(c.color));
    const hx = c.rot ? 1 : 2.1, hz = c.rot ? 2.1 : 1;
    const node = { kind: 'car', mat: 2, hp: 300, maxHp: 300, x: c.x, y: c.y, z: c.z, s: 1, parts: carMeshes.map((m) => [m, i]), alive: true };
    node.collider = addCollider({ minX: c.x - hx, minY: c.y - 0.5, minZ: c.z - hz, maxX: c.x + hx, maxY: c.y + 2, maxZ: c.z + hz, kind: 'node', ref: node });
    world.nodes.push(node);
  });
  for (const m of carMeshes) { m.castShadow = true; m.receiveShadow = true; scene.add(m); world.meshes.push(m); }

  // ------------------------------------------------------------ crates: low cover in towns and along roads
  const crates = [];
  const tryCrate = (x, z) => {
    const s = 1.2, h = terrainHeight(x, z);
    if (h < 2 || inHouse(x, z, -1) || roadAt(x, z) > 0.5) return;
    if (world.nodes.some((n) => Math.abs(n.x - x) < 2.6 && Math.abs(n.z - z) < 2.6) || crates.some((c) => Math.abs(c.x - x) < s && Math.abs(c.z - z) < s)) return;
    // keep doorways clear
    if (world.houses.some((o) => Math.hypot(o.doorOut.x - x, o.doorOut.z - z) < 3)) return;
    crates.push({ x, y: h, z, s });
  };
  const cluster = (x, z) => { const n = 1 + Math.floor(R() * 3), v = R() < 0.5; for (let k = 0; k < n; k++) tryCrate(x + (v ? 0 : k * 1.22), z + (v ? k * 1.22 : 0)); };
  for (const poi of POIS) for (let i = 0; i < 7; i++) { const a = rr(0, 6.28), r = rr(7, 34); cluster(poi.x + Math.cos(a) * r, poi.z + Math.sin(a) * r); }
  for (let i = 0; i < 500 && crates.length < 150; i++) { const x = rr(-190, 190), z = rr(-190, 190), v = roadAt(x, z); if (v > 0.02 && v < 0.5) cluster(x, z); }
  const crateMesh = new THREE.InstancedMesh(new THREE.BoxGeometry(1.2, 1.2, 1.2), mats.crate, crates.length);
  crates.forEach((c, i) => {
    m4.compose(p3.set(c.x, c.y + 0.55, c.z), q.identity(), sc.set(1, 1, 1)); crateMesh.setMatrixAt(i, m4);
    const node = { kind: 'crate', mat: 0, hp: 100, maxHp: 100, x: c.x, y: c.y, z: c.z, s: 1, parts: [[crateMesh, i]], alive: true };
    node.collider = addCollider({ minX: c.x - 0.6, minY: c.y - 0.5, minZ: c.z - 0.6, maxX: c.x + 0.6, maxY: c.y + 1.15, maxZ: c.z + 0.6, kind: 'node', ref: node });
    world.nodes.push(node);
  });
  crateMesh.castShadow = crateMesh.receiveShadow = true; scene.add(crateMesh); world.meshes.push(crateMesh);
  // floor loot and chests must not sit inside a crate, rock, trunk or car
  world.clear = (x, z, m = 0.7) => !world.nodes.some((n) => { const c = n.collider; return x > c.minX - m && x < c.maxX + m && z > c.minZ - m && z < c.maxZ + m; });
  world.lootSpots = world.lootSpots.filter((s) => world.clear(s.x, s.z));

  // ------------------------------------------------------------ bushes (decor only)
  const bushes = [];
  for (let i = 0; bushes.length < 220 && i < 3000; i++) {
    const x = rr(-HALF, HALF), z = rr(-HALF, HALF);
    const h = terrainHeight(x, z);
    if (h < 2.4 || inHouse(x, z, 2) || roadAt(x, z) > 0.1) continue;
    bushes.push({ x, y: h, z, s: rr(0.6, 1.1) });
  }
  const bushMesh = new THREE.InstancedMesh(new THREE.IcosahedronGeometry(1, 1), mats.bush, bushes.length);
  bushes.forEach((b, i) => { m4.compose(p3.set(b.x, b.y + 0.4 * b.s, b.z), q.identity(), sc.set(b.s * 1.2, b.s * 0.8, b.s * 1.2)); bushMesh.setMatrixAt(i, m4); });
  bushMesh.receiveShadow = true;
  scene.add(bushMesh);

  // extra wilderness loot
  for (let i = 0; i < 40; i++) {
    const x = rr(-HALF * 0.8, HALF * 0.8), z = rr(-HALF * 0.8, HALF * 0.8);
    const h = terrainHeight(x, z);
    if (h < 1.5 || inHouse(x, z, 1) || !world.clear(x, z)) { i--; continue; }
    world.lootSpots.push({ x, y: h, z });
  }
  for (let i = 0; i < 14; i++) {
    const x = rr(-HALF * 0.75, HALF * 0.75), z = rr(-HALF * 0.75, HALF * 0.75);
    const h = terrainHeight(x, z);
    if (h < 2 || inHouse(x, z, 2) || !world.clear(x, z, 1)) { i--; continue; }
    world.chests.push({ x, y: h, z, rot: rr(0, 6.28) });
  }
  world.saved = world.meshes.map((m) => m.instanceMatrix.array.slice());
  return world;
}

export function restoreNodes(world) {
  world.meshes.forEach((m, i) => { m.instanceMatrix.array.set(world.saved[i]); m.instanceMatrix.needsUpdate = true; });
  for (const n of world.nodes) {
    if (!n.alive) {
      addCollider(n.collider);
      if (n.collider2) addCollider(n.collider2);
    }
    n.alive = true; n.hp = n.maxHp;
  }
}

const hidden = new THREE.Matrix4().makeScale(0, 0, 0);
export function destroyNode(world, node) {
  node.alive = false;
  removeCollider(node.collider);
  if (node.collider2) removeCollider(node.collider2);
  for (const [mesh, i] of node.parts) { mesh.setMatrixAt(i, hidden); mesh.instanceMatrix.needsUpdate = true; }
}
