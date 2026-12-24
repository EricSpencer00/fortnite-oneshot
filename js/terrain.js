import * as THREE from 'three';
import { HALF, WORLD_SIZE, POIS, HILLS } from './config.js';

// Deterministic value noise. The analytic height function is sampled once onto the
// vertex grid of the terrain mesh; physics then reads that same grid with the same
// triangulation, so feet, bullets and loot meet exactly the ground you see.
function hash2(ix, iz) {
  let h = (Math.imul(ix, 374761393) + Math.imul(iz, 668265263) + 1442695040) | 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  h ^= h >>> 16;
  return (h >>> 0) / 4294967295;
}
const smooth = (t) => t * t * (3 - 2 * t);
function vnoise(x, z) {
  const ix = Math.floor(x), iz = Math.floor(z);
  const fx = smooth(x - ix), fz = smooth(z - iz);
  const a = hash2(ix, iz), b = hash2(ix + 1, iz), c = hash2(ix, iz + 1), d = hash2(ix + 1, iz + 1);
  return (a + (b - a) * fx) + ((c + (d - c) * fx) - (a + (b - a) * fx)) * fz;
}
function fbm(x, z) {
  let amp = 1, freq = 1, sum = 0, norm = 0;
  for (let i = 0; i < 4; i++) {
    sum += amp * vnoise(x * freq, z * freq);
    norm += amp; amp *= 0.5; freq *= 2;
  }
  return sum / norm;
}

// flattened pads where towns sit, so houses don't float
let flatPads = [];
export function setFlatPads(p) { flatPads = p; bakeGrid(); }

function rawHeight(x, z) {
  const d = Math.sqrt(x * x + z * z) / HALF;
  const falloff = Math.min(1, Math.max(0, 1 - Math.pow(d, 3.2)));
  const n = fbm(x * 0.008 + 50, z * 0.008 + 50);
  const ridge = Math.pow(Math.abs(fbm(x * 0.02 + 9, z * 0.02 - 3) - 0.5) * 2, 2);
  let hill = 0;
  for (const p of HILLS) {
    const q = ((x - p.x) ** 2 + (z - p.z) ** 2) / (p.r * p.r);
    if (q < 1) hill += p.h * smooth(1 - q) * (0.75 + 0.5 * n);
  }
  return (2.5 + Math.pow(n, 1.4) * 30 + ridge * 4) * falloff - 1.5 + hill;
}

const EXTENT = WORLD_SIZE + 80, SEG = 224, CELLSZ = EXTENT / SEG;
let grid = null;
function bakeGrid() {
  const g = new Float32Array((SEG + 1) * (SEG + 1));
  for (let j = 0; j <= SEG; j++) for (let i = 0; i <= SEG; i++) g[j * (SEG + 1) + i] = analyticHeight(i * CELLSZ - EXTENT / 2, j * CELLSZ - EXTENT / 2);
  grid = g;
}

export function terrainHeight(x, z) {
  if (!grid) return analyticHeight(x, z);
  const gx = Math.min(SEG - 1e-6, Math.max(0, (x + EXTENT / 2) / CELLSZ)), gz = Math.min(SEG - 1e-6, Math.max(0, (z + EXTENT / 2) / CELLSZ));
  const i = gx | 0, j = gz | 0, fx = gx - i, fz = gz - j, k = j * (SEG + 1) + i;
  const b = grid[k + SEG + 1], d = grid[k + 1]; // PlaneGeometry splits each cell along b-d
  if (fx + fz <= 1) { const a = grid[k]; return a + (d - a) * fx + (b - a) * fz; }
  const c = grid[k + SEG + 2];
  return c + (b - c) * (1 - fx) + (d - c) * (1 - fz);
}

function analyticHeight(x, z) {
  let h = rawHeight(x, z);
  for (let i = 0; i < flatPads.length; i++) {
    const p = flatPads[i];
    const dx = x - p.x, dz = z - p.z;
    const d = Math.sqrt(dx * dx + dz * dz);
    if (d < p.r + 14) {
      const t = d <= p.r ? 1 : 1 - smooth((d - p.r) / 14);
      h = h + (p.y - h) * t;
    }
  }
  return h;
}

export function terrainNormal(x, z, out = new THREE.Vector3()) {
  const e = 0.8;
  const hx = terrainHeight(x + e, z) - terrainHeight(x - e, z);
  const hz = terrainHeight(x, z + e) - terrainHeight(x, z - e);
  return out.set(-hx, 2 * e, -hz).normalize();
}

export function padHeight(x, z) { return rawHeight(x, z); }

// ---------------------------------------------------------------- roads
// Stamped once into a 1 m mask that placement, the ground shader and the map share.
const RS = EXTENT;
const roadMask = new Float32Array(RS * RS);
export function stampRoads(paths, half = 2.6) {
  roadMask.fill(0);
  for (const pts of paths) for (let s = 0; s < pts.length - 1; s++) {
    const [ax, az] = pts[s], [bx, bz] = pts[s + 1], n = Math.ceil(Math.hypot(bx - ax, bz - az));
    for (let t = 0; t < n; t++) {
      const x = ax + (bx - ax) * t / n + RS / 2, z = az + (bz - az) * t / n + RS / 2, R = Math.ceil(half + 2);
      for (let dz = -R; dz <= R; dz++) for (let dx = -R; dx <= R; dx++) {
        const ix = Math.floor(x) + dx, iz = Math.floor(z) + dz;
        if (ix < 0 || iz < 0 || ix >= RS || iz >= RS) continue;
        const v = 1 - (Math.hypot(ix + 0.5 - x, iz + 0.5 - z) - half + 1) / 2;
        if (v > roadMask[iz * RS + ix]) roadMask[iz * RS + ix] = Math.min(1, v);
      }
    }
  }
}
// 0..1, how much of a road is at (x,z)
export function roadAt(x, z) {
  const i = Math.floor(x + RS / 2), j = Math.floor(z + RS / 2);
  return i < 0 || j < 0 || i >= RS || j >= RS ? 0 : roadMask[j * RS + i];
}

// Splat material: Lambert lighting/shadows/fog kept, map sampling replaced with
// a height/slope blend of three generated textures.
export function makeTerrainMaterial(tex) {
  const mat = new THREE.MeshLambertMaterial({ color: 0xffffff });
  mat.onBeforeCompile = (shader) => {
    shader.uniforms.tGrass = { value: tex.grass };
    shader.uniforms.tSand = { value: tex.sand };
    shader.uniforms.tRock = { value: tex.rock };
    shader.uniforms.tDirt = { value: tex.dirt };
    shader.uniforms.tHF = { value: HF.texture };
    shader.uniforms.uPois = { value: POIS.map((p) => new THREE.Vector2(p.x, p.z)) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <worldpos_vertex>', '#include <worldpos_vertex>\nvWPos = (modelMatrix * vec4(transformed,1.0)).xyz;\nvWNrm = normalize(mat3(modelMatrix) * objectNormal);');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', '#include <common>\nuniform sampler2D tGrass;\nuniform sampler2D tSand;\nuniform sampler2D tRock;\nuniform sampler2D tDirt;\nuniform sampler2D tHF;\nuniform vec2 uPois[7];\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <map_fragment>', `
        vec2 uv1 = vWPos.xz * 0.11;
        vec2 uv2 = vWPos.xz * 0.023;
        vec3 g = mix(texture2D(tGrass, uv1).rgb, texture2D(tGrass, uv2).rgb, 0.45);
        vec3 s = texture2D(tSand, uv1 * 0.8).rgb;
        vec3 rk = mix(texture2D(tRock, uv1 * 0.7).rgb, texture2D(tRock, uv2).rgb, 0.3);
        float sandW = 1.0 - smoothstep(1.2, 2.6, vWPos.y);
        float rockW = smoothstep(0.78, 0.62, vWNrm.y);
        vec3 col = mix(g, s, sandW);
        col = mix(col, rk, rockW);
        // dirt town plazas with a ragged edge
        float plaza = 0.0;
        for (int i = 0; i < 7; i++) plaza = max(plaza, 1.0 - smoothstep(9.0, 15.0, distance(vWPos.xz, uPois[i]) + (texture2D(tGrass, vWPos.xz * 0.05).g - 0.5) * 8.0));
        float road = texture2D(tHF, vWPos.xz / ${EXTENT.toFixed(1)} + 0.5).b;
        road = smoothstep(0.25, 0.6, road + (texture2D(tGrass, vWPos.xz * 0.09).g - 0.5) * 0.5);
        col = mix(col, texture2D(tDirt, uv1 * 0.9).rgb * 1.08, max(plaza, road * 0.9) * (1.0 - rockW * 0.6));
        col *= 0.92 + 0.16 * smoothstep(8.0, 26.0, vWPos.y);
        diffuseColor.rgb *= col;
      `);
  };
  return mat;
}

export function buildTerrainMesh(tex) {
  const geo = new THREE.PlaneGeometry(EXTENT, EXTENT, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, grid ? grid[i] : analyticHeight(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, makeTerrainMaterial(tex));
  mesh.receiveShadow = true;
  mesh.matrixAutoUpdate = false;
  return mesh;
}

// Height field baked once: feeds the grass/water shaders (as a texture) and the
// minimap, so the analytic height function is evaluated N² times instead of 5N².
export const HF = { size: 0, extent: EXTENT, data: null, mask: null, texture: null };
export function buildHeightField(size = 512, inHouse = null) {
  const ext = HF.extent, data = new Float32Array(size * size);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    data[j * size + i] = terrainHeight((i / (size - 1) - 0.5) * ext, (j / (size - 1) - 0.5) * ext);
  }
  const cell = ext / (size - 1);
  const mask = new Float32Array(size * size);
  const rgba = new Uint16Array(size * size * 4);
  for (let j = 0; j < size; j++) for (let i = 0; i < size; i++) {
    const k = j * size + i, h = data[k];
    const hx = data[j * size + Math.min(size - 1, i + 1)] - data[j * size + Math.max(0, i - 1)];
    const hz = data[Math.min(size - 1, j + 1) * size + i] - data[Math.max(0, j - 1) * size + i];
    const ny = 2 * cell / Math.hypot(hx, 2 * cell, hz);
    let m = h > 2.6 && ny > 0.8 ? 1 : 0;
    if (m) {
      const x = (i / (size - 1) - 0.5) * ext, z = (j / (size - 1) - 0.5) * ext;
      if (roadAt(x, z) > 0.25 || (inHouse && inHouse(x, z, 0.5))) m = 0;
      else for (const p of POIS) if (Math.hypot(x - p.x, z - p.z) < 13) { m = 0; break; }
    }
    mask[k] = m;
    rgba[k * 4] = THREE.DataUtils.toHalfFloat(h);
    rgba[k * 4 + 1] = THREE.DataUtils.toHalfFloat(m);
    rgba[k * 4 + 2] = THREE.DataUtils.toHalfFloat(roadAt((i / (size - 1) - 0.5) * ext, (j / (size - 1) - 0.5) * ext));
    rgba[k * 4 + 3] = THREE.DataUtils.toHalfFloat(1);
  }
  const tex = new THREE.DataTexture(rgba, size, size, THREE.RGBAFormat, THREE.HalfFloatType);
  tex.magFilter = tex.minFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  Object.assign(HF, { size, data, mask, texture: tex });
  return HF;
}
function hfAt(x, z) {
  const s = HF.size, ext = HF.extent;
  const i = Math.round((x / ext + 0.5) * (s - 1)), j = Math.round((z / ext + 0.5) * (s - 1));
  return HF.data[Math.max(0, Math.min(s - 1, j)) * s + Math.max(0, Math.min(s - 1, i))];
}

// Top-down picture of the island for the minimap / big map.
export function renderMapImage(size = 768, world = null) {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const ctx = c.getContext('2d');
  const img = ctx.createImageData(size, size);
  for (let py = 0; py < size; py++) {
    for (let px = 0; px < size; px++) {
      const x = (px / size - 0.5) * WORLD_SIZE;
      const z = (py / size - 0.5) * WORLD_SIZE;
      const h = HF.data ? hfAt(x, z) : terrainHeight(x, z);
      let r, g, b;
      if (h < -0.2) { const t = Math.max(0, Math.min(1, -h / 2)); r = 60 - 20 * t; g = 160 - 40 * t; b = 215 - 20 * t; }
      else if (h < 2.2) { r = 236; g = 214; b = 150; }
      else {
        const t = Math.min(1, h / 30);
        r = 92 + 50 * t; g = 168 - 10 * t; b = 70 + 40 * t;
        const e = 1.2;
        const dx = (HF.data ? hfAt(x + e, z) - hfAt(x - e, z) : terrainHeight(x + e, z) - terrainHeight(x - e, z));
        const dz = (HF.data ? hfAt(x, z + e) - hfAt(x, z - e) : terrainHeight(x, z + e) - terrainHeight(x, z - e));
        const n = { x: -dx, y: 2 * e, z: -dz }; const L = Math.hypot(n.x, n.y, n.z); n.x /= L; n.y /= L; n.z /= L;
        if (n.y < 0.72) { r = 140; g = 136; b = 128; }
        const shade = 0.82 + 0.3 * (n.x * -0.5 + n.z * -0.5 + 0.5);
        r *= shade; g *= shade; b *= shade;
        if (roadAt(x, z) > 0.45) { r = 196; g = 160; b = 108; }
      }
      const i = (py * size + px) * 4;
      img.data[i] = r; img.data[i + 1] = g; img.data[i + 2] = b; img.data[i + 3] = 255;
    }
  }
  ctx.putImageData(img, 0, 0);
  if (world) {
    const k = size / WORLD_SIZE, S = (v) => (v + WORLD_SIZE / 2) * k;
    for (const n of world.nodes) {
      if (n.kind !== 'tree' && n.kind !== 'rock') continue;
      ctx.fillStyle = n.kind === 'tree' ? 'rgba(38, 104, 34, 0.85)' : 'rgba(110, 110, 108, 0.9)';
      ctx.beginPath(); ctx.arc(S(n.x), S(n.z), (n.kind === 'tree' ? 2 : 1.1) * n.s * k, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(60, 20, 10, 0.9)';
    for (const h of world.houses) {
      ctx.fillStyle = '#d2694a'; ctx.fillRect(S(h.x0), S(h.z0), h.w * k, h.d * k);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(S(h.x), S(h.z0), h.w * k / 2, h.d * k);
      ctx.strokeRect(S(h.x0), S(h.z0), h.w * k, h.d * k);
    }
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#333';
    for (const l of world.landmarks || []) { ctx.beginPath(); ctx.arc(S(l.x), S(l.z), 2.6 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  return c;
}
