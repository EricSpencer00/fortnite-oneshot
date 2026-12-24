// Environment shaders: wind-blown grass around the player, stylized water with
// shoreline foam, swaying foliage. All GPU-side; zero per-frame CPU work besides
// a few uniforms.
import * as THREE from 'three';
import { HF } from './terrain.js';
import { SUN, SKY_GLSL, LIGHT_GLSL, L as LIGHT, lit } from './render.js';

const U = {
  uTime: { value: 0 },
  uCenter: { value: new THREE.Vector2() },
  uHF: { value: null },
  uExtent: { value: 560 },
};


// ---------------------------------------------------------------- grass
let grass = null;
const blockRects = Array.from({ length: 16 }, () => new THREE.Vector4(1e9, 1e9, -1e9, -1e9));
const blockY = new Array(16).fill(-1e9);
// tell the grass which ground-level build pieces to stay out of (nearest 16)
export function setGrassBlockers(builds, center) {
  const near = [];
  for (const b of builds) {
    if (b.type === 'wall') continue;
    const c = b.collider; const dx = (c.minX + c.maxX) / 2 - center.x, dz = (c.minZ + c.maxZ) / 2 - center.z;
    const d = dx * dx + dz * dz;
    if (d < 45 * 45) near.push([d, c]);
  }
  near.sort((a, b) => a[0] - b[0]);
  for (let i = 0; i < 16; i++) {
    const c = near[i] && near[i][1];
    if (c) { blockRects[i].set(c.minX, c.minZ, c.maxX, c.maxZ); blockY[i] = c.minY; }
    else { blockRects[i].set(1e9, 1e9, -1e9, -1e9); blockY[i] = -1e9; }
  }
}
export function makeGrass(scene, quality) {
  if (quality === 'low') return null;
  const spacing = quality === 'ultra' ? 0.25 : quality === 'high' ? 0.32 : 0.46;
  const radius = quality === 'ultra' ? 48 : quality === 'high' ? 38 : 28;
  const n = Math.ceil((radius * 2) / spacing);
  // one clump = 3 crossed tapered blades
  const P = [], H = [];
  for (let b = 0; b < 3; b++) {
    const a = (b / 3) * Math.PI, ca = Math.cos(a), sa = Math.sin(a);
    const w = 0.026, bx = (b - 1) * 0.09, lean = (b - 1) * 0.22;
    const seg = [[bx - w, 0], [bx + w, 0], [bx - w * 0.75 + lean * 0.3, 0.5], [bx + w * 0.75 + lean * 0.3, 0.5], [bx + lean, 1]];
    const tri = [0, 1, 2, 1, 3, 2, 2, 3, 4];
    for (const t of tri) { const [x, y] = seg[t]; P.push(x * ca, y, x * sa); H.push(y); }
  }
  const blade = new THREE.InstancedBufferGeometry();
  blade.setAttribute('position', new THREE.Float32BufferAttribute(P, 3));
  blade.setAttribute('hgt', new THREE.Float32BufferAttribute(H, 1));
  const offs = [];
  for (let j = 0; j < n; j++) for (let i = 0; i < n; i++) {
    const x = (i - n / 2) * spacing, z = (j - n / 2) * spacing;
    if (x * x + z * z < radius * radius) offs.push(i - n / 2, j - n / 2);
  }
  blade.setAttribute('cell', new THREE.InstancedBufferAttribute(new Float32Array(offs), 2));
  blade.instanceCount = offs.length / 2;

  const mat = new THREE.ShaderMaterial({
    fog: true, side: THREE.DoubleSide,
    uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, { uSpacing: { value: spacing }, uRadius: { value: radius } }]),
    vertexShader: `
      uniform float uTime, uSpacing, uRadius, uExtent; uniform vec2 uCenter; uniform sampler2D uHF;
      uniform vec4 uBlock[16]; uniform float uBlockY[16];
      attribute vec2 cell; attribute float hgt;
      varying float vH; varying float vTint; varying float vLav; varying vec3 vAir; varying float vDist;
      float hash(vec2 p){ return fract(sin(dot(p, vec2(127.1, 311.7))) * 43758.5453); }
      void main(){
        vec2 c = floor(uCenter / uSpacing) + cell;           // stable world cell
        float r1 = hash(c), r2 = hash(c + 17.3), r3 = hash(c + 41.9);
        vec2 wxz = (c + vec2(r1, r2)) * uSpacing;
        float lavRow = 0.0; vec2 uv0 = wxz / uExtent + 0.5; float lm = smoothstep(0.15, 0.4, texture2D(uHF, uv0).a);
        if (lm > 0.5) { float row = wxz.x * 0.8 + wxz.y * 0.6, k = floor(row / 1.7) * 1.7 + 0.85; wxz += vec2(0.8, 0.6) * (k - row) * 0.62; lavRow = 1.0; }
        vec2 uv = wxz / uExtent + 0.5;
        vec4 hf = texture2D(uHF, uv);
        float d = distance(wxz, uCenter);
        float s = hf.g * (0.75 + r3 * 0.6) * (1.0 - smoothstep(uRadius * 0.7, uRadius, d));
        // no blades poking through build floors/ramps resting on the ground
        for (int i = 0; i < 16; i++) {
          vec4 b = uBlock[i];
          if (wxz.x > b.x && wxz.x < b.z && wxz.y > b.y && wxz.y < b.w && hf.r < uBlockY[i] + 0.5) s = 0.0;
        }
        s *= smoothstep(0.9, 2.2, distance(vec3(wxz.x, hf.r + 0.2, wxz.y), cameraPosition)); // never across the lens
        float ang = r1 * 6.2831;
        vec3 p = position;
        p = vec3(p.x * cos(ang) - p.z * sin(ang), p.y, p.x * sin(ang) + p.z * cos(ang));
        vec2 tg = floor(wxz * 0.45); float tuft = 0.55 + 0.95 * pow(hash(tg), 1.6) + (hash(c + 7.7) > 0.965 ? 0.9 : 0.0);
        p *= vec3(1.35, (0.20 + r2 * 0.24) * tuft, 1.35) * s; if (lavRow > 0.5) p *= vec3(1.5, 2.2 / tuft, 1.5);
        // wind: big rolling gusts + small flutter, stronger at the tip
        float gust = sin(wxz.x * 0.08 + uTime * 1.3) * 0.5 + sin(wxz.y * 0.11 + uTime * 0.9) * 0.5;
        float flutter = sin(uTime * 4.0 + r3 * 20.0) * 0.12;
        p.x += (gust * 0.28 + flutter) * hgt * hgt * s;
        p.z += (gust * 0.12) * hgt * hgt * s;
        vec4 world = vec4(wxz.x + p.x, hf.r + p.y - 0.03, wxz.y + p.z, 1.0);
        vec4 mv = viewMatrix * world;
        vAir = world.xyz - cameraPosition; vLav = lavRow; vDist = d / uRadius;
        vH = hgt; vTint = r3 + gust * 0.15;
        gl_Position = projectionMatrix * mv;
      }`,
    fragmentShader: `
      uniform float fogDensity; uniform vec3 fogColor;
      varying float vH; varying float vTint; varying float vLav; varying vec3 vAir; varying float vDist;
      ${SKY_GLSL} ${LIGHT_GLSL}
      void main(){
        vec3 wp = cameraPosition + vAir; float sh = farSun(wp) * cloudSun(wp);
        vec3 S = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
        vec3 base = mix(vec3(0.075, 0.105, 0.025), vec3(0.12, 0.14, 0.035), vTint), tip = mix(vec3(0.27, 0.34, 0.085), vec3(0.50, 0.46, 0.16), vTint * vTint);
        if (vLav > 0.5) { base = vec3(0.10, 0.15, 0.08); tip = mix(vec3(0.30, 0.18, 0.55), vec3(0.46, 0.30, 0.72), vTint); }
        vec3 col = mix(base, tip, smoothstep(vLav > 0.5 ? 0.45 : 0.0, 1.0, vH));
        float back = pow(max(dot(normalize(vAir), S), 0.0), 3.0); // light through the blades
        col *= mix(vec3(0.34, 0.42, 0.55), vec3(1.0), sh) * (0.55 + 1.05 * vH) + sh * back * vH * vec3(2.6, 2.0, 0.9); float patchy = texture2D(tDetail, wp.xz * 0.02).r; col = mix(col, col * vec3(1.45, 1.12, 0.62), smoothstep(0.5, 0.75, patchy) * (1.0 - vLav));
        float dist = length(vAir), a = 1.0 - exp(-dist * fogDensity); col = mix(col, skyAir(normalize(vec3(vAir.x, 0.05 * dist, vAir.z))), a * a);
        gl_FragColor = vec4(col, 1.0);
      }`,
  });
  Object.assign(mat.uniforms, { tFar: LIGHT.tFar, uFar: LIGHT.uFar, uFarOn: LIGHT.uFarOn, tDetail: LIGHT.tDetail }); mat.uniforms.uTime = U.uTime; mat.uniforms.uCenter = U.uCenter; mat.uniforms.uHF = U.uHF; mat.uniforms.uExtent = U.uExtent;
  mat.uniforms.uBlock = { value: blockRects }; mat.uniforms.uBlockY = { value: blockY };
  grass = new THREE.Mesh(blade, mat);
  grass.frustumCulled = false; grass.receiveShadow = false;
  scene.add(grass);
  return grass;
}

// ---------------------------------------------------------------- water
export function makeWater(scene) {
  const geo = new THREE.PlaneGeometry(9000, 9000, 1, 1); geo.rotateX(-Math.PI / 2);
  const mat = new THREE.ShaderMaterial({
    fog: true, transparent: true, depthWrite: false, uniforms: THREE.UniformsUtils.merge([THREE.UniformsLib.fog, {}]),
    vertexShader: 'varying vec3 vW; void main(){ vec4 w = modelMatrix * vec4(position, 1.0); vW = w.xyz; gl_Position = projectionMatrix * viewMatrix * w; }',
    fragmentShader: `uniform float uTime, uExtent, fogDensity; uniform vec3 fogColor; uniform sampler2D uHF; varying vec3 vW; ${SKY_GLSL}
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float wave(vec2 p){ float t = uTime; return n(p * 0.09 + vec2(t * 0.10, t * 0.06)) * 1.3 + n(mat2(0.8, 0.6, -0.6, 0.8) * p * 0.31 - vec2(t * 0.22, -t * 0.13)) * 0.55 + n(mat2(0.6, -0.8, 0.8, 0.6) * p * 0.95 + vec2(t * 0.5, t * 0.3)) * 0.2 + n(p * 2.7 - vec2(t * 0.8, t * 0.7)) * 0.07; }
      void main(){
        vec2 uv = vW.xz / uExtent + 0.5; float ground = (uv.x > 0.0 && uv.x < 1.0 && uv.y > 0.0 && uv.y < 1.0) ? texture2D(uHF, uv).r : -14.0;
        ground = mix(ground, -14.0, smoothstep(0.40, 0.5, max(abs(uv.x - 0.5), abs(uv.y - 0.5)))); float depth = max(0.0, -ground);
        vec3 ray = vW - cameraPosition; float dist = length(ray); vec3 V = -ray / dist; float e = 0.12 + dist * 0.004, fade = 1.0 / (1.0 + dist * 0.010);
        float w0 = wave(vW.xz); vec3 N = normalize(vec3((w0 - wave(vW.xz + vec2(e, 0.0))) / e * 0.55 * fade, 1.0, (w0 - wave(vW.xz + vec2(0.0, e))) / e * 0.55 * fade));
        float fr = 0.02 + 0.98 * pow(1.0 - max(dot(N, V), 0.0), 5.0); vec3 R = reflect(-V, N); R.y = abs(R.y); vec3 S = vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)});
        vec3 body = mix(vec3(0.20, 0.56, 0.50), vec3(0.020, 0.150, 0.210), 1.0 - exp(-depth * 0.42)); body += vec3(0.02, 0.10, 0.08) * max(w0 - 0.9, 0.0);
        vec3 c = mix(body, skyAir(R) * 0.95, fr);
        float sp = max(dot(R, S), 0.0); c += vec3(1.0, 0.72, 0.42) * (pow(sp, 900.0) * 26.0 + pow(sp, 90.0) * 0.9);
        float band = sin(depth * 5.0 - uTime * 1.5 + n(vW.xz * 0.25) * 5.0), lace = n(vW.xz * 1.6 + uTime * 0.2) * n(vW.xz * 3.7 - uTime * 0.15);
        float foam = (1.0 - smoothstep(0.05, 1.3, depth)) * smoothstep(0.35, 0.95, band) * smoothstep(0.12, 0.42, lace); foam = max(foam, (1.0 - smoothstep(0.0, 0.22, depth)) * smoothstep(0.08, 0.3, lace + 0.1));
        c = mix(c, vec3(1.05, 0.96, 0.86), foam * 0.9); float al = max(mix(0.42, 0.97, 1.0 - exp(-depth * 0.75)), max(foam, fr));
        float a = 1.0 - exp(-dist * fogDensity * 0.8); c = mix(c, skyAir(normalize(vec3(ray.x, dist * 0.03, ray.z))) * 0.92, a * a);
        gl_FragColor = vec4(c, al);
      }`,
  });
  mat.uniforms.uTime = U.uTime; mat.uniforms.uHF = U.uHF; mat.uniforms.uExtent = U.uExtent;
  const water = new THREE.Mesh(geo, mat); water.renderOrder = 1; scene.add(water); return water;
}

// ---------------------------------------------------------------- leaves
// Alpha-tested leaf cards: tinted, swaying, and glowing a little when backlit.
export function leafMaterial(map, lo, hi, amount) {
  const m = new THREE.MeshStandardMaterial({ map, alphaTest: 0.42, side: THREE.DoubleSide, roughness: 0.62, envMapIntensity: 0.7, alphaToCoverage: true });
  const L = new THREE.Color(lo), Hc = new THREE.Color(hi);
  const sway = (v) => v.replace('#include <common>', '#include <common>\nuniform float uTime; attribute vec4 color; varying vec4 vLeaf;')
    .replace('#include <begin_vertex>', `#include <begin_vertex>
      vLeaf = color; #ifdef USE_INSTANCING
        vec2 ip = instanceMatrix[3].xz;
      #else
        vec2 ip = vec2(0.0);
      #endif
      float sw = color.g * color.g * ${amount.toFixed(3)}; transformed.x += (sin(uTime * 0.9 + ip.x * 0.11 + ip.y * 0.05) + 0.35 * sin(uTime * 2.7 + color.b * 6.28)) * sw; transformed.z += cos(uTime * 0.8 + ip.y * 0.12 + color.b * 2.0) * sw * 0.6;`.replace('vLeaf = color; #ifdef', 'vLeaf = color;\n#ifdef'));
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uTime = U.uTime; sh.uniforms.uLo = { value: L }; sh.uniforms.uHi = { value: Hc }; sh.vertexShader = sway(sh.vertexShader);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uLo, uHi; varying vec4 vLeaf;')
      .replace('#include <map_fragment>', `vec4 tx = texture2D(map, vMapUv); float lum = dot(tx.rgb, vec3(0.33)); vec3 tint = mix(uLo, uHi, clamp(vLeaf.g * 0.6 + vLeaf.b * 0.4, 0.0, 1.0)); float blossom = step(tx.g * 1.25, tx.r);
        diffuseColor = vec4(mix(tint * lum * 1.7, tx.rgb * 0.9, blossom) * vLeaf.r, tx.a);`)
      .replace('#include <normal_fragment_begin>', '#include <normal_fragment_begin>\nnormal = normalize(vNormal);') // canopy normals, not card normals
      .replace('#include <opaque_fragment>', `outgoingLight += diffuseColor.rgb * vec3(1.5, 1.15, 0.5) * pow(max(dot(-normalize(vViewPosition), normalize((viewMatrix * vec4(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)}, 0.0)).xyz)), 0.0), 3.0) * vLeaf.r;
        #include <opaque_fragment>`);
    lit(sh);
  };
  const d = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map, alphaTest: 0.42, side: THREE.DoubleSide });
  d.onBeforeCompile = (sh) => { sh.uniforms.uTime = U.uTime; sh.vertexShader = sway(sh.vertexShader); };
  m.userData.depth = d; m.customProgramCacheKey = () => 'leaf' + amount; return m;
}

export function initEnv() {
  U.uHF.value = HF.texture;
  U.uExtent.value = HF.extent;
}

export function updateEnv(time, center) {
  U.uTime.value = time;
  U.uCenter.value.set(center.x, center.z);
}
