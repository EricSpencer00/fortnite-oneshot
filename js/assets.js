// Quantised vertex packs written by tools/blender. One fetch per pack, no parsing.
import * as THREE from 'three';
import { asset } from './config.js';
import { lit } from './render.js';

const packs = {};
export async function loadPack(name) {
  const [meta, bin] = await Promise.all([fetch(asset(`${name}.json`)).then((r) => { if (!r.ok) throw new Error(`${name}.json ${r.status}`); return r.json(); }), fetch(asset(`${name}.bin`)).then((r) => { if (!r.ok) throw new Error(`${name}.bin ${r.status}`); return r.arrayBuffer(); })]);
  const out = { meta, geo: {} };
  for (const [k, e] of Object.entries(meta.meshes)) {
    const g = new THREE.BufferGeometry(), q = new Int16Array(bin, e.pos, e.n * 4), P = new Float32Array(e.n * 3), s = e.s / 32767;
    for (let i = 0; i < e.n; i++) for (let j = 0; j < 3; j++) P[i * 3 + j] = q[i * 4 + j] * s + e.c[j];
    const nq = new Int8Array(bin, e.nrm, e.n * 4), N = new Int8Array(e.n * 4); N.set(nq);
    const nb = new THREE.InterleavedBuffer(N, 4);
    g.setAttribute('position', new THREE.BufferAttribute(P, 3));
    g.setAttribute('normal', new THREE.InterleavedBufferAttribute(nb, 3, 0, true));
    g.setAttribute('color', new THREE.BufferAttribute(new Uint8Array(bin, e.col, e.n * 4), 4, true));
    if (e.uv !== undefined) g.setAttribute('uv', new THREE.BufferAttribute(new Uint16Array(bin, e.uv, e.n * 2), 2, true));
    if (e.ji !== undefined) {
      g.setAttribute('skinIndex', new THREE.BufferAttribute(new Uint8Array(bin, e.ji, e.n * 4), 4));
      g.setAttribute('skinWeight', new THREE.BufferAttribute(new Uint8Array(bin, e.jw, e.n * 4), 4, true));
    }
    g.setIndex(new THREE.BufferAttribute(e.big ? new Uint32Array(bin, e.idx, e.i) : new Uint16Array(bin, e.idx, e.i), 1));
    g.computeBoundingSphere(); g.computeBoundingBox();
    out.geo[k] = g;
  }
  return (packs[name] = out);
}
export const pack = (name) => packs[name];
export const kit = (name) => packs.kit.geo[name];

// concatenate pack geometries (same attribute set), each with an optional matrix
export function joinGeo(list) {
  const names = Object.keys(list[0].g.attributes); let nv = 0, ni = 0;
  for (const { g } of list) { nv += g.attributes.position.count; ni += g.index.count; }
  const out = new THREE.BufferGeometry(), v = new THREE.Vector3(), nm = new THREE.Matrix3();
  for (const n of names) {
    const a0 = list[0].g.attributes[n], sz = a0.itemSize, F = n === 'position' || n === 'normal', arr = F ? new Float32Array(nv * sz) : new a0.array.constructor(nv * sz); let o = 0;
    for (const { g, m } of list) {
      const a = g.attributes[n];
      if (F) { if (m) nm.getNormalMatrix(m); for (let i = 0; i < a.count; i++) { v.fromBufferAttribute(a, i); if (m) { if (n === 'normal') v.applyMatrix3(nm).normalize(); else v.applyMatrix4(m); } arr[o++] = v.x; arr[o++] = v.y; arr[o++] = v.z; } }
      else { arr.set(a.array, o); o += a.array.length; }
    }
    out.setAttribute(n, new THREE.BufferAttribute(arr, sz, F ? false : a0.normalized));
  }
  const I = nv > 65535 ? new Uint32Array(ni) : new Uint16Array(ni); let o = 0, b = 0;
  for (const { g } of list) { for (let i = 0; i < g.index.count; i++) I[o++] = g.index.array[i] + b; b += g.attributes.position.count; }
  out.setIndex(new THREE.BufferAttribute(I, 1)); out.computeBoundingSphere();
  return out;
}

// The kit material: albedo*AO in rgb (gamma 2), surface type in alpha, pure green = "paint me".
export function kitMaterial(paint = 0xffffff, opts = {}) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1, metalness: 1, envMapIntensity: 1, ...opts });
  const uPaint = { value: new THREE.Color(paint) };
  m.userData.paint = uPaint.value;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPaint = uPaint;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vPaint; varying vec3 vObj; varying vec3 vObjN; uniform vec3 uPaint;')
      .replace('#include <begin_vertex>', '#include <begin_vertex>\nvObj = position; vObjN = normal;')
      .replace('#include <color_vertex>', `vColor = vec4(color.rgb * color.rgb, color.a); vPaint = uPaint;
        #ifdef USE_INSTANCING_COLOR
          vPaint = instanceColor;
        #endif`);
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        varying vec3 vPaint; varying vec3 vObj; varying vec3 vObjN; vec3 kD;`)
      .replace('#include <color_fragment>', `float isPaint = step(6.0 * max(vColor.r, vColor.b) + 0.004, vColor.g);
        diffuseColor.rgb = mix(vColor.rgb, vPaint * vColor.g * 1.1, isPaint);
        // grain, streaks and handling wear in object space, so guns and crates hold up close
        vec3 an = abs(vObjN); vec2 kuv = an.x > an.y && an.x > an.z ? vObj.zy : an.y > an.z ? vObj.xz : vObj.xy; kD = texture2D(tDetail, kuv * 2.3).rgb * 0.6 + texture2D(tDetail, kuv * 0.37 + 0.2).rgb * 0.4;
        diffuseColor.rgb *= 0.80 + kD.g * 0.22 + kD.b * 0.20;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = clamp(fract(vColor.a * 1.9999) + (kD.b - 0.5) * 0.35, 0.04, 1.0);')
      .replace('#include <metalnessmap_fragment>', 'float metalnessFactor = 1.0 - step(0.5, vColor.a);')
      .replace('#include <normal_fragment_maps>', 'normal = normalize(normal + (vec3(dFdx(kD.g), dFdy(kD.g), 0.0)) * -0.25);');
    lit(sh);
  };
  m.customProgramCacheKey = () => 'kit';
  return m;
}
let shared = null;
export const kitMat = () => shared || (shared = kitMaterial());
