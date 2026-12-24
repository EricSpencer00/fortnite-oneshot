// Pooled visual effects: tracers (one LineSegments draw), particles (one Points
// draw), muzzle flashes. No per-shot allocations.
import * as THREE from 'three';
import { G } from './state.js';

const MAX_TRACERS = 128;
const MAX_PARTS = 800;
let tracerGeo, tracerPos, tracerCol, tracers = [];
let partGeo, partPos, partCol, parts = [];
let flash, spark, sparkMat, decals, decalN = 0, tube;
const MAX_DECALS = 160;

export function initFx(scene) {
  // tracers: camera-facing ribbons, bright enough to bloom
  tracerGeo = new THREE.InstancedBufferGeometry(); tracerGeo.setAttribute('position', new THREE.Float32BufferAttribute([0, -1, 0, 1, -1, 0, 1, 1, 0, 0, 1, 0], 3)); tracerGeo.setIndex([0, 1, 2, 0, 2, 3]);
  tracerPos = new Float32Array(MAX_TRACERS * 6); tracerCol = new Float32Array(MAX_TRACERS * 4);
  tube = new THREE.InstancedInterleavedBuffer(tracerPos, 6).setUsage(THREE.DynamicDrawUsage);
  tracerGeo.setAttribute('a', new THREE.InterleavedBufferAttribute(tube, 3, 0)); tracerGeo.setAttribute('b', new THREE.InterleavedBufferAttribute(tube, 3, 3)); tracerGeo.setAttribute('c', new THREE.InstancedBufferAttribute(tracerCol, 4).setUsage(THREE.DynamicDrawUsage));
  const tl = new THREE.Mesh(tracerGeo, new THREE.ShaderMaterial({ transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
    vertexShader: 'attribute vec3 a, b; attribute vec4 c; varying vec4 vC; varying vec2 vP; void main(){ float k = 1.0 - c.a; vec3 h = mix(a, b, min(1.0, k * 2.2 + 0.25)), t = mix(a, b, max(0.0, k * 2.2 - 0.55)); vec3 p = mix(t, h, position.x); vec3 s = normalize(cross(b - a, cameraPosition - p)); p += s * position.y * (0.010 + distance(cameraPosition, p) * 0.0011); vC = c; vP = position.xy; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: 'varying vec4 vC; varying vec2 vP; void main(){ gl_FragColor = vec4(vC.rgb * vP.x * vP.x * (1.0 - vP.y * vP.y) * 5.0, 1.0); }' }));
  tl.frustumCulled = false; scene.add(tl);

  // muzzle flash star
  const fc = document.createElement('canvas'); fc.width = fc.height = 128; const fx2 = fc.getContext('2d'); fx2.translate(64, 64);
  for (let i = 0; i < 9; i++) { fx2.rotate(0.7 + (i % 3) * 0.13); const l = 34 + (i * 37 % 26), g2 = fx2.createLinearGradient(0, 0, l, 0); g2.addColorStop(0, 'rgba(255,240,200,1)'); g2.addColorStop(1, 'rgba(255,130,30,0)'); fx2.fillStyle = g2; fx2.beginPath(); fx2.moveTo(0, -8); fx2.lineTo(l, 0); fx2.lineTo(0, 8); fx2.fill(); }
  sparkMat = new THREE.SpriteMaterial({ map: new THREE.CanvasTexture(fc), color: new THREE.Color(5, 3.4, 1.8), blending: THREE.AdditiveBlending, depthWrite: false, transparent: true });
  spark = new THREE.Sprite(sparkMat); spark.visible = false; scene.add(spark);

  // bullet holes
  const dc = document.createElement('canvas'); dc.width = dc.height = 64; const d2 = dc.getContext('2d'), dg = d2.createRadialGradient(32, 32, 2, 32, 32, 30); dg.addColorStop(0, 'rgba(18,12,8,1)'); dg.addColorStop(0.28, 'rgba(30,22,16,0.95)'); dg.addColorStop(0.42, 'rgba(200,185,160,0.55)'); dg.addColorStop(1, 'rgba(200,185,160,0)'); d2.fillStyle = dg; d2.fillRect(0, 0, 64, 64);
  decals = new THREE.InstancedMesh(new THREE.PlaneGeometry(0.22, 0.22), new THREE.MeshBasicMaterial({ map: new THREE.CanvasTexture(dc), transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 }), MAX_DECALS); decals.frustumCulled = false; decals.count = 0; scene.add(decals);

  partGeo = new THREE.BufferGeometry();
  partPos = new Float32Array(MAX_PARTS * 3);
  partCol = new Float32Array(MAX_PARTS * 3);
  partGeo.setAttribute('position', new THREE.BufferAttribute(partPos, 3).setUsage(THREE.DynamicDrawUsage));
  partGeo.setAttribute('color', new THREE.BufferAttribute(partCol, 3).setUsage(THREE.DynamicDrawUsage));
  // soft round sprite instead of square points
  const c = document.createElement('canvas'); c.width = c.height = 32;
  const x = c.getContext('2d'); const gr = x.createRadialGradient(16, 16, 0, 16, 16, 16);
  gr.addColorStop(0, 'rgba(255,255,255,1)'); gr.addColorStop(0.5, 'rgba(255,255,255,0.85)'); gr.addColorStop(1, 'rgba(255,255,255,0)');
  x.fillStyle = gr; x.fillRect(0, 0, 32, 32);
  const pm = new THREE.PointsMaterial({ size: 0.26, map: new THREE.CanvasTexture(c), vertexColors: true, transparent: true, depthWrite: false, sizeAttenuation: true, alphaTest: 0.02 });
  const pts = new THREE.Points(partGeo, pm);
  pts.frustumCulled = false;
  scene.add(pts);

  flash = new THREE.PointLight(0xffb060, 0, 11, 1.8);
  scene.add(flash);
}

const c3 = new THREE.Color();
export function addTracer(from, to, color = 0xfff2a8, life = 0.07) {
  if (tracers.length >= MAX_TRACERS) tracers.shift();
  tracers.push({ a: from.clone(), b: to.clone(), color: c3.set(color).clone(), life, max: life });
}

export function burst(pos, color, n = 8, speed = 4, life = 0.5, up = 2) {
  const col = c3.set(color);
  for (let i = 0; i < n; i++) {
    if (parts.length >= MAX_PARTS) parts.shift();
    parts.push({
      x: pos.x, y: pos.y, z: pos.z,
      vx: (Math.random() - 0.5) * speed, vy: Math.random() * speed * 0.5 + up, vz: (Math.random() - 0.5) * speed,
      r: col.r, g: col.g, b: col.b, life: life * (0.6 + Math.random() * 0.6),
    });
  }
}

let flashT = 0;
export function muzzleFlash(pos) {
  flash.position.copy(pos);
  flash.intensity = 26;
  flashT = 0.05; spark.position.copy(pos); spark.visible = true; sparkMat.rotation = Math.random() * 6.28; const k = G.camera.position.distanceTo(pos); spark.scale.setScalar(0.42 + k * 0.012 + Math.random() * 0.16);
}
const dq = new THREE.Quaternion(), dm = new THREE.Matrix4(), dz = new THREE.Vector3(0, 0, 1), ds = new THREE.Vector3();
export function decal(p, n) {
  dq.setFromUnitVectors(dz, n); dm.compose(ds.copy(p).addScaledVector(n, 0.012), dq, new THREE.Vector3(1, 1, 1).multiplyScalar(0.8 + Math.random() * 0.5));
  decals.setMatrixAt(decalN++ % MAX_DECALS, dm); decals.count = Math.min(decalN, MAX_DECALS); decals.instanceMatrix.needsUpdate = true;
}

export function updateFx(dt) {
  // tracers
  let n = 0;
  for (let i = tracers.length - 1; i >= 0; i--) {
    const t = tracers[i];
    t.life -= dt;
    if (t.life <= 0) { tracers.splice(i, 1); continue; }
  }
  for (const t of tracers) {
    const k = t.life / t.max; tracerPos.set([t.a.x, t.a.y, t.a.z, t.b.x, t.b.y, t.b.z], n * 6); tracerCol.set([t.color.r, t.color.g, t.color.b, k], n * 4); n++;
  }
  tracerGeo.instanceCount = n; tube.needsUpdate = true; tracerGeo.attributes.c.needsUpdate = true;

  // particles
  let m = 0;
  for (let i = parts.length - 1; i >= 0; i--) {
    const p = parts[i];
    p.life -= dt;
    if (p.life <= 0) { parts.splice(i, 1); continue; }
    p.vy -= 14 * dt;
    p.x += p.vx * dt; p.y += p.vy * dt; p.z += p.vz * dt;
  }
  for (const p of parts) {
    partPos[m * 3] = p.x; partPos[m * 3 + 1] = p.y; partPos[m * 3 + 2] = p.z;
    const k = Math.min(1, p.life * 3);
    partCol[m * 3] = p.r * k; partCol[m * 3 + 1] = p.g * k; partCol[m * 3 + 2] = p.b * k;
    m++;
  }
  partGeo.setDrawRange(0, m);
  partGeo.attributes.position.needsUpdate = true;
  partGeo.attributes.color.needsUpdate = true;

  if (flashT > 0) { flashT -= dt; if (flashT <= 0) { flash.intensity = 0; spark.visible = false; } }
}

export function clearFx() { tracers.length = 0; parts.length = 0; decalN = 0; if (decals) decals.count = 0; }
