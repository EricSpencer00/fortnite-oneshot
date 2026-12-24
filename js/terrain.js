import * as THREE from 'three';
import { lit } from './render.js';
import { HALF, WORLD_SIZE, POIS, HILLS, LAVENDER } from './config.js';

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
    // ridged, lopsided outline: angle-dependent radius plus noise, steep on one flank
    const dx = x - p.x, dz = z - p.z, an = Math.atan2(dz, dx), R = p.r * (1.08 + 0.22 * Math.sin(an * 2 + p.x) + 0.12 * Math.sin(an * 5 + p.z)) * (0.8 + 0.55 * vnoise(x * 0.07 + 5, z * 0.07 + 9));
    const q = Math.hypot(dx, dz) / R; if (q < 1) { const k = 1 - q; hill += p.h * (0.62 * smooth(k) + 0.5 * k * k) * (0.7 + 0.6 * vnoise(x * 0.11, z * 0.11)); }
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

export function lavenderAt(x, z) {
  let m = 0; for (const f of LAVENDER) { const d = Math.hypot(x - f.x, z - f.z) / f.r; if (d < 1) m = Math.max(m, Math.min(1, (1 - d) * 5)); }
  return m;
}

// Ground: grass, soil, sand, limestone and paved squares blended by height, slope and
// masks, with real normal maps so low sun rakes across it.
export function makeTerrainMaterial(tex) {
  const mat = new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 1 });
  mat.onBeforeCompile = (shader) => {
    for (const k of ['grass', 'soil', 'sand', 'cliff', 'cobble']) shader.uniforms['t_' + k] = { value: tex[k] };
    for (const k of ['soil_n', 'cliff_n', 'cobble_n']) shader.uniforms['t_' + k] = { value: tex[k] };
    shader.uniforms.tHF = { value: HF.texture };
    shader.uniforms.uPois = { value: POIS.map((p) => new THREE.Vector2(p.x, p.z)) };
    shader.vertexShader = shader.vertexShader
      .replace('#include <common>', '#include <common>\nvarying vec3 vWPos;\nvarying vec3 vWNrm;')
      .replace('#include <fog_vertex>', '#include <fog_vertex>\nvWPos = transformed; vWNrm = objectNormal;');
    shader.fragmentShader = shader.fragmentShader
      .replace('#include <common>', `#include <common>
        uniform sampler2D t_grass, t_soil, t_sand, t_cliff, t_cobble, t_soil_n, t_cliff_n, t_cobble_n, tHF; uniform vec2 uPois[7]; varying vec3 vWPos; varying vec3 vWNrm; vec3 gN; float gR;
        #ifdef LOW
        vec4 tri(sampler2D t, vec3 p, vec3 n) { return texture2D(t, abs(n.x) > abs(n.z) ? p.yz : p.yx); }
        #else
        vec4 tri(sampler2D t, vec3 p, vec3 n) { vec3 w = pow(abs(n), vec3(4.0)); w /= w.x + w.y + w.z; return texture2D(t, p.yz) * w.x + texture2D(t, p.xz) * w.y + texture2D(t, p.yx) * w.z; }
        #endif`)
      .replace('#include <map_fragment>', `
        vec2 w = vWPos.xz; vec3 wn = normalize(vWNrm); vec4 hf = texture2D(tHF, w / ${EXTENT.toFixed(1)} + 0.5);
        vec3 gA = texture2D(t_grass, w * 0.19).rgb, gB = texture2D(t_grass, w * 0.031 + 0.3).rgb;
        #ifdef LOW
        float br = gB.g - 0.5;
        #else
        float br = texture2D(t_grass, w * 0.011).g - 0.5;
        #endif
        vec3 g = gA * mix(vec3(1.0), gB * 2.6, 0.55) * vec3(1.12, 1.02, 0.80); g = mix(g, g * vec3(1.35, 1.12, 0.72), smoothstep(-0.05, 0.12, br));
        vec3 so = texture2D(t_soil, w * 0.28).rgb, sa = texture2D(t_sand, w * 0.16).rgb * mix(0.94, 1.06, br + 0.5);
        vec3 cl = tri(t_cliff, vWPos * 0.11, wn).rgb;
        #ifndef LOW
        cl *= mix(vec3(1.0), tri(t_cliff, vWPos * 0.027, wn).rgb * 1.9, 0.6);
        #endif
        vec2 cuv = w * 0.23;
        #ifdef POM
        { float d2 = 0.0; for (int i = 0; i < 7; i++) d2 = max(d2, 1.0 - smoothstep(15.0, 18.5, distance(w, uPois[i]))); float vd = length(vAir);
          if (d2 > 0.0 && vd < 26.0) { vec3 vv = normalize(vAir); vec2 st = vv.xz / max(-vv.y, 0.22) * 0.23 * 0.055 / 14.0; float h = 1.0, t = texture2D(t_cobble_n, cuv).a; vec2 g1 = dFdx(cuv), g2 = dFdy(cuv); for (int i = 0; i < 14; i++) { if (t >= h) break; cuv += st; h -= 1.0 / 14.0; t = textureGrad(t_cobble_n, cuv, g1, g2).a; } cuv = mix(cuv, w * 0.23, smoothstep(16.0, 26.0, vd)); } }
        #endif
        vec3 co = texture2D(t_cobble, cuv).rgb; co *= 0.72 + 0.56 * texture2D(tDetail, w * 0.045).r;
        float ns = (gA.g - 0.4) * 1.4;
        float sandW = 1.0 - smoothstep(1.3, 2.7, vWPos.y + ns), rockW = smoothstep(0.83, 0.68, wn.y + ns * 0.12);
        float road = smoothstep(0.22, 0.55, hf.b + ns * 0.35), lav = smoothstep(0.1, 0.5, hf.a), pl = 0.0;
        for (int i = 0; i < 7; i++) pl = max(pl, 1.0 - smoothstep(15.0, 18.5, distance(w, uPois[i]) + ns * 5.0));
        float worn = 0.0; for (int i = 0; i < 7; i++) worn = max(worn, 1.0 - smoothstep(18.0, 36.0, distance(w, uPois[i]) + ns * 16.0));
        vec3 col = mix(g, so * 1.05, clamp(worn * 0.55 + lav * 0.8, 0.0, 1.0)); col = mix(col, sa, sandW); col = mix(col, so * 1.12, road * (1.0 - sandW)); col = mix(col, cl, rockW); col = mix(col, co, pl);
        col *= mix(1.0, 0.62, smoothstep(0.35, -0.5, vWPos.y)); // wet shore
        #ifdef LOW
        gN = wn; gR = 0.95;
        #else
        float kS = max(road, max(worn * 0.55, lav)) * (1.0 - rockW) * (1.0 - pl);
        vec3 nS = texture2D(t_soil_n, w * 0.28).rgb, nC = tri(t_cliff_n, vWPos * 0.11, wn).rgb, nP = texture2D(t_cobble_n, cuv).rgb;
        vec2 dn = (nS.rg * 2.0 - 1.0) * kS * 0.8 + (nC.rg * 2.0 - 1.0) * rockW * 1.3 + (nP.rg * 2.0 - 1.0) * pl;
        gN = normalize(wn + vec3(dn.x, 0.0, -dn.y)); gR = mix(0.95, mix(nC.b, nP.b, pl), max(rockW, pl)); gR = mix(gR, 0.35, smoothstep(0.5, -0.1, vWPos.y) * sandW);
        #endif
        col *= 0.84 + 0.32 * texture2D(tDetail, w * 0.9).g; diffuseColor.rgb *= col;`)
      .replace('#include <normal_fragment_maps>', 'normal = normalize((viewMatrix * vec4(gN, 0.0)).xyz);')
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = gR;');
    lit(shader);
  };
  return mat;
}

export function buildTerrainMesh(tex) {
  const geo = new THREE.PlaneGeometry(EXTENT, EXTENT, SEG, SEG);
  geo.rotateX(-Math.PI / 2);
  const pos = geo.attributes.position;
  for (let i = 0; i < pos.count; i++) pos.setY(i, grid ? grid[i] : analyticHeight(pos.getX(i), pos.getZ(i)));
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, makeTerrainMaterial(tex)); mesh.name = 'ground';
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
      else for (const p of POIS) if (Math.hypot(x - p.x, z - p.z) < 17) { m = 0; break; }
    }
    mask[k] = m;
    rgba[k * 4] = THREE.DataUtils.toHalfFloat(h);
    rgba[k * 4 + 1] = THREE.DataUtils.toHalfFloat(m);
    rgba[k * 4 + 2] = THREE.DataUtils.toHalfFloat(roadAt((i / (size - 1) - 0.5) * ext, (j / (size - 1) - 0.5) * ext));
    rgba[k * 4 + 3] = THREE.DataUtils.toHalfFloat(lavenderAt((i / (size - 1) - 0.5) * ext, (j / (size - 1) - 0.5) * ext));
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
      if (h < -0.2) { const t = Math.max(0, Math.min(1, -h / 2)); r = 88 - 46 * t; g = 168 - 48 * t; b = 168 - 34 * t; }
      else if (h < 2.2) { r = 232; g = 214; b = 172; }
      else {
        const t = Math.min(1, h / 30);
        r = 158 + 34 * t; g = 164 + 6 * t; b = 98 + 40 * t; if (lavenderAt(x, z) > 0.3) { r = 150; g = 124; b = 168; }
        const e = 1.2;
        const dx = (HF.data ? hfAt(x + e, z) - hfAt(x - e, z) : terrainHeight(x + e, z) - terrainHeight(x - e, z));
        const dz = (HF.data ? hfAt(x, z + e) - hfAt(x, z - e) : terrainHeight(x, z + e) - terrainHeight(x, z - e));
        const n = { x: -dx, y: 2 * e, z: -dz }; const L = Math.hypot(n.x, n.y, n.z); n.x /= L; n.y /= L; n.z /= L;
        if (n.y < 0.72) { r = 186; g = 172; b = 146; }
        const shade = 0.82 + 0.3 * (n.x * -0.5 + n.z * -0.5 + 0.5);
        r *= shade; g *= shade; b *= shade;
        if (roadAt(x, z) > 0.45) { r = 226; g = 204; b = 160; }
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
      ctx.fillStyle = n.kind === 'tree' ? 'rgba(74, 100, 52, 0.85)' : 'rgba(110, 110, 108, 0.9)';
      ctx.beginPath(); ctx.arc(S(n.x), S(n.z), (n.kind === 'tree' ? 2 : 1.1) * n.s * k, 0, Math.PI * 2); ctx.fill();
    }
    ctx.lineWidth = 1.2; ctx.strokeStyle = 'rgba(92, 44, 30, 0.9)';
    for (const h of world.houses) {
      ctx.fillStyle = h.flat ? '#efe4cd' : '#c4623f'; ctx.fillRect(S(h.x0), S(h.z0), h.w * k, h.d * k);
      ctx.fillStyle = 'rgba(0,0,0,0.18)'; ctx.fillRect(S(h.x), S(h.z0), h.w * k / 2, h.d * k);
      ctx.strokeRect(S(h.x0), S(h.z0), h.w * k, h.d * k);
    }
    ctx.fillStyle = '#fff'; ctx.strokeStyle = '#333';
    for (const l of world.landmarks || []) { if (l.prop) continue; ctx.beginPath(); ctx.arc(S(l.x), S(l.z), 2.6 * k, 0, Math.PI * 2); ctx.fill(); ctx.stroke(); }
  }
  return c;
}
