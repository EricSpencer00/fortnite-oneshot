// The islanders: skinned meshes posed entirely in code. Feet are planted by a gait
// solver and two-bone IK, hands are pinned to the weapon, so nothing slides or floats.
import * as THREE from 'three';
import { RARITY_HEX } from './config.js';
import { lit, L, SUN } from './render.js';
import { pack, kit, kitMaterial, joinGeo } from './assets.js';

const P = (jacket, trim, pants, leather, skin, hair, gear) => ({ jacket, trim, pants, leather, skin, hair, gear, shirt: jacket, pack: trim });
export const SKINS = [
  P(0x2f5d63, 0xd8702c, 0x4a4438, 0x38281f, 0xc98f68, 0x2a1c15, 'hair'),
  P(0x8c3b2a, 0xe6cf9e, 0x3a3f45, 0x2b211c, 0x8d5a3c, 0x17110e, 'helmet'), P(0xd9b56a, 0x2f6f78, 0x54483a, 0x3a2a20, 0xe0b08a, 0x7a4a26, 'cap'),
  P(0x53623b, 0xd9a03c, 0x3d3a30, 0x2f241c, 0x6e4630, 0x120e0c, 'hood'), P(0xe4d8bf, 0xa83a2c, 0x46525a, 0x4a3322, 0xd6a179, 0xb98a4a, 'hair'),
  P(0x31456b, 0xe5dcc8, 0x6b5a41, 0x32251d, 0xb97c55, 0x33211a, 'helmet'), P(0x6b3f5b, 0xd8a25a, 0x36353a, 0x2a211d, 0xf0c6a0, 0x8a3b1e, 'cap'),
  P(0x3f7f73, 0xf0dcb4, 0x33424a, 0x3b2b22, 0x5d3b29, 0x0f0c0b, 'hair'), P(0xb9622e, 0x33403f, 0x59503f, 0x2a1f19, 0xc98f68, 0x2d2622, 'hood'),
  P(0x2b2f33, 0xc9472f, 0x4d463b, 0x201a17, 0xdeb18d, 0x5b3a22, 'helmet'), P(0x7d8a55, 0x40302a, 0x6d6350, 0x3a2b22, 0x9d6a48, 0x1c1512, 'cap'),
];

const ROUGH = [0.88, 0.84, 0.92, 0.55, 0.52, 0.6, 0.32, 0.08, 0.12, 0.1, 0.38, 0.9];
const geos = {}; let bones = null, inverses = null;
function bodyMaterial(skin) {
  const pal = ['jacket', 'trim', 'pants', 'leather', 'skin', 'hair'].map((k) => new THREE.Color(skin[k])); pal.push(new THREE.Color(0x9a958c), new THREE.Color(0x0b1114), new THREE.Color(0xb9aea0), new THREE.Color(skin.iris || 0x4a3222), new THREE.Color(skin.skin).multiply(new THREE.Color(1.0, 0.62, 0.55)), new THREE.Color(0x241f1b));
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0 });
  const uFlash = { value: 0 }; m.userData.flash = uFlash;
  m.onBeforeCompile = (sh) => {
    sh.uniforms.uPal = { value: pal }; sh.uniforms.uFlash = uFlash; sh.uniforms.tCloth = L.tCloth;
    sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nattribute vec4 color; varying vec2 vZone; varying vec3 vRest; varying vec3 vRestN;').replace('#include <color_vertex>', 'vZone = color.rg; vRest = position; vRestN = normal;');
    sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>
        uniform vec3 uPal[12]; uniform float uFlash; varying vec2 vZone; varying vec3 vRest; varying vec3 vRestN; uniform sampler2D tCloth; vec3 cN; const float RZ[12] = float[12](${ROUGH.map((r) => r.toFixed(2)).join(',')}); int zone;`)
      .replace('#include <map_fragment>', `zone = int(clamp(vZone.r * 12.0, 0.0, 11.0)); float ao = clamp((vZone.g - 0.25) / 0.75, 0.0, 1.0);
        vec3 an = abs(vRestN); vec2 cuv = an.x > an.z ? vRest.zy : vRest.xy; if (an.y > 0.8) cuv = vRest.xz; cN = texture2D(tCloth, cuv * 1.9).rgb; vec3 cd = texture2D(tDetail, cuv * 3.1).rgb;
        float weave = zone < 4 || zone == 11 ? 0.80 + cd.r * 0.22 + cd.b * 0.18 : zone == 4 ? 0.90 + cd.g * 0.12 + cd.r * 0.08 : 1.0; float dust = smoothstep(0.5, 0.0, vRest.y) * 0.35;
        diffuseColor.rgb = mix(uPal[zone], vec3(0.42, 0.33, 0.22), dust) * mix(0.28, 1.0, ao) * weave;`)
      .replace('#include <roughnessmap_fragment>', 'float roughnessFactor = zone < 4 ? mix(RZ[zone], 1.0, cN.b * 0.3) : RZ[zone];')
      .replace('#include <normal_fragment_maps>', `if (zone < 4 || zone == 11) { vec2 b = (cN.rg * 2.0 - 1.0) * (zone == 3 ? 0.35 : 0.85); vec3 t = normalize(cross(normal, vec3(0.0, 1.0, 0.001))); normal = normalize(normal + t * b.x + cross(t, normal) * b.y); }`).replace('#include <metalnessmap_fragment>', 'float metalnessFactor = zone == 6 ? 0.9 : 0.0;')
      .replace('#include <opaque_fragment>', `if (zone == 4 || zone == 10) { float wrap = clamp(0.5 - 0.9 * dot(normal, normalize((viewMatrix * vec4(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)}, 0.0)).xyz)), 0.0, 1.0); outgoingLight += diffuseColor.rgb * vec3(0.55, 0.16, 0.08) * wrap * (1.0 - wrap) * 1.6 * ao; } // blood under skin
        float rim = pow(1.0 - max(dot(normal, normalize(vViewPosition)), 0.0), 3.5); outgoingLight += vec3(0.55, 0.42, 0.28) * rim * 0.22 * ao; outgoingLight = mix(outgoingLight, vec3(1.6, 1.3, 1.1), uFlash);
        #include <opaque_fragment>`);
    lit(sh);
  };
  m.customProgramCacheKey = () => 'islander';
  return m;
}

const V = () => new THREE.Vector3(), Q = () => new THREE.Quaternion();
let B = null; // name → {i, parent, head (model space), off (from parent)}
function rig() {
  const src = pack('islander').meta.bones; B = {}; const list = src.map(([n, p, h], i) => (B[n] = { i, p, h: new THREE.Vector3(...h) }));
  for (const b of list) b.off = b.p < 0 ? b.h.clone() : b.h.clone().sub(list[b.p].h);
  inverses = list.map((b) => new THREE.Matrix4().makeTranslation(-b.h.x, -b.h.y, -b.h.z)); bones = src;
}

export function makeGlider(skin) {
  const m = new THREE.Mesh(kit('glider'), kitMaterial(skin.trim, { side: THREE.DoubleSide })); m.castShadow = true; m.visible = false; return m;
}
export function makeCharacter(skin) {
  if (!B) rig();
  const I = pack('islander').geo; if (!geos[skin.gear]) geos[skin.gear] = joinGeo([{ g: I.body }, { g: I[skin.gear] }]);
  const root = new THREE.Group(), bs = bones.map(([n, p, h]) => { const b = new THREE.Bone(); b.name = n; return b; });
  bones.forEach(([n, p], i) => { bs[i].position.copy(Object.values(B)[i].off); (p < 0 ? root : bs[p]).add(bs[i]); });
  const mat = bodyMaterial(skin), mesh = new THREE.SkinnedMesh(geos[skin.gear], mat); mesh.bind(new THREE.Skeleton(bs, inverses), new THREE.Matrix4());
  mesh.castShadow = mesh.receiveShadow = true; mesh.boundingSphere = new THREE.Sphere(new THREE.Vector3(0, 1, 0), 2); root.add(mesh);
  const glider = makeGlider(skin); root.add(glider);
  return { root, mesh, mat, bs, glider, weapon: null, weaponKey: '', lod: 0, lodT: Math.random() * 0.1, g: { ph: Math.random(), run: 0, move: 0, mx: 0, mz: 1, crouch: 0, slide: 0, air: 0, vy: 0, sprint: 0, lower: 0, land: 0, dead: 0, dance: 0, dt: 0, yaw: 0, turn: 0, foot: [V(), V()], prevAir: false, flash: 0, sky: 0, glide: 0 } };
}

// ------------------------------------------------------------------ weapons
const matBy = {};
const wmat = (r) => matBy[r] || (matBy[r] = kitMaterial([0xa9a294, 0x5f8f4a, 0x2f7f9c, 0x7d4f9e, 0xd9952b][r]));
export function makeWeaponModel(type, rarity = 0) {
  const m = new THREE.Mesh(kit({ heal: 'bandage' }[type] || type), wmat(rarity)); m.castShadow = true;
  const g = new THREE.Group(); g.add(m); return g;
}
export function setHeld(ch, key, type, rarity) {
  if (ch.weaponKey === key) return; ch.weaponKey = key;
  if (ch.weapon) ch.root.remove(ch.weapon);
  ch.weapon = type ? makeWeaponModel(type, rarity) : null; if (ch.weapon) ch.root.add(ch.weapon);
}
void RARITY_HEX;
// grip offsets in weapon space: where the off hand goes, and muzzle distance
const HOLD = { ar: { l: [0.0, 0.0, 0.21], m: 0.62 }, smg: { l: [0.0, -0.09, 0.1], m: 0.3 }, shotgun: { l: [0, -0.02, 0.25], m: 0.7 }, sniper: { l: [0, -0.02, 0.2], m: 0.86 }, pistol: { l: [0.035, -0.045, -0.015], m: 0.18 } };
export const muzzleLen = (t) => (HOLD[t] || HOLD.ar).m;

// ------------------------------------------------------------------ posing
const UP = new THREE.Vector3(0, 1, 0), X = new THREE.Vector3(1, 0, 0), Z = new THREE.Vector3(0, 0, 1);
const q1 = Q(), q2 = Q(), v1 = V(), v2 = V(), v3 = V(), m1 = new THREE.Matrix4(), m2 = new THREE.Matrix4(), e = new THREE.Euler();
const MQ = Array.from({ length: 19 }, Q), MP = Array.from({ length: 19 }, V); // model-space bone rotations / positions
const damp = (a, b, k, dt) => a + (b - a) * (1 - Math.exp(-k * dt));
const eul = (x, y, z, o = 'YXZ') => q1.setFromEuler(e.set(x, y, z, o));
function place(n) { const b = B[n], p = b.p; MP[b.i].copy(b.off).applyQuaternion(MQ[p]).add(MP[p]); return b.i; }
function basis(dir, pole, out) { v1.copy(dir).normalize(); v2.copy(pole).addScaledVector(v1, -pole.dot(v1)).normalize(); v3.crossVectors(v1, v2); return out.makeBasis(v1, v2, v3); }
// swing a bone so rest vector r (with rest pole rp) points along d (pole dp)
function orient(i, r, rp, d, dp) { basis(r, rp, m1); basis(d, dp, m2); m2.multiply(m1.transpose()); MQ[i].setFromRotationMatrix(m2); }
const ik = { d: V(), k: V(), a: V() };
function twoBone(a, b, c, target, pole, rp) {
  const A = B[a], C = B[b], D = B[c], l1 = C.off.length(), l2 = D.off.length(); const o = MP[A.i], d = ik.d.subVectors(target, o); let L = d.length(); const mx = (l1 + l2) * 0.998; if (L > mx) { L = mx; }
  d.normalize(); const ca = (l1 * l1 + L * L - l2 * l2) / (2 * l1 * L), ang = Math.acos(Math.max(-1, Math.min(1, ca)));
  const k = ik.k.copy(pole).addScaledVector(d, -pole.dot(d)).normalize(); const u = ik.a.copy(d).multiplyScalar(Math.cos(ang)).addScaledVector(k, Math.sin(ang));
  orient(A.i, C.off, rp, u, k); place(b);
  const end = v3.copy(o).addScaledVector(d, L); const lo = ik.a.subVectors(end, MP[C.i]).clone(); orient(C.i, D.off, rp, lo, k); place(c);
}
const T = V(), pole = V(), gun = V(), gq = Q(), rpL = new THREE.Vector3(0, 0, 1), rpA = new THREE.Vector3(0, 0, -1), hand = V(), aimQ = Q(), body = Q();

export function animateCharacter(ch, dt, s) {
  const g = ch.g; g.dt += dt; ch.glider.visible = s.mode === 'glide';
  if (ch.lod && (ch.lodT += dt) < 0.066) return; dt = Math.min(0.12, g.dt); g.dt = 0; ch.lodT = 0;
  const t = (g.t = (g.t || Math.random() * 9) + dt), dead = s.dead, ground = s.mode === 'ground' && !dead;
  // ---- smoothed state
  let rel = s.moveYaw - s.yaw; const sp = ground ? s.speed : 0, mvx = Math.sin(rel), mvz = Math.cos(rel);
  g.move = damp(g.move, sp > 0.4 ? 1 : 0, 12, dt); g.run = damp(g.run, Math.min(1, Math.max(0, (sp - 2.6) / 3.4)), 9, dt); if (sp > 0.4) { g.mx = damp(g.mx, mvx, 12, dt); g.mz = damp(g.mz, mvz, 12, dt); }
  g.sprint = damp(g.sprint, sp > 7.4 && mvz > 0.6 && s.kick < 0.05 && !s.crouch ? 1 : 0, 8, dt); g.crouch = damp(g.crouch, s.crouch ? 1 : 0, 13, dt); g.slide = damp(g.slide, s.slide ? 1 : 0, 14, dt);
  const airNow = ground && s.airT > 0.12; if (g.prevAir && !airNow && ground) g.land = Math.min(1, Math.max(0.35, -g.vy / 14)); g.prevAir = airNow; if (airNow) g.vy = s.vy;
  g.air = damp(g.air, airNow ? 1 : 0, 14, dt); g.land = Math.max(0, g.land - dt * 4.2); g.lower = damp(g.lower, s.lower, 16, dt); g.sky = damp(g.sky, s.mode === 'sky' ? 1 : 0, 6, dt); g.glide = damp(g.glide, s.mode === 'glide' ? 1 : 0, 6, dt);
  g.dead = dead ? Math.min(1, g.dead + dt * 1.75) : 0; g.dance = damp(g.dance, s.emote && sp < 0.5 && ground ? 1 : 0, 9, dt); g.flash = Math.max(0, g.flash - dt * 7); ch.mat.userData.flash.value = g.flash * 0.2;
  const run = g.run, mv = g.move, cyc = 1.25 + sp * 0.27, duty = 0.62 - 0.24 * run; g.ph = (g.ph + dt * sp / cyc) % 1; const ph = g.ph, bob = Math.cos(ph * 4 * Math.PI);
  const pitch = Math.max(-1.2, Math.min(1.2, s.pitch)) * (1 - g.sky) * (1 - g.glide); const D = g.dance, dk = t * 7.4;
  // legs face the way we travel; chest keeps facing the aim
  const back = g.mz < -0.25; const fx = back ? -g.mx : g.mx, fz = back ? -g.mz : g.mz; const hipYaw = Math.atan2(fx, Math.max(0.25, fz)) * 0.62 * mv * (1 - g.slide);
  // ---- hips
  const crouch = Math.max(g.crouch, g.land * 0.55); const breathe = Math.sin(t * 1.9);
  let hy = 0.95 - 0.02 - crouch * 0.33 - run * 0.035 + bob * (0.012 + 0.03 * run) * mv - g.slide * 0.56 + breathe * 0.003 - D * (0.07 + 0.05 * Math.abs(Math.sin(dk)));
  const lean = (run * 0.2 + g.sprint * 0.16) * mv * g.mz + g.crouch * 0.3 - g.slide * 0.55 + g.air * 0.12 * Math.sign(g.vy);
  MP[0].set(Math.sin(ph * 2 * Math.PI) * 0.018 * mv * (1 - run) + D * Math.sin(dk) * 0.09, hy, -g.crouch * 0.08 - g.slide * 0.1);
  MQ[0].copy(eul(lean * 0.45, hipYaw + Math.sin(ph * 2 * Math.PI) * 0.12 * run * mv + D * Math.sin(dk) * 0.3, Math.sin(ph * 2 * Math.PI) * 0.05 * mv - g.mx * run * 0.06 + D * Math.sin(dk) * 0.16));
  // ---- spine: share the twist back to the aim and part of the look pitch
  const holding = s.holding && HOLD[s.holding] ? s.holding : null; const armed = holding && ground && D < 0.5;
  const tw = -hipYaw; const pS = -pitch * (armed ? 0.24 : 0.16);
  MQ[1].copy(MQ[0]).multiply(eul(lean * 0.3 + pS, tw * 0.45, -Math.sin(ph * 2 * Math.PI) * 0.03 * mv - D * Math.sin(dk) * 0.2)); place('Spine');
  const swingT = s.swing > 0 ? 1 - s.swing : 0, sw = s.swing > 0 ? Math.sin(Math.min(1, swingT * 1.35) * Math.PI * 2 - 0.4) * (1 - swingT) : 0;
  MQ[2].copy(MQ[1]).multiply(eul(lean * 0.2 + pS + breathe * 0.012 + g.slide * 0.3 + sw * 0.25, tw * 0.55 - Math.sin(ph * 2 * Math.PI) * (armed ? 0.05 : 0.2) * run * mv + (armed ? -0.22 * (1 - g.sprint) : 0) + sw * 0.5, 0)); place('Chest');
  aimQ.setFromEuler(e.set(-pitch * 0.75, 0, 0, 'YXZ')); MQ[3].copy(MQ[2]).slerp(aimQ, 0.5); place('Neck'); MQ[4].copy(aimQ); if (s.look) MQ[4].multiply(eul(0.04, s.look, 0)); if (g.lower > 0.05) MQ[4].multiply(eul(g.lower * 0.35, 0.12 * g.lower, 0)); if (D > 0.01) MQ[4].multiply(eul(Math.abs(Math.sin(dk)) * 0.2 * D, Math.sin(dk) * 0.3 * D, 0)); place('Head');
  for (const S of ['L', 'R']) { const i = B['Clav' + S].i; MQ[i].copy(MQ[2]); place('Clav' + S); }
  // ---- legs
  for (let f = 0; f < 2; f++) {
    const S = f ? 'R' : 'L', sx = f ? -1 : 1, p = (ph + f * 0.5) % 1, stride = cyc * duty * Math.min(1, 1.02 - 0.12 * run); let al, lift = 0, toe = 0;
    if (p < duty) { const k = p / duty; al = stride * (0.5 - k); toe = k > 0.72 ? (k - 0.72) * 1.9 * (0.5 + run) : -Math.max(0, 0.16 - k) * 1.6 * (1 - run * 0.6); lift = k > 0.72 ? (k - 0.72) * 0.22 : 0; }
    else { const k = (p - duty) / (1 - duty), c = k * k * (3 - 2 * k); al = stride * (c - 0.5) - Math.sin(k * Math.PI) * 0.1 * run; lift = Math.sin(Math.min(1, k * 1.12) * Math.PI) * (0.1 + 0.26 * run) + (1 - k) * 0.06; toe = (1 - k) * 0.95 * run + (1 - k) * 0.35; }
    al *= mv; lift *= mv; toe *= mv; const w = 0.115 + 0.03 * g.crouch - 0.035 * run * mv + 0.05 * D;
    T.set(sx * w + g.mx * al * (back ? 1 : 1) + (1 - mv) * sx * 0.02, 0.1 + lift, g.mz * al + 0.01 + (1 - mv) * (f ? -0.13 : 0.1) * (armed ? 1 : 0.35) * (1 - D));
    if (D > 0.01) { T.y += Math.max(0, Math.sin(dk + f * Math.PI)) * 0.16 * D; T.x += sx * Math.max(0, Math.sin(dk + f * Math.PI)) * 0.1 * D; }
    if (g.slide > 0.01) { v1.set(sx * 0.13, f ? 0.2 : 0.12, f ? 0.16 : 0.82); T.lerp(v1, g.slide); toe = toe * (1 - g.slide) - (f ? 0 : 0.5) * g.slide; }
    if (g.air > 0.01) { const up = Math.max(-1, Math.min(1, g.vy / 8)); v1.set(sx * 0.13 + g.mx * 0.1, hy - 0.62 + (f ? 0.12 : -0.04) + up * 0.06, (f ? -0.3 : 0.2) * (0.5 + 0.5 * mv) + 0.04); T.lerp(v1, g.air); toe = toe * (1 - g.air) + (f ? 0.9 : 0.35) * g.air; }
    const fl = Math.max(g.sky, g.glide); if (fl > 0.01) { v1.set(sx * (0.12 + 0.12 * g.sky), hy - 0.78, -0.1 - (f ? 0.16 : 0) * g.sky + Math.sin(t * 5 + f * 2) * 0.03 - 0.12 * g.sky); T.lerp(v1, fl); toe = toe * (1 - fl) + 0.9 * fl; }
    place('UpLeg' + S); pole.set(sx * (0.1 + 0.22 * g.crouch + 0.3 * D) + fx * 0.5 * mv, 0, 1); twoBone('UpLeg' + S, 'LoLeg' + S, 'Foot' + S, T, pole, rpL);
    const Fi = B['Foot' + S].i; MQ[Fi].copy(eul(toe, hipYaw * 0.8 + sx * 0.12 * (1 - run), 0));
  }
  // ---- arms + weapon
  const C = MP[2], wv = ch.weapon, k = s.kick || 0; body.copy(MQ[2]);
  const setArm = (S, x, y, z, px, py, pz) => { place('UpArm' + S); T.set(x, y, z); pole.set(px, py, pz); twoBone('UpArm' + S, 'LoArm' + S, 'Hand' + S, T, pole, rpA); };
  if (armed) {
    const p = pitch - g.lower * 0.55 + k * 0.05; gq.setFromEuler(e.set(-p, 0, 0, 'YXZ'));
    // shoulder it: grip sits in front of the right shoulder and swings about it with pitch
    const pistol = holding === 'pistol'; gun.set(pistol ? -0.05 : -0.125, pistol ? 0.02 : -0.035, (pistol ? 0.43 : holding === 'smg' ? 0.31 : 0.27) - k * 0.055).applyQuaternion(gq); gun.x += 0; gun.y += C.y + 0.235 + Math.sin(ph * 4 * Math.PI) * 0.01 * mv + breathe * 0.004; gun.z += C.z + 0.02;
    if (g.sprint > 0.01) { v1.set(-0.05 + Math.sin(ph * 2 * Math.PI) * 0.045, C.y - 0.02 + Math.abs(Math.cos(ph * 2 * Math.PI)) * 0.025, C.z + 0.27); gun.lerp(v1, g.sprint); gq.slerp(q2.setFromEuler(e.set(-0.42, 1.0, -0.25, 'YXZ')), g.sprint); }
    if (g.lower > 0.02) gq.multiply(eul(0, 0.25 * g.lower, -0.45 * g.lower));
    wv.visible = true; wv.position.copy(gun); wv.quaternion.copy(gq);
    hand.set(0, -0.055, -0.03).applyQuaternion(gq).add(gun); setArm('R', hand.x, hand.y, hand.z, -0.75, -0.8, -0.25); MQ[B.HandR.i].copy(gq).multiply(eul(0.55, 0.0, 1.05, 'ZYX'));
    const h = HOLD[holding].l; hand.set(h[0], h[1] - 0.035, h[2]); if (s.reload > 0) { const r = s.reload, pull = Math.sin(Math.PI * Math.min(1, r * 1.15)); hand.lerp(v1.set(0.05, -0.12 - 0.22 * Math.sin(Math.PI * r * 2) ** 2, 0.06), pull); }
    hand.applyQuaternion(gq).add(gun); { // slide back along the barrel until the arm can actually get there
      place('UpArmL'); const o = MP[B.UpArmL.i], reach = 0.5; v2.set(0, 0, 1).applyQuaternion(gq); for (let i = 0; i < 8 && s.reload <= 0 && hand.distanceTo(o) > reach; i++) hand.addScaledVector(v2, -0.025);
    }
    setArm('L', hand.x + 0.015, hand.y, hand.z - 0.03, 0.7, -0.85, -0.1); MQ[B.HandL.i].copy(gq).multiply(eul(-0.2, 0.3, -0.75, 'ZYX'));
  } else {
    const tool = ground && D < 0.5 && s.holding, pick = s.holding === 'pickaxe';
    for (let f = 0; f < 2; f++) {
      const S = f ? 'R' : 'L', sx = f ? -1 : 1, a = Math.sin((ph + (f ? 0.5 : 0)) * 2 * Math.PI) * -1; // opposite the same-side leg
      v1.set(sx * (0.27 - 0.06 * run), -0.36 + 0.2 * run + Math.max(0, a) * 0.12 * run, 0.06 + a * (0.16 + 0.24 * run) * mv + 0.1 * run); if (!mv) v1.x += breathe * 0.004;
      if (f && tool && pick) { if (s.swing > 0) { const w = swingT, up = w < 0.3 ? w / 0.3 : 1 - Math.min(1, (w - 0.3) / 0.28), rec = Math.max(0, (w - 0.58) / 0.42); v1.set(-0.2 + 0.18 * (1 - up) * (1 - rec), 0.02 + 0.42 * up - 0.2 * (1 - up) * (1 - rec), 0.26 + 0.24 * (1 - up) * (1 - rec) - 0.1 * up); } else v1.lerp(v2.set(-0.3, -0.24, 0.22 + a * 0.06 * mv), 0.8); }
      if (tool && !pick) v1.set(sx * 0.1, -0.03 + 0.03 * Math.sin(t * 9), 0.32); // using an item with both hands
      if (D > 0.01) { v2.set(sx * (0.34 + 0.08 * Math.sin(dk * 0.5)), 0.02 + 0.34 * Math.max(0, Math.sin(dk * 0.5 + f * Math.PI)), 0.2 + 0.12 * Math.sin(dk)); v1.lerp(v2, D); }
      if (g.air > 0.01) v1.lerp(v2.set(sx * 0.45, 0.0 + (f ? 0.06 : 0), 0.12), g.air * (tool && f ? 0.3 : 0.8)); if (g.slide > 0.01) v1.lerp(v2.set(sx * 0.42, f ? -0.05 : -0.36, f ? 0.25 : -0.2), g.slide);
      if (g.sky > 0.01) v1.lerp(v2.set(sx * 0.56, 0.2 + Math.sin(t * 6 + f) * 0.03, 0.02), g.sky); if (g.glide > 0.01) v1.lerp(v2.set(sx * 0.24, 0.62, 0.06), g.glide);
      hand.copy(v1); hand.y += 0.19; hand.applyQuaternion(body).add(C); setArm(S, hand.x, hand.y, hand.z, sx * 0.5, -0.5 - 0.6 * g.glide, -0.9 + 1.2 * g.sky); MQ[B['Hand' + S].i].copy(MQ[B['LoArm' + S].i]);
    }
    if (wv) {
      wv.visible = !!tool;
      if (tool && pick) { const R = MP[B.HandR.i]; const w = swingT; let a = -0.55, y = 0.25; if (s.swing > 0) { const up = w < 0.3 ? w / 0.3 : 1 - Math.min(1, (w - 0.3) / 0.28), rec = Math.max(0, (w - 0.58) / 0.42); a = 0.55 - 1.9 * up - 1.1 * rec; y = 0.25 * (up + rec); } gq.copy(body).multiply(eul(a, y, -0.25)); hand.copy(ik.a.set(-0.02, -0.07, 0.03).applyQuaternion(MQ[B.HandR.i])).add(R); wv.position.copy(hand); wv.quaternion.copy(gq); }
      else if (tool) { v1.addVectors(MP[B.HandL.i], MP[B.HandR.i]).multiplyScalar(0.5); wv.position.copy(v1); wv.position.y += 0.03; wv.position.z += 0.08; wv.quaternion.identity(); }
    }
  }
  // ---- whole-body transforms: skydive goes prone, death topples away from the shot
  const list = Object.values(B); m1.identity(); q2.identity(); v1.set(0, 0, 0);
  if (g.sky > 0.01) { q2.setFromAxisAngle(X, 1.25 * g.sky); v1.set(0, 0.5 * g.sky, -0.6 * g.sky); }
  if (g.dead > 0) { const k2 = g.dead, fall = k2 < 0.75 ? (k2 / 0.75) ** 2 : 1 - Math.sin((k2 - 0.75) * 12.56) * 0.03 * (1 - k2); if (!g.fallAxis) g.fallAxis = Math.random() < 0.7 ? -1 : 1; q2.setFromAxisAngle(X, g.fallAxis * fall * 1.5); v1.set(0, fall * 0.13, g.fallAxis * fall * -0.35); if (wv) wv.visible = false; } else g.fallAxis = 0;
  for (const b of list) { const o = ch.bs[b.i]; if (b.p < 0) { o.quaternion.copy(q2).multiply(MQ[b.i]); o.position.copy(MP[b.i]).applyQuaternion(q2).add(v1); } else o.quaternion.copy(MQ[b.p]).invert().multiply(MQ[b.i]); }
  void UP; void Z;
}
