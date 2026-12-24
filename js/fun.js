// The Fortnite-flavoured extras: loot llamas, supply drops, XP popups,
// confetti and juicy little effects.
import * as THREE from 'three';
import { kit, kitMat, kitMaterial } from './assets.js';
import { G } from './state.js';
import { terrainHeight } from './terrain.js';
import { burst } from './fx.js';
import { sfx } from './audio.js';
import { HALF } from './config.js';

// ---------------------------------------------------------------- XP
let xpEl = null;
export function xp(label, amount) {
  G.stats.xp = (G.stats.xp || 0) + amount;
  if (!xpEl) xpEl = document.getElementById('xpfeed');
  if (!xpEl) return;
  const d = document.createElement('div');
  d.innerHTML = `<b>+${amount}</b> ${label}`;
  xpEl.prepend(d);
  while (xpEl.children.length > 5) xpEl.lastChild.remove();
  setTimeout(() => d.classList.add('out'), 2200);
  setTimeout(() => d.remove(), 2700);
}

// ---------------------------------------------------------------- llamas
function llamaMesh() { const m = new THREE.Mesh(kit('llama'), kitMat()); m.castShadow = m.receiveShadow = true; return m; }
let chuteMat = null;
function dropMesh() {
  const g = new THREE.Group(), crate = new THREE.Mesh(kit('supply'), kitMat()); crate.castShadow = crate.receiveShadow = true; g.add(crate);
  const balloons = new THREE.Group(), wing = new THREE.Mesh(kit('glider'), chuteMat || (chuteMat = kitMaterial(0xd8702c, { side: THREE.DoubleSide }))); wing.scale.setScalar(1.5); wing.position.y = 0.4; balloons.add(wing); g.add(balloons);
  const beam = new THREE.Mesh(new THREE.CylinderGeometry(0.35, 1.1, 70, 16, 1, true), new THREE.ShaderMaterial({ transparent: true, depthWrite: false, side: THREE.DoubleSide, blending: THREE.AdditiveBlending, uniforms: { uA: { value: 0.3 } }, vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }', fragmentShader: 'varying vec2 vUv; uniform float uA; void main(){ gl_FragColor = vec4(vec3(0.5, 1.5, 1.7) * uA * pow(1.0 - vUv.y, 1.6), 1.0); }' }));
  beam.position.y = 35; g.add(beam); g.userData = { balloons, beam }; return g;
}

export function seedLlamas(n = 3) {
  for (let i = 0; i < n; i++) {
    let x, z, y, tries = 0;
    do { const a = Math.random() * Math.PI * 2, r = 40 + Math.random() * (HALF * 0.7); x = Math.cos(a) * r; z = Math.sin(a) * r; y = terrainHeight(x, z); tries++; }
    while ((y < 2.5 || G.world.inHouse(x, z, 3) || !G.world.clear(x, z, 1.2)) && tries < 50);
    const m = llamaMesh();
    m.position.set(x, y, z); m.rotation.y = Math.random() * 6.28;
    G.scene.add(m);
    G.chests.push({ kind: 'llama', x, y, z, mesh: m, opened: false, openT: 0 });
  }
}

export function spawnSupplyDrop() {
  const s = G.storm;
  let x, z, y, tries = 0;
  do { const a = Math.random() * Math.PI * 2, r = Math.random() * s.toR * 0.8; x = s.toX + Math.cos(a) * r; z = s.toZ + Math.sin(a) * r; y = terrainHeight(x, z); tries++; }
  while ((y < 1.5 || G.world.inHouse(x, z, 2) || !G.world.clear(x, z, 1.2)) && tries < 50);
  const m = dropMesh();
  m.position.set(x, y + 90, z);
  G.scene.add(m);
  G.chests.push({ kind: 'drop', x, y, z, mesh: m, opened: false, locked: true, openT: 0 });
  return { x, z };
}

export function updateSpecials(dt, time) {
  for (const c of G.chests) {
    if (c.kind === 'llama' && !c.opened) {
      c.mesh.rotation.z = Math.sin(time * 1.6 + c.x) * 0.025;
    } else if (c.kind === 'drop') {
      const ud = c.mesh.userData;
      if (c.locked) {
        c.mesh.position.y = Math.max(c.y, c.mesh.position.y - dt * 7);
        c.mesh.rotation.y += dt * 0.3;
        if (c.mesh.position.y <= c.y) {
          c.locked = false;
          burst(new THREE.Vector3(c.x, c.y + 0.5, c.z), 0xd9c7a0, 30, 7, 0.9);
          if (G.player.pos.distanceTo(c.mesh.position) < 80) sfx.dropLand();
        }
      }
      ud.beam.material.uniforms.uA.value = c.opened ? 0 : 0.34 + Math.sin(time * 3) * 0.08;
      if (!c.locked) ud.balloons.position.y = Math.min(40, ud.balloons.position.y + dt * (c.opened ? 8 : 0.6));
    }
  }
}

// ---------------------------------------------------------------- confetti
let confettiT = 0;
export function confetti(pos) {
  const cols = [0xff4d6d, 0xffd23f, 0x3fb8ff, 0x5ee05e, 0xb35cf0];
  for (const c of cols) burst(pos, c, 10, 9, 1.6, 9);
}
export function updateConfetti(dt, pos, on) {
  if (!on) return;
  confettiT -= dt;
  if (confettiT <= 0) { confettiT = 0.35; confetti(new THREE.Vector3(pos.x + (Math.random() - 0.5) * 4, pos.y + 2.5, pos.z + (Math.random() - 0.5) * 4)); }
}

// ---------------------------------------------------------------- small effects
export function landingPuff(pos) { burst(new THREE.Vector3(pos.x, pos.y + 0.1, pos.z), 0xd8c9a3, 22, 6, 0.6, 1); }
export function shieldBreakFx(pos) { burst(pos, 0x7fd4ff, 26, 7, 0.6, 2); burst(pos, 0xffffff, 10, 5, 0.4, 2); }
export function bodyGoneFx(a) {
  const p = new THREE.Vector3(a.pos.x, a.pos.y + 0.8, a.pos.z);
  burst(p, 0x6fe3ff, 30, 2.5, 1.2, 6);
  burst(p, 0xffffff, 12, 2, 0.9, 7);
}
export function contrail(pos) { burst(pos, 0xffffff, 1, 0.5, 0.5, 0.5); }
