import * as THREE from 'three';
import { BOT_COUNT, BOT_NAMES, PLAYER, HEALS, WEAPONS, asset } from './config.js';
import { G } from './state.js';
import { buildTerrainMesh, renderMapImage, terrainHeight, buildHeightField } from './terrain.js';
import { makeGrass, makeWater, leafMaterial, initEnv, updateEnv, setGrassBlockers } from './env.js';
import { SUN, L, lit, setFarMode, bakeFarShadow, installAir, makeSky, makePipeline } from './render.js';
import { makeAtmosphere } from './atmosphere.js';
import { loadPack, kitMaterial } from './assets.js';
import { buildWorld, restoreNodes, updateWorld } from './world.js';
import { moveActor, rayWorld, groundHeight, queryBox } from './physics.js';
import { Actor } from './actor.js';
import { Bot, hearShot } from './bot.js';
import { SKINS, setHeld, animateCharacter } from './character.js';
import { xp, seedLlamas, spawnSupplyDrop, updateSpecials, updateConfetti, landingPuff, shieldBreakFx, bodyGoneFx, contrail } from './fun.js';
import { fireWeapon } from './combat.js';
import { initFx, updateFx, clearFx } from './fx.js';
import { initAudio, sfx, setVolume, pauseAudio } from './audio.js';
import { computePlacement, canPlace, placeBuild, showGhost, updateBuilds, clearBuilds } from './build.js';
import { initStormVisual, newStorm, updateStorm, inStorm, syncStormVisual, makeBusMesh, newBusPath, busPos } from './storm.js';
import { seedFloorLoot, seedChests, updateLoot, updateChests, nearestLoot, nearestChest, openChest, removeLoot, spawnLoot, clearLoot, dropInventory } from './loot.js';
import { initHud, updateHud, centerMsg, elimMsg, feed, clearFeed, hitMarker, hurtFlash, damageNumber, showBigMap, lootPrompt, showHud, iconUrl, makeIcons } from './hud.js';

const $ = (id) => document.getElementById(id);

// ------------------------------------------------------------------ settings
try { Object.assign(G.settings, JSON.parse(localStorage.getItem('osr-settings') || '{}')); } catch (e) { /* private mode */ }
// a hand-edited or stale save must not break aiming
for (const [k, lo, hi, def] of [['sens', 0.2, 3, 1], ['volume', 0, 1, 0.6], ['fov', 70, 120, 92]]) {
  const v = Number(G.settings[k]); G.settings[k] = Number.isFinite(v) ? Math.min(hi, Math.max(lo, v)) : def;
}
if (!['auto', 'low', 'medium', 'high', 'ultra'].includes(G.settings.quality)) G.settings.quality = 'auto';
const career = { matches: 0, wins: 0, elims: 0, best: 0 };
try { Object.assign(career, JSON.parse(localStorage.getItem('osr-career') || '{}')); } catch (e) { /* private mode */ }
function showCareer() {
  $('career').innerHTML = career.matches ? `<b>${career.wins}</b> ${career.wins === 1 ? 'win' : 'wins'} · best finish <b>#${career.best}</b> · <b>${career.elims}</b> elims in ${career.matches} ${career.matches === 1 ? 'match' : 'matches'}` : '';
}
function saveSettings() { try { localStorage.setItem('osr-settings', JSON.stringify(G.settings)); } catch (e) { /* ignore */ } }

// ------------------------------------------------------------------ renderer
const canvas = $('game');
let renderer;
try { renderer = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', stencil: false, depth: false }); }
catch (e) { $('loading').textContent = 'This game needs WebGL 2. Turn on hardware acceleration in your browser, then reload.'; $('loading').classList.add('error'); throw e; }
canvas.addEventListener('webglcontextlost', (e) => { e.preventDefault(); if (G.phase === 'play' || G.phase === 'bus') pause(true); });
renderer.outputColorSpace = THREE.SRGBColorSpace;
renderer.shadowMap.type = THREE.PCFSoftShadowMap;
G.renderer = renderer;
const scene = new THREE.Scene();
G.scene = scene;
const camera = new THREE.PerspectiveCamera(58, innerWidth / innerHeight, 0.08, 3200);
G.camera = camera;
installAir(); // before any material compiles
scene.fog = new THREE.FogExp2(0xe8c49a, 0.0017);
const hemi = new THREE.HemisphereLight(0xa9c8ea, 0x9a7646, 0.85); scene.add(hemi);
const sun = new THREE.DirectionalLight(0xffc27e, 5.4);
sun.shadow.camera.left = sun.shadow.camera.bottom = -58; sun.shadow.camera.right = sun.shadow.camera.top = 58;
sun.shadow.camera.near = 20; sun.shadow.camera.far = 420; sun.shadow.bias = -0.0004; sun.shadow.normalBias = 0.05; sun.shadow.radius = 2.2;
scene.add(sun, sun.target);
const pipeline = makePipeline(renderer, scene, camera); G.pipeline = pipeline;
let sky = null;
// the slider is the horizontal angle on a 16:9 screen; three wants the vertical one
const baseFov = () => 2 * Math.atan(Math.tan(G.settings.fov * Math.PI / 360) / (16 / 9)) * 180 / Math.PI;

let air = null;
let needsDraw = true, drawing = true; // drawing=false lets tests tick without rasterising
// No GPU behind WebGL (acceleration off, remote desktop, CI)? Don't make Auto find out the hard way.
const gpuName = (() => { const gl = renderer.getContext(), x = gl.getExtension('WEBGL_debug_renderer_info'); return String(gl.getParameter(x ? x.UNMASKED_RENDERER_WEBGL : gl.RENDERER)); })();
let autoLevel = /swiftshader|llvmpipe|softpipe|software|basic render/i.test(gpuName) ? 'low' : 'high', dpr = 1, quality = 'medium', grassMesh = null;
function applyQuality() {
  const q = G.settings.quality;
  const dev = Math.min(window.devicePixelRatio || 1, 2);
  quality = q === 'auto' ? autoLevel : q;
  dpr = quality === 'low' ? Math.min(dev, 0.75) : quality === 'medium' ? Math.min(dev, 1) : Math.min(dev, 1.5);
  renderer.setPixelRatio(dpr);
  const sh = quality !== 'low';
  renderer.shadowMap.enabled = sh; sun.castShadow = sh;
  if (grassMesh) grassMesh.visible = quality !== 'low';
  setFarMode(quality === 'low');
  // Low: simpler ground shading and plain texture filtering, the two biggest per-pixel costs
  const ground = scene.getObjectByName('ground'), an = quality === 'low' ? 1 : quality === 'medium' ? Math.min(4, aniso) : aniso;
  if (ground) { if (quality === 'low') ground.material.defines.LOW = 1; else delete ground.material.defines.LOW; if (quality === 'high' || quality === 'ultra') ground.material.defines.POM = 1; else delete ground.material.defines.POM; }
  for (const t of Object.values(G.tex || {})) if (t.anisotropy !== an) { t.anisotropy = an; t.needsUpdate = true; }
  const ms = quality === 'high' || quality === 'ultra' ? 4096 : 2048;
  if (sun.shadow.mapSize.x !== ms) { sun.shadow.mapSize.set(ms, ms); if (sun.shadow.map) { sun.shadow.map.dispose(); sun.shadow.map = null; } }
  scene.traverse((o) => { if (o.material) { const ms2 = Array.isArray(o.material) ? o.material : [o.material]; ms2.forEach((m) => { m.needsUpdate = true; }); } });
}
function resize() {
  renderer.setSize(innerWidth, innerHeight, false);
  pipeline.configure(quality, innerWidth, innerHeight);
  camera.aspect = innerWidth / innerHeight;
  camera.updateProjectionMatrix();
  needsDraw = true;
}
addEventListener('resize', resize);

// ------------------------------------------------------------------ assets
const loader = new THREE.TextureLoader();
const aniso = Math.min(8, renderer.capabilities.getMaxAnisotropy());
function loadTex(name, srgb = true) {
  return new Promise((res, rej) => loader.load(asset(`tex/${name}.webp`), (t) => {
    if (srgb) t.colorSpace = THREE.SRGBColorSpace; t.wrapS = t.wrapT = THREE.RepeatWrapping; t.anisotropy = aniso; res(t);
  }, undefined, () => rej(new Error(`texture ${name}`))));
}
async function loadAssets() {
  const names = ['plaster', 'tiles', 'cobble', 'grass', 'soil', 'sand', 'cliff', 'planks', 'blocks', 'sheet', 'bark', 'brick', 'leaves'], normals = ['plaster', 'tiles', 'cobble', 'soil', 'cliff', 'planks', 'blocks', 'sheet', 'brick', 'cloth'].map((n) => n + '_n').concat('detail');
  const tex = {}, jobs = [...names.map((n) => loadTex(n).then((t) => { tex[n] = t; })), ...normals.map((n) => loadTex(n, false).then((t) => { tex[n] = t; })), loadPack('kit'), loadPack('foliage'), loadPack('islander')]; let done = 0;
  await Promise.all(jobs.map((j) => j.then(() => { $('loadbar').style.width = `${Math.round(++done / jobs.length * 88)}%`; })));
  tex.leaves.wrapS = tex.leaves.wrapT = THREE.ClampToEdgeWrapping; L.tDetail.value = tex.detail; L.tCloth.value = tex.cloth_n; return tex;
}

function makeMats(tex) {
  // colour + packed normal (xy) and roughness (z)
  const pbr = (n, { wall = false, ...o } = {}, k = 1) => {
    const m = new THREE.MeshStandardMaterial({ map: tex[n], normalMap: tex[n + '_n'], normalScale: new THREE.Vector2(k, k), roughness: 1, ...o });
    m.onBeforeCompile = (sh) => { sh.fragmentShader = sh.fragmentShader.replace('#include <normal_fragment_maps>', THREE.ShaderChunk.normal_fragment_maps.replace('vec3 mapN = texture2D( normalMap, vNormalMapUv ).xyz * 2.0 - 1.0;', 'vec3 mapN = vec3(texture2D(normalMap, vNormalMapUv).xy * 2.0 - 1.0, 0.0); mapN.z = sqrt(max(0.05, 1.0 - dot(mapN.xy, mapN.xy)));')).replace('#include <roughnessmap_fragment>', 'float roughnessFactor = texture2D(normalMap, vNormalMapUv).b;');
      // weathering: mottled tone, grime near the ground, rain streaks, and plaster fallen off old brick
      sh.vertexShader = sh.vertexShader.replace('#include <common>', '#include <common>\nvarying vec3 vWp; varying vec3 vWn; attribute float base; varying float vBase;').replace('#include <begin_vertex>', '#include <begin_vertex>\nvWp = (modelMatrix * vec4(position, 1.0)).xyz; vWn = normal; vBase = base;');
      sh.fragmentShader = sh.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vWp; varying vec3 vWn; varying float vBase; ${wall ? 'uniform sampler2D tBrick, tBrickN; float bk; vec2 buv;' : ''}`)
        .replace('#include <color_fragment>', `#include <color_fragment>
          { vec2 q = vec2(vWp.x + vWp.z, vWp.y); float broad = texture2D(tDetail, q * 0.06).r, fine = texture2D(tDetail, q * 0.55).g; diffuseColor.rgb *= 0.80 + 0.26 * broad + 0.12 * fine;
          ${wall ? `float up = vWp.y - vBase, side = step(abs(vWn.y), 0.5); vec3 dmg = texture2D(tDetail, q * 0.085 + 0.37).rgb; float edge = dmg.r + (dmg.g - 0.5) * 0.10 + 0.10 * smoothstep(1.5, 0.0, up);
            bk = smoothstep(0.742, 0.752, edge) * side; buv = q * 0.52; vec3 bc = texture2D(tBrick, buv).rgb * (0.7 + 0.5 * broad); diffuseColor.rgb = mix(diffuseColor.rgb, bc, bk); diffuseColor.rgb *= 1.0 - 0.45 * smoothstep(0.70, 0.742, edge) * (1.0 - bk) * side;
            float run = texture2D(tDetail, vec2(q.x * 0.9, q.y * 0.05)).b; diffuseColor.rgb *= mix(vec3(1.0), vec3(0.66, 0.60, 0.50), side * smoothstep(0.55, 0.85, run) * 0.55); diffuseColor.rgb *= mix(vec3(0.60, 0.53, 0.42), vec3(1.0), clamp(smoothstep(-0.1, 0.9, up + (broad - 0.5) * 1.2) + 1.0 - side, 0.0, 1.0));` : ''} }`);
      if (wall) { sh.uniforms.tBrick = { value: tex.brick }; sh.uniforms.tBrickN = { value: tex.brick_n }; sh.fragmentShader = sh.fragmentShader.replace('mapN.xy *= normalScale;', 'mapN.xy *= normalScale; { vec2 b2 = texture2D(tBrickN, buv).xy * 2.0 - 1.0; mapN = mix(mapN, vec3(b2 * 1.3, 0.8), bk); }'); }
      lit(sh); };
    m.customProgramCacheKey = () => 'pbr' + wall; return m;
  };
  const V = { vertexColors: true };
  return {
    plaster: pbr('plaster', { ...V, wall: true }, 0.7), tiles: pbr('tiles', V, 1.1), cobble: pbr('cobble', V), blocks: pbr('plaster', { ...V, color: 0xe9d9ba }, 0.35), dark: new THREE.MeshStandardMaterial({ color: 0x15110d, roughness: 0.4 }),
    trunk: kitMaterial(), kitPaint: kitMaterial(0xffffff), isle: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 1 }),
    leaf_pine: leafMaterial(tex.leaves, 0x2c3f1a, 0x6f8234, 0.10), leaf_cypress: leafMaterial(tex.leaves, 0x1c2f1a, 0x4a6230, 0.16), leaf_olive: leafMaterial(tex.leaves, 0x4e5a3c, 0xa3ab80, 0.09), leaf_shrub: leafMaterial(tex.leaves, 0x33491f, 0x7d9148, 0.05), leaf_vine: leafMaterial(tex.leaves, 0x2f4a1e, 0x6d8a3c, 0.03),
    build_wood: pbr('planks'), build_stone: pbr('blocks'), build_metal: pbr('sheet', { metalness: 0.35 }),
  };
}

// ------------------------------------------------------------------ input
// Raw (unaccelerated) mouse input where supported — big win for Magic Mouse /
// trackpads whose OS acceleration makes aim inconsistent.
function lockPointer() {
  const opts = G.settings.rawInput !== false ? { unadjustedMovement: true } : undefined;
  try {
    const r = canvas.requestPointerLock?.(opts);
    if (r && r.catch) r.catch(() => { try { const r2 = canvas.requestPointerLock?.(); if (r2 && r2.catch) r2.catch(() => {}); } catch (e) { /* ignore */ } });
  } catch (e) { /* not allowed here */ }
}
const keys = new Set();
const mouse = { l: false, r: false, dx: 0, dy: 0, lPressed: false, wheel: 0, ctrlAim: false };
let locked = false;
addEventListener('keydown', (e) => {
  if (e.repeat || e.metaKey) return; // ⌘ shortcuts swallow keyup and would leave keys stuck down
  if (e.code === 'Space' && !keys.has('Space')) jumpT = PLAYER.jumpBuffer;
  keys.add(e.code);
  onKey(e.code);
  if (['Space', 'Tab', 'KeyQ', 'Slash', 'Quote'].includes(e.code) && ['play', 'bus'].includes(G.phase)) e.preventDefault();
});
addEventListener('keyup', (e) => keys.delete(e.code));
addEventListener('blur', () => { keys.clear(); mouse.l = mouse.r = false; });
function setAim(down) {
  if (G.settings.aimToggle) { if (down) mouse.r = !mouse.r; }
  else mouse.r = down;
}
canvas.addEventListener('mousedown', (e) => {
  if (G.phase === 'menu' || G.phase === 'end') return;
  if (!locked) { lockPointer(); return; }
  // Magic Mouse without "Secondary click" enabled: Ctrl+click acts as right click
  if (e.button === 0 && e.ctrlKey) { mouse.ctrlAim = true; setAim(true); return; }
  if (e.button === 0) { mouse.l = true; mouse.lPressed = true; clickT = 0.16; }
  if (e.button === 2) setAim(true);
});
addEventListener('mouseup', (e) => {
  if (e.button === 0 && mouse.ctrlAim) { mouse.ctrlAim = false; if (!G.settings.aimToggle) mouse.r = false; return; }
  if (e.button === 0) mouse.l = false;
  if (e.button === 2 && !G.settings.aimToggle) mouse.r = false;
});
addEventListener('contextmenu', (e) => e.preventDefault());
addEventListener('mousemove', (e) => { if (locked) { mouse.dx += e.movementX; mouse.dy += e.movementY; } });
// Wheel: Magic Mouse / trackpads send a stream of tiny momentum deltas, notched
// wheels send one big delta per click. Accumulate and switch at most one slot per
// "notch" with a short cooldown so one swipe = one slot, not ten.
const wheelState = { acc: 0, lastEvt: 0, lastStep: 0, spent: false };
addEventListener('wheel', (e) => {
  if (!locked) return;
  const now = e.timeStamp; // when it happened, not when a busy frame got round to it
  let d = e.deltaMode === 1 ? e.deltaY * 40 : e.deltaMode === 2 ? e.deltaY * 400 : e.deltaY;
  if (G.settings.invertScroll) d = -d;
  // line/page deltas (Firefox wheels) or big pixel jumps (Chrome/Windows wheels) = a physical notch
  const notch = e.deltaMode !== 0 || Math.abs(d) >= 100;
  if (notch) {
    // classic wheel: every click is a step
    if (now - wheelState.lastStep > 40) { mouse.wheel += Math.sign(d); wheelState.lastStep = now; }
    return;
  }
  // touch surface: a gesture (incl. its momentum tail) is a run of events with <160 ms gaps.
  if (now - wheelState.lastEvt > 160) { wheelState.acc = 0; wheelState.spent = false; }
  wheelState.lastEvt = now;
  if (wheelState.spent) return; // one slot per swipe
  wheelState.acc += d;
  if (Math.abs(wheelState.acc) >= 45) { mouse.wheel += Math.sign(wheelState.acc); wheelState.spent = true; wheelState.lastStep = now; }
}, { passive: true });
document.addEventListener('pointerlockchange', () => {
  locked = document.pointerLockElement === canvas;
  view.needClick = false;
  if (!locked && (G.phase === 'play' || G.phase === 'bus')) pause(true);
});

// ------------------------------------------------------------------ player view state
const view = { building: null, prompt: null, progress: null, spread: 0, scoped: false, inStorm: false, camYaw: 0, hideCross: false };
const cam = { yaw: 0, pitch: -0.1, dist: 4, fov: 58, shake: 0, side: 0.6, up: 0.2 };
let jumpT = 0, coyoteT = 0, clickT = 0, recoilP = 0, eyeY = 0, humT = 0;
let bloom = 0, lastPlaced = '', mapOpen = false, buildCd = 0, stepAcc = 0, lastKillT = -99, combo = 0;

function onKey(code) {
  if (G.phase !== 'play' && G.phase !== 'bus') return;
  const p = G.player;
  if (code === 'KeyM' || code === 'Tab') { mapOpen = !mapOpen; showBigMap(mapOpen); return; }
  if (!p.alive) return;
  if (code === 'Space' && G.phase === 'bus' && p.mode === 'bus') { jumpFromBus(p); return; }
  if (code.startsWith('Digit')) {
    const n = +code.slice(5);
    if (n >= 1 && n <= 6) { view.building = null; p.equip(n === 1 ? -1 : n - 2); sfx.click(); }
  }
  if (code === 'KeyQ') toggleBuild('wall');
  if (code === 'KeyF') toggleBuild('floor');
  if (code === 'KeyV') toggleBuild('ramp');
  if (code === 'KeyC') startSlide(p);
  if (code === 'KeyG') { p.matSel = (p.matSel + 1) % 3; sfx.click(); }
  if (code === 'KeyR') { if (p.startReload()) sfx.reload(); }
  if (code === 'KeyE') interact(p);
  if (code === 'KeyB' && p.mode === 'ground') { p.emote = !p.emote; if (p.emote) { view.building = null; sfx.emote(); } }
}
function startSlide(p) {
  if (p.mode !== 'ground' || p.slideT > 0 || p.mantle) return;
  const v = Math.hypot(p.vel.x, p.vel.z); if (v < 6.6 || !p.onGround) return;
  p.slideT = 0.8; p.healT = 0; slideDir.set(p.vel.x / v, 0, p.vel.z / v); sfx.slide(); landingPuff(p.pos);
}
// pull up onto a ledge in front of us that's too high to jump cleanly
function tryMantle(p) {
  const x = p.pos.x + Math.sin(cam.yaw) * 0.85, z = p.pos.z + Math.cos(cam.yaw) * 0.85, y = groundHeight(x, z, p.pos.y, 0.2, 2.25), h = y - p.pos.y;
  if (h < 0.75 || h > 2.25 || queryBox(x - 0.4, z - 0.4, x + 0.4, z + 0.4).some((c) => !c.noBlock && !c.ramp && c.maxY > y + 0.1 && c.minY < y + 1.75)) return false;
  p.mantle = { from: p.pos.clone(), to: new THREE.Vector3(x, y, z), t: 0, d: 0.24 + h * 0.1 }; p.vel.set(0, 0, 0); jumpT = 0; sfx.mantle(); return true;
}
function toggleBuild(piece) {
  if (G.player.mode !== 'ground') return;
  view.building = view.building === piece ? null : piece;
  lastPlaced = '';
  sfx.click();
}

const needsKey = (l) => l.settled && (l.item.kind === 'weapon' || l.item.kind === 'heal'); // ammo and mats are collected by walking
function interact(p) {
  const c = nearestChest(p.pos, 2.8);
  if (c) {
    openChest(c, p);
    if (c.kind === 'llama') { sfx.llama(); xp('Golden goat', 50); }
    else if (c.kind === 'drop') { sfx.chest(); xp('Supply Drop', 30); }
    else { sfx.chest(); xp('Chest', 10); }
    return;
  }
  const l = nearestLoot(p.pos, 2.6, needsKey);
  if (!l) return;
  pickup(p, l);
}
function pickup(p, l) {
  const it = l.item, before = it.count;
  if (p.give(it)) { removeLoot(l); sfx.pickup(); if (p.active < 0 && it.kind === 'weapon' && !view.building) { const i = p.slots.findIndex((s) => s && s.type === it.type && s.rarity === it.rarity); if (i >= 0) p.equip(i); } return; }
  if (it.kind === 'heal' && it.count < before) { sfx.pickup(); return; } // topped up a stack; the rest stays on the ground
  // full: swap with the active slot (or slot 0 if holding pickaxe)
  const idx = p.active >= 0 ? p.active : 0;
  const old = p.slots[idx];
  p.slots[idx] = { ...it };
  removeLoot(l);
  if (old) spawnLoot(old, p.pos.x, p.pos.y + 0.5, p.pos.z, true);
  p.equip(-2); p.equip(idx);
  sfx.pickup();
}

function jumpFromBus(p) {
  p.mode = 'sky';
  const b = G.bus;
  busPos(b, b.t, p.pos); p.pos.y -= 4;
  p.vel.set(Math.sin(b.yaw) * 10, 0, Math.cos(b.yaw) * 10);
  p.noGravity = true;
  G.phase = 'play';
  centerMsg('Dive! Look down to fall faster', 2.5);
}

// ------------------------------------------------------------------ player update
const slideDir = new THREE.Vector3(), fwd = new THREE.Vector3(), rightV = new THREE.Vector3(), tmp = new THREE.Vector3(), tmp2 = new THREE.Vector3();
const camFwd = new THREE.Vector3(), pivot = new THREE.Vector3(), muzzle = new THREE.Vector3();

function updatePlayer(dt) {
  const p = G.player;
  const sens = 0.0022 * G.settings.sens * (mouse.r && p.weapon && !p.weapon.melee ? p.weapon.zoom ** 0.6 : 1);
  cam.yaw -= mouse.dx * sens; cam.pitch -= mouse.dy * sens;
  mouse.dx = mouse.dy = 0;
  jumpT -= dt; clickT -= dt;
  // the kick from firing settles back once you let go
  if (recoilP > 0 && !mouse.l) { const r = Math.min(recoilP, recoilP * dt * 9 + dt * 0.01); recoilP -= r; cam.pitch -= r * 0.6; }
  cam.pitch = Math.max(-1.45, Math.min(1.45, cam.pitch));
  if (mouse.wheel && p.alive && p.mode === 'ground') {
    if (view.building) {
      // in build mode the wheel cycles pieces instead of leaving build mode
      const pieces = ['wall', 'floor', 'ramp'];
      view.building = pieces[(pieces.indexOf(view.building) + (mouse.wheel > 0 ? 1 : 2)) % 3];
      lastPlaced = '';
    } else {
      const order = [-1, 0, 1, 2, 3, 4];
      let i = order.indexOf(p.active);
      i = (i + (mouse.wheel > 0 ? 1 : -1) + 6) % 6;
      p.equip(order[i]);
    }
    sfx.click();
  }
  mouse.wheel = 0;
  view.prompt = null; view.progress = null;
  if (!p.alive) return;
  p.tickTimers(dt);

  fwd.set(Math.sin(cam.yaw), 0, Math.cos(cam.yaw));
  rightV.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
  const ix = (keys.has('KeyD') ? 1 : 0) - (keys.has('KeyA') ? 1 : 0);
  const iz = (keys.has('KeyW') ? 1 : 0) - (keys.has('KeyS') ? 1 : 0);
  tmp.set(0, 0, 0).addScaledVector(fwd, iz).addScaledVector(rightV, ix);
  if (tmp.lengthSq() > 0) tmp.normalize();

  if (p.mode === 'bus') {
    busPos(G.bus, G.bus.t, p.pos);
    p.yaw = cam.yaw;
    return;
  }
  if (p.mode === 'sky' || p.mode === 'glide') {
    const gy = terrainHeight(p.pos.x, p.pos.z);
    const above = p.pos.y - gy;
    if (p.mode === 'sky' && (above < 34 || (keys.has('Space') && above < 100 && p.skyT > 0.6))) { p.mode = 'glide'; sfx.glider(); }
    p.skyT = (p.skyT || 0) + dt;
    if (p.mode === 'sky') contrail(tmp2.set(p.pos.x, p.pos.y + 1, p.pos.z));
    const hs = p.mode === 'sky' ? 20 : 15;
    p.vel.x += (tmp.x * hs - p.vel.x) * Math.min(1, dt * 2.5);
    p.vel.z += (tmp.z * hs - p.vel.z) * Math.min(1, dt * 2.5);
    const vy = p.mode === 'sky' ? -(30 + Math.max(0, -cam.pitch) * 22) : -7.5;
    p.vel.y += (vy - p.vel.y) * Math.min(1, dt * 3);
    p.noGravity = true;
    p.yaw = cam.yaw; p.pitch = 0;
    moveActor(p, dt, PLAYER.radius, PLAYER.height);
    if (p.onGround) { p.mode = 'ground'; p.noGravity = false; p.vel.set(0, 0, 0); landingPuff(p.pos); sfx.land(); cam.shake = 0.35; xp('Landed', 10); centerMsg('Find a weapon! <kbd>E</kbd> to pick up', 3); }
    return;
  }

  // ---- ground
  if (p.mantle) {
    const m = p.mantle; m.t += dt; const k = Math.min(1, m.t / m.d), a = Math.min(1, k * 1.5), b = Math.max(0, (k - 0.35) / 0.65);
    p.pos.set(m.from.x + (m.to.x - m.from.x) * b, m.from.y + (m.to.y - m.from.y) * (1 - (1 - a) ** 2), m.from.z + (m.to.z - m.from.z) * b); p.yaw = cam.yaw; p.pitch = cam.pitch;
    if (k >= 1) { p.mantle = null; p.vel.copy(fwd).multiplyScalar(iz > 0 ? 5 : 0); p.onGround = true; } return;
  }
  const ads = mouse.r && !view.building && p.weapon && !p.weapon.melee && p.reloadT <= 0;
  const sprint = (keys.has('ShiftLeft') || keys.has('ShiftRight')) && iz > 0 && !ads && p.healT <= 0;
  p.crouch = keys.has('KeyC') && p.slideT <= 0 && !view.building;
  let speed = p.crouch ? PLAYER.crouch : sprint ? PLAYER.sprint : PLAYER.walk;
  if (ads) speed *= PLAYER.adsMul;
  if (p.healT > 0) speed *= 0.45;
  const accel = p.onGround ? 14 : 2.4;
  if (p.slideT > 0) {
    p.slideT -= dt; const n = p.onGround ? 1 : 0.4; slideDir.addScaledVector(tmp, dt * 1.6 * n).normalize(); speed = PLAYER.slide * (0.45 + 0.55 * Math.max(0, p.slideT / 0.8)); tmp.copy(slideDir);
    // downhill keeps you going
    const drop = terrainHeight(p.pos.x, p.pos.z) - terrainHeight(p.pos.x + slideDir.x, p.pos.z + slideDir.z); if (drop > 0.12 && keys.has('KeyC')) p.slideT = Math.min(0.8, p.slideT + dt * (0.6 + drop * 2)); if (p.slideT <= 0 || speed < 4) p.slideT = 0;
  }
  p.vel.x += (tmp.x * speed - p.vel.x) * Math.min(1, dt * accel);
  p.vel.z += (tmp.z * speed - p.vel.z) * Math.min(1, dt * accel);
  view.sprinting = sprint;
  // forgiving jumps: a press just before landing or just after leaving a ledge still counts
  coyoteT = p.onGround ? PLAYER.coyote : coyoteT - dt;
  if ((keys.has('Space') || jumpT > 0) && coyoteT > 0 && p.vel.y <= 0.01) { if (!(iz > 0 && tryMantle(p))) { p.vel.y = PLAYER.jump; p.onGround = false; p.slideT = 0; jumpT = coyoteT = 0; sfx.jump(); } }
  else if (!p.onGround && iz > 0 && keys.has('Space') && p.bumped && p.vel.y < 4) tryMantle(p); // grab the ledge mid-jump
  if (p.mantle) return;
  p.bumped = false;
  if (p.pos.y < 0.3) { const k = Math.exp(-5 * dt); p.vel.x *= k; p.vel.z *= k; } // wading
  // any action cancels an emote
  if (p.emote && (ix || iz || mouse.l || keys.has('Space') || mouse.r)) p.emote = false;
  const wasAir = !p.onGround;
  p.landSpeed = 0;
  moveActor(p, dt, PLAYER.radius, PLAYER.height - (p.slideT > 0 || p.crouch ? 0.45 : 0));
  if (wasAir && p.onGround && p.landSpeed > 11) { landingPuff(p.pos); sfx.land(); cam.shake = Math.min(0.5, cam.shake + p.landSpeed * 0.02); }
  if (!p.emote) { p.yaw = cam.yaw; p.pitch = cam.pitch; }
  // footsteps
  const hs = Math.hypot(p.vel.x, p.vel.z);
  if (p.onGround && hs > 1 && p.slideT <= 0 && !p.crouch) { stepAcc += hs * dt; if (stepAcc > 2.3) { stepAcc = 0; sfx.step(); } }

  // auto pickup ammo/mats
  for (const l of G.loot) {
    if (!l.settled || (l.item.kind !== 'ammo' && l.item.kind !== 'mat')) continue;
    const dx = l.x - p.pos.x, dz = l.z - p.pos.z, dy = l.y - p.pos.y;
    if (dx * dx + dz * dz < 4 && Math.abs(dy) < 1.5) { p.give(l.item); removeLoot(l); sfx.pickup(); break; }
  }

  // chests hum when you're close
  if ((humT -= dt) <= 0) {
    humT = 0.9;
    const c = nearestChest(p.pos, 13);
    if (c) sfx.chestHum(1 - c.mesh.position.distanceTo(p.pos) / 16, panOf(c.mesh.position));
  }

  // prompts
  const ch = nearestChest(p.pos, 2.8);
  if (ch) view.prompt = ch.kind === 'llama' ? { html: '<kbd>E</kbd>Break the golden goat', color: '#e0b04a' } : ch.kind === 'drop' ? { html: '<kbd>E</kbd>Open supply drop', color: '#5fc6cf' } : { html: '<kbd>E</kbd>Open chest', color: '#e0b04a' };
  else {
    const l = nearestLoot(p.pos, 2.6, needsKey);
    if (l) view.prompt = lootPrompt(l);
  }

  // ---- build mode
  if (view.building) {
    const pl = computePlacement(p, view.building, cam.pitch);
    const ok = canPlace(p, pl);
    showGhost(pl, ok);
    const k = `${pl.type}${pl.cx},${pl.cz},${pl.y.toFixed(1)},${pl.dir}`;
    buildCd -= dt;
    if (mouse.l && ok && k !== lastPlaced && buildCd <= 0) { placeBuild(p, pl); lastPlaced = k; buildCd = 0.12; }
    if (!mouse.l) lastPlaced = '';
    view.spread = 0;
    return;
  }
  showGhost(null);

  // ---- weapons / heals
  const it = p.item, w = p.weapon;
  if (it.kind === 'heal') {
    if (mouse.lPressed && p.healT <= 0) { if (p.startHeal()) sfx.heal(); }
    if (p.healT > 0) { const tot = HEALS[it.type].time; view.progress = { k: 1 - p.healT / tot, label: `Using ${HEALS[it.type].name}` }; }
  } else if (w) {
    if (p.reloadT > 0) view.progress = { k: 1 - p.reloadT / w.reload, label: 'Reloading' };
    // remember a click made slightly too early (pump, bolt, weapon swap)
    const want = w.auto ? mouse.l : mouse.lPressed || clickT > 0;
    if (want && p.fireCd <= 0 && p.reloadT <= 0 && p.equipT <= 0) {
      if (!w.melee && it.mag <= 0) { if (!p.startReload()) { if (mouse.lPressed) sfx.click(); } else sfx.reload(); }
      else {
        clickT = 0;
        p.fireCd = w.rate + (p.fireCd > -dt ? p.fireCd : 0); // carry the remainder: same fire rate at 30 and 144 fps
        camFwd.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
        const moveK = Math.hypot(p.vel.x, p.vel.z) / PLAYER.sprint;
        let spread = (ads ? w.adsSpread : w.spread) * (p.crouch ? 0.7 : 1) * (1 + moveK * 0.8) * (p.onGround ? 1 : 1.8) + bloom;
        if (w.scope && !scopedNow()) spread = w.spread * 1.5;
        // start the aim ray level with the player so nothing behind them blocks it
        const o = camera.position;
        const chest = p.chest;
        const skip = Math.max(0, tmp.subVectors(chest, o).dot(camFwd));
        tmp2.copy(o).addScaledVector(camFwd, skip);
        p.muzzlePos(muzzle);
        if (w.melee) {
          // swing from the body toward whatever the crosshair is on (camera ray is offset by the shoulder)
          const hit = rayWorld(tmp2.x, tmp2.y, tmp2.z, camFwd.x, camFwd.y, camFwd.z, 4);
          const aim = tmp.copy(tmp2).addScaledVector(camFwd, hit ? hit.t + 0.15 : 2.5) /* a little past the surface, or a swing level with a flat top just skims it */;
          const swingDir = aim.sub(chest).normalize();
          fireWeapon(p, chest.clone(), swingDir, muzzle, 0);
        } else fireWeapon(p, tmp2, camFwd, muzzle, spread, p.eye);
        if (!w.melee) {
          bloom = Math.min(w.spread * 1.6, bloom + w.spread * 0.18);
          const kick = w.recoil * (ads ? 0.6 : 1) * (0.8 + Math.random() * 0.4);
          cam.pitch += kick; recoilP = Math.min(0.12, recoilP + kick);
          cam.yaw += (Math.random() - 0.5) * w.recoil * 0.6;
          cam.shake = Math.min(0.4, cam.shake + w.recoil * 6);
          if (it.mag <= 0 && p.ammo[w.ammo] > 0) setTimeout(() => { if (p.item === it && it.mag <= 0) p.startReload(); }, 250);
        }
      }
    }
  }
  bloom = Math.max(0, bloom - dt * (w ? w.spread * 2.5 : 0.1));
  const moveK = Math.hypot(p.vel.x, p.vel.z) / PLAYER.sprint;
  view.spread = w && !w.melee ? (ads ? w.adsSpread : w.spread) * (1 + moveK * 0.8) * (p.onGround ? 1 : 1.8) + bloom : 0;
}

// -1..1 stereo position of a world point
function panOf(v) {
  const dx = v.x - camera.position.x, dz = v.z - camera.position.z, d = Math.hypot(dx, dz) || 1;
  return (-Math.cos(cam.yaw) * dx + Math.sin(cam.yaw) * dz) / d * 0.8;
}

function scopedNow() {
  const p = G.player, w = p.weapon;
  return !!(w && w.scope && mouse.r && !view.building && p.mode === 'ground' && p.reloadT <= 0 && cam.fov < baseFov() * 0.5);
}

// ------------------------------------------------------------------ camera
function updateCamera(dt) {
  const p = G.player;
  let dist = 2.9, side = 0.62, up = 0.22, targetFov = baseFov();
  const w = p.weapon;
  if (p.mode === 'bus') { dist = 26; side = 0; up = 7; }
  else if (p.mode === 'sky' || p.mode === 'glide') { dist = 5.6; side = 0; up = 0.9; }
  else if (!p.alive) { dist = 7; side = 0; up = 1.5; }
  else if (G.won && G.phase === 'end') {
    // victory: slow orbit around the dancing champion
    dist = 5.5; side = 0; up = 0.4; cam.yaw += dt * 0.45; cam.pitch += (-0.12 - cam.pitch) * Math.min(1, dt * 2);
    p.yaw = cam.yaw + Math.PI;
  }
  else if (p.emote) { dist = 5; side = 0; up = 0.3; }
  else if (mouse.r && w && !w.melee && !view.building && p.reloadT <= 0) { dist = w.scope ? 0.4 : 1.45; side = w.scope ? 0 : 0.7; up = w.scope ? 0.25 : 0.12; targetFov = baseFov() * w.zoom; }
  if (view.sprinting && p.mode === 'ground' && p.alive && Math.hypot(p.vel.x, p.vel.z) > PLAYER.walk) targetFov += 5; if (p.slideT > 0) targetFov += 7;
  const ck = 1 - Math.exp(-11 * dt); cam.dist += (dist - cam.dist) * ck; cam.side += (side - cam.side) * ck; cam.up += (up - cam.up) * ck;
  const bobK = p.mode === 'ground' && p.onGround && p.alive ? Math.min(1, Math.hypot(p.vel.x, p.vel.z) / 8) : 0, bph = p.ch.g.ph * Math.PI * 2;
  cam.fov += (targetFov - cam.fov) * Math.min(1, dt * 14);
  if (Math.abs(camera.fov - cam.fov) > 0.01) { camera.fov = cam.fov; camera.updateProjectionMatrix(); }

  // glide over steps and kerbs instead of snapping the view up them
  if (p.mode !== 'ground' || Math.abs(p.pos.y - eyeY) > 1.2 || !p.onGround) eyeY = p.pos.y;
  else eyeY += (p.pos.y - eyeY) * Math.min(1, dt * 18);
  pivot.set(p.pos.x, eyeY + (p.mode === 'bus' ? 2 : 1.5 - p.duck * 0.85) + Math.cos(bph * 2) * 0.022 * bobK, p.pos.z);
  camFwd.set(Math.sin(cam.yaw) * Math.cos(cam.pitch), Math.sin(cam.pitch), Math.cos(cam.yaw) * Math.cos(cam.pitch));
  rightV.set(-Math.cos(cam.yaw), 0, Math.sin(cam.yaw));
  // shoulder point, then pull back along view — both collision checked
  tmp.copy(pivot).addScaledVector(rightV, cam.side + Math.sin(bph) * 0.018 * bobK); tmp.y += cam.up;
  tmp2.subVectors(tmp, pivot); let len = tmp2.length();
  if (len > 0.01) {
    tmp2.divideScalar(len);
    const h = rayWorld(pivot.x, pivot.y, pivot.z, tmp2.x, tmp2.y, tmp2.z, len + 0.2);
    if (h) tmp.copy(pivot).addScaledVector(tmp2, Math.max(0, h.t - 0.2));
  }
  const back = cam.dist;
  const h2 = rayWorld(tmp.x, tmp.y, tmp.z, -camFwd.x, -camFwd.y, -camFwd.z, back + 0.3);
  const d = h2 ? Math.max(0.2, h2.t - 0.25) : back;
  camera.position.copy(tmp).addScaledVector(camFwd, -d);
  const gy = terrainHeight(camera.position.x, camera.position.z) + 0.3;
  if (camera.position.y < gy) camera.position.y = gy;
  if (cam.shake > 0) {
    cam.shake = Math.max(0, cam.shake - dt * 2);
    camera.position.x += (Math.random() - 0.5) * cam.shake * 0.15;
    camera.position.y += (Math.random() - 0.5) * cam.shake * 0.15;
  }
  tmp.copy(camera.position).add(camFwd);
  camera.lookAt(tmp); camera.rotateZ((p.slideT > 0 ? 0.035 : 0) + Math.sin(bph) * 0.0022 * bobK);
  view.camYaw = cam.yaw;
  view.scoped = scopedNow();
  // hide our own model if the camera is inside it
  p.ch.root.visible = p.alive && p.mode !== 'bus' && !view.scoped && d > 0.6;

  aimSun(p.pos.x + Math.sin(cam.yaw) * 26, p.pos.y, p.pos.z + Math.cos(cam.yaw) * 26);
}
// keep the shadow map over what's in view, snapped to its texels so edges don't crawl
const sunR = new THREE.Vector3(), sunU = new THREE.Vector3();
function aimSun(x, y, z) {
  sunR.crossVectors(THREE.Object3D.DEFAULT_UP, SUN).normalize(); sunU.crossVectors(SUN, sunR); const px = 116 / sun.shadow.mapSize.x; tmp.set(x, y, z);
  const a = Math.round(tmp.dot(sunR) / px) * px, b = Math.round(tmp.dot(sunU) / px) * px, c = tmp.dot(SUN); sun.target.position.set(0, 0, 0).addScaledVector(sunR, a).addScaledVector(sunU, b).addScaledVector(SUN, c); sun.position.copy(sun.target.position).addScaledVector(SUN, 200);
}

// ------------------------------------------------------------------ match flow
let bots = [];
let busMesh = null;
let stormTick = 0, endTimer = 0;

function startMatch() {
  initAudio();
  const diff = $('difficulty').value;
  G.settings.difficulty = diff; saveSettings();
  clearLoot(); clearBuilds(); clearFx(); clearFeed();
  restoreNodes(G.world);
  seedChests(); seedFloorLoot(); seedLlamas(3);
  clearTimeout(endTimer); jumpT = clickT = recoilP = 0; mouse.l = mouse.r = false; pauseAudio(false);
  G.stats.damage = 0; G.stats.xp = 0; G.won = false; combo = 0; lastKillT = -99;
  const xf = $('xpfeed'); if (xf) xf.innerHTML = '';
  G.storm = newStorm();
  G.bus = newBusPath();
  G.time = 0; G.alive = BOT_COUNT + 1;
  G.player.reset();
  G.player.mode = 'bus';
  bots.forEach((b) => b.resetBot(diff));
  for (const a of G.actors) busPos(G.bus, 0, a.pos);
  cam.yaw = G.bus.yaw; cam.pitch = -0.25;
  busMesh.visible = true;
  view.building = null; mapOpen = false; showBigMap(false);
  G.phase = 'bus';
  document.body.classList.add('playing'); $('menu').classList.add('hidden'); $('end').classList.add('hidden'); $('pause').classList.add('hidden');
  showHud(true);
  lockPointer();
  centerMsg('Pick your landing', 3);
  feed('Match started — 30 players');
}

function pause(on) {
  if (on) {
    if (G.phase === 'paused') return;
    G.prevPhase = G.phase; G.phase = 'paused';
    $('pause-settings').append($('settings')); $('pause').classList.remove('hidden');
  } else {
    G.phase = G.prevPhase || 'play'; $('pause').classList.add('hidden'); lockPointer();
    // Chrome refuses to re-lock within ~1 s of Esc: tell the player to click instead of leaving them stuck
    setTimeout(() => { view.needClick = !locked && (G.phase === 'play' || G.phase === 'bus'); }, 250);
  }
  pauseAudio(on);
}

function endMatch(win, killer) {
  const p = G.player;
  G.phase = 'end';
  mouse.l = mouse.r = false; view.building = null; showGhost(null); if (mapOpen) showBigMap(mapOpen = false);
  if (document.pointerLockElement) document.exitPointerLock();
  const place = win ? 1 : G.alive + 1;
  if (win) { G.won = true; p.emote = true; p.vel.set(0, 0, 0); xp('Victory', 300); centerMsg('<span class="win">Last one standing</span>', 3.5); }
  else if (place <= 10) xp('Top 10', 60);
  $('end').classList.toggle('win', win);
  $('end-place').textContent = '#' + place;
  $('end-title').textContent = win ? 'Last one standing' : place <= 5 ? 'So close' : 'Eliminated';
  $('end-sub').textContent = win ? 'You outlasted everyone on the island.' : killer ? `Eliminated by ${killer.name}${WEAPONS[p.killedWith] ? ` with ${WEAPONS[p.killedWith].name}` : ''} — they had ${Math.ceil(killer.health + killer.shield)} HP left` : 'The storm got you.';
  $('end-stats').innerHTML = `<div><b>${p.kills}</b>Elims</div><div><b>${Math.round(G.stats.damage)}</b>Damage</div><div><b>${fmt(G.time)}</b>Survived</div><div class="xp"><b>${G.stats.xp}</b>XP earned</div>`;
  if (win) sfx.victory();
  career.matches++; career.elims += p.kills; if (win) career.wins++;
  career.best = career.best ? Math.min(career.best, place) : place;
  try { localStorage.setItem('osr-career', JSON.stringify(career)); } catch (e) { /* private mode */ }
  // let the victory dance play before the results card
  endTimer = setTimeout(() => { if (G.phase === 'end') $('end').classList.remove('hidden'); }, win ? 4200 : 1600);
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

G.onElim = (victim, attacker, opts) => {
  G.alive--;
  victim.place = G.alive + 1;
  dropInventory(victim);
  const how = opts && opts.storm ? `${victim.isPlayer ? 'were' : 'was'} lost in the storm` : attacker ? `eliminated by <b>${attacker.name}</b>` : 'fell';
  const isYou = victim.isPlayer || (attacker && attacker.isPlayer);
  const icon = attacker && WEAPONS[opts && opts.weapon] ? `<img src="${iconUrl(opts.weapon)}" alt="">` : '';
  feed(attacker && icon ? `<b>${attacker.name}</b>${icon}${victim.name}${opts.head ? ' <i>headshot</i>' : ''}` : `${victim.name} ${how}`, isYou);
  if (attacker && attacker.isPlayer && !victim.isPlayer) {
    combo = G.time - lastKillT < 6 ? combo + 1 : 1; lastKillT = G.time;
    elimMsg(victim.name + (combo > 1 ? ` <span class="combo">${['', '', 'DOUBLE', 'TRIPLE', 'QUAD'][combo] || combo + '×'} ELIM!</span>` : ''));
    sfx.elim(); xp('Elimination', 50); if (opts && opts.head) xp('Headshot', 25); if (combo > 1) xp('Elim streak', 25 * combo);
  }
  if (attacker && !attacker.isPlayer && attacker.alive && !attacker.target?.alive && Math.random() < 0.4) attacker.emoteT = 1.8;
  if (victim.isPlayer) { endMatch(false, attacker && attacker !== victim ? attacker : null); return; }
  if (G.alive <= 1 && G.player.alive) endMatch(true);
};
G.onHitConfirm = (pos, dmg, head, shield) => {
  damageNumber(pos, dmg, head, shield);
  hitMarker(head);
  head ? sfx.head() : shield ? sfx.shieldHit() : sfx.hit();
  G.stats.damage += dmg;
};
G.onHarvest = (mat, n, at) => damageNumber(at, `+${n}`, false, false, 'mat');
G.onShot = hearShot;
G.onBotStep = (b) => {
  const d = b.pos.distanceTo(G.player.pos);
  if (d < 20 && G.player.mode === 'ground') sfx.stepNear(1 - d / 20, panOf(b.pos));
};
G.onBodyGone = (a) => { if (a.pos.distanceTo(G.player.pos) < 150) bodyGoneFx(a); };
G.onShieldBreak = (victim, shooter) => {
  if (victim.pos.distanceTo(G.player.pos) > 120) return;
  shieldBreakFx(victim.chest.clone());
  if (shooter.isPlayer || victim.isPlayer) sfx.shieldBreak();
};
G.onStormEvent = (e) => {
  if (e === 'shrink') { centerMsg('The storm is closing in', 3); sfx.storm(); }
  else {
    if (G.player.alive) xp('Storm survived', 20);
    if (G.storm.phase === 1 || G.storm.phase === 3) { spawnSupplyDrop(); centerMsg('Supply drop inbound. Follow the light', 3.5); }
    else centerMsg('Storm eye formed — get to the safe zone', 3);
  }
};

function updateMatch(dt) {
  G.time += dt;
  const p = G.player;
  // bus
  if (busMesh.visible) {
    const b = G.bus;
    b.t += dt;
    busPos(b, b.t, busMesh.position);
    busMesh.rotation.set(0, b.yaw, Math.sin(b.t * 0.7) * 0.025); busMesh.userData.props.forEach((q, i) => { q.rotation.z = b.t * (i ? 41 : 39); });
    const k = b.t / b.dur;
    for (const bot of bots) {
      if (bot.mode === 'bus') {
        busPos(b, b.t, bot.pos);
        if (k >= bot.dropT) { bot.mode = 'sky'; bot.pos.y -= 4; bot.vel.set(Math.sin(b.yaw) * 10, 0, Math.cos(b.yaw) * 10); }
      }
    }
    if (k >= 1) {
      if (p.mode === 'bus') jumpFromBus(p);
      busMesh.visible = false;
    }
  }
  updateStorm(G.storm, dt);
  stormTick -= dt;
  if (stormTick <= 0) {
    stormTick = 1;
    for (const a of G.actors) {
      if (a.alive && a.mode === 'ground' && inStorm(G.storm, a.pos.x, a.pos.z)) {
        a.takeDamage(G.storm.dps, null, { storm: true });
        if (a.isPlayer) hurtFlash(null);
      }
    }
  }
  view.inStorm = p.alive && inStorm(G.storm, p.pos.x, p.pos.z) && p.mode !== 'bus';

  updatePlayer(dt);
  for (const b of bots) {
    const d2 = (b.pos.x - p.pos.x) ** 2 + (b.pos.z - p.pos.z) ** 2;
    b.update(dt, d2 < 140 * 140);
  }
  updateBuilds(dt);
}

G.player = null;
function makePlayer() {
  const p = new Actor('You', SKINS[0], true);
  p.onDamaged = (dmg, attacker, opts, shieldOnly) => {
    if (dmg <= 0) return;
    hurtFlash(attacker ? attacker.pos : null);
    if (!opts.storm) sfx.hurt();
    cam.shake = Math.min(0.5, cam.shake + 0.15);
  };
  return p;
}

// ------------------------------------------------------------------ loop
let simNow = 0, blockT = 0;
let last = performance.now(), fpsAcc = 0, fpsN = 0, fpsSkip = 3;
function frame(now) {
  requestAnimationFrame(frame);
  let dt = (now - last) / 1000; last = now;
  autoQuality(dt);
  if (dt > 0.05) dt = 0.05;
  tick(dt, now);
}
function tick(dt, now) {
  if (G.player) {
    updateEnv(now / 1000, G.phase === 'menu' ? camera.position : G.player.pos);
    if ((blockT -= dt) <= 0) { blockT = 0.25; setGrassBlockers(G.builds, G.player.pos); }
  }
  if (G.phase === 'play' || G.phase === 'bus' || G.phase === 'end') {
    if (G.phase !== 'end') updateMatch(dt);
    else { G.time += 0; for (const b of bots) b.update(dt, false); }
    updateLoot(dt, now / 1000);
    updateChests(dt, now / 1000);
    updateSpecials(dt, now / 1000);
    updateConfetti(dt, G.player.pos, G.won && G.phase === 'end');
    updateCamera(dt);
    syncStormVisual(G.storm, now / 1000);
    const px = G.player.pos.x, pz = G.player.pos.z;
    for (const a of G.actors) {
      if (a.isPlayer) {
        a.syncVisual(dt, true);
        // never let the camera sit inside our own robot (tight rooms, looking straight up)
        a.ch.root.visible = a.ch.root.visible && camera.position.distanceTo(a.chest) > 1.0 && camera.position.distanceTo(a.headPos) > 1.05 && !view.scoped;
        continue;
      }
      const d2 = (a.pos.x - px) ** 2 + (a.pos.z - pz) ** 2;
      a.syncVisual(dt, d2 < 260 * 260);
    }
    updateFx(dt);
    updateHud(dt, view);
    mouse.lPressed = false;
  } else if (G.phase === 'menu' && ready) menuScene(dt, now / 1000);
  else if (!needsDraw) return; // the pause screen is a still: don't burn the GPU
  needsDraw = G.phase !== 'paused';
  if (!drawing) return;
  if (sky) sky.material.uniforms.uTime.value = now / 1000;
  if (G.world) updateWorld(G.world, camera.position, dt);
  const gr = pipeline.grade; gr.storm += ((view.inStorm && G.phase !== 'menu' ? 1 : 0) - gr.storm) * Math.min(1, dt * 3); gr.hurt = G.phase === 'menu' ? 0 : view.hurt || 0;
  if (air) air.update(now / 1000, dt, camera);
  // shallow focus is for the title portrait only: blur in play would hide people
  const d = pipeline.dof; d.amount = G.phase === 'menu' ? 0.015 : 0; if (d.amount) d.focus = camera.position.distanceTo(tmp2.copy(G.player.pos).setY(G.player.pos.y + 1.4)) - 0.06;
  pipeline.render(now / 1000);
}

// The title screen is the game: an islander on the headland, late light, camera drifting.
let ready = false; const MENU = { x: 0, z: 0, yaw: 0 };
function menuScene(dt, t) {
  const p = G.player; if (!MENU.set) placeMenu();
  p.pos.set(MENU.x, terrainHeight(MENU.x, MENU.z), MENU.z); p.vel.set(0, 0, 0); p.ch.root.visible = true; p.ch.root.position.copy(p.pos); const a = MENU.yaw + Math.sin(t * 0.13) * 0.10; p.ch.root.rotation.y = MENU.yaw + 0.42;
  setHeld(p.ch, 'menu', 'ar', 4); p.ch.lod = 0;
  animateCharacter(p.ch, dt, { lower: 0.3, airT: 0, vy: 0, moveYaw: 0, speed: 0, onGround: true, pitch: 0.02, yaw: 0, look: -0.38 + Math.sin(t * 0.31) * 0.12, mode: 'ground', holding: 'ar', kick: 0, swing: 0, emote: false, dead: false, crouch: false, slide: false, reload: 0 });
  camera.position.set(p.pos.x + Math.sin(a) * 2.05, p.pos.y + 1.42 + Math.sin(t * 0.21) * 0.05, p.pos.z + Math.cos(a) * 2.05);
  const right = tmp.set(Math.cos(a), 0, -Math.sin(a)), wide = innerWidth / innerHeight > 1.2; tmp2.copy(p.pos).addScaledVector(right, wide ? -0.62 : 0); tmp2.y += 1.36; camera.lookAt(tmp2);
  if (camera.fov !== 42) { camera.fov = 42; camera.updateProjectionMatrix(); cam.fov = baseFov(); } aimSun(p.pos.x - Math.sin(a) * 30, p.pos.y, p.pos.z - Math.cos(a) * 30);
}
function placeMenu() {
  MENU.set = true; const q = new URLSearchParams(location.search).get('menu'); [MENU.x, MENU.z, MENU.yaw] = q ? q.split(',').map(Number) : [-150, 152, -2.2];
}


// Auto graphics: judged on real elapsed time, from the title screen on, so a slow
// machine settles within a few frames instead of a minute into the match.
function autoQuality(real) {
  if (G.settings.quality !== 'auto' || !drawing || !ready || G.phase === 'paused' || document.hidden) { fpsAcc = fpsN = 0; fpsSkip = 2; return; }
  if (fpsSkip > 0) { fpsSkip--; return; } // the frames after a change include shader compiles
  fpsAcc += real; fpsN++;
  if (fpsN < 4 || fpsAcc < 2.5) return;
  const fps = fpsN / fpsAcc; fpsAcc = fpsN = 0;
  if (fps >= 46) return;
  if (fps < 20 && autoLevel !== 'low') autoLevel = 'low';
  else if (dpr > 1) { dpr = Math.max(1, dpr - 0.25); renderer.setPixelRatio(dpr); resize(); fpsSkip = 2; return; }
  else if (autoLevel !== 'low') autoLevel = autoLevel === 'high' ? 'medium' : 'low';
  else { if (dpr > 0.5) { dpr = Math.max(0.5, dpr - 0.1); renderer.setPixelRatio(dpr); resize(); fpsSkip = 2; } return; }
  applyQuality(); resize(); fpsSkip = 2;
}

// ------------------------------------------------------------------ boot
async function boot() {
  applyQuality(); resize();
  const tex = await loadAssets();
  G.tex = tex;
  G.mats = makeMats(tex);
  sky = makeSky(scene, renderer);
  G.world = buildWorld(scene, tex, G.mats);
  buildHeightField(512, G.world.inHouse);
  scene.add(buildTerrainMesh(tex));
  makeWater(scene);
  grassMesh = makeGrass(scene, quality === 'low' ? 'medium' : quality);
  if (grassMesh) grassMesh.visible = quality !== 'low';
  setFarMode(quality === 'low');
  initEnv();
  initFx(scene);
  initStormVisual(scene);
  busMesh = makeBusMesh(scene); air = makeAtmosphere(scene);
  initHud(renderMapImage(768, G.world));
  G.player = makePlayer();
  G.actors.push(G.player);
  const names = [...BOT_NAMES].sort(() => Math.random() - 0.5);
  for (let i = 0; i < BOT_COUNT; i++) {
    const b = new Bot(names[i % names.length], SKINS[(i + 1) % SKINS.length]);
    bots.push(b); G.actors.push(b);
  }
  G.bots = bots;
  G.storm = newStorm();
  applyQuality();
  // warm up shaders so the first frame of the match doesn't hitch
  updateWorld(G.world, camera.position, 0, true, true); bakeFarShadow(renderer, scene, (o) => !o.castShadow && o.name !== 'ground' && !o.userData.farShade || o.isSkinnedMesh); makeIcons(renderer, scene.environment); renderer.compile(scene, camera); ready = true;

  $('loadbar').style.width = '100%'; $('loading').classList.add('hidden'); document.body.classList.add('ready'); showCareer();
  $('play').disabled = false;
  requestAnimationFrame(frame);
}

// menu wiring
$('play').disabled = true;
$('difficulty').value = G.settings.difficulty || 'normal';
$('quality').value = G.settings.quality;
$('sens').value = G.settings.sens;
$('vol').value = G.settings.volume;
if (matchMedia('(pointer: coarse)').matches && !matchMedia('(any-pointer: fine)').matches) $('touchnote').classList.remove('hidden');
$('play').onclick = startMatch;
$('again').onclick = startMatch;
$('resume').onclick = () => pause(false);
$('quit').onclick = $('tomenu').onclick = () => {
  G.phase = 'menu'; document.body.classList.remove('playing'); for (const b of bots) b.ch.root.visible = false; if (busMesh) busMesh.visible = false; showHud(false); showGhost(null);
  clearTimeout(endTimer); showCareer(); $('menu-settings').append($('settings'));
  $('pause').classList.add('hidden'); $('end').classList.add('hidden'); $('menu').classList.remove('hidden');
};
$('fov').value = G.settings.fov; $('fovv').textContent = G.settings.fov + '°';
$('fov').oninput = (e) => { G.settings.fov = +e.target.value; $('fovv').textContent = G.settings.fov + '°'; saveSettings(); };
document.addEventListener('visibilitychange', () => { if (document.hidden && (G.phase === 'play' || G.phase === 'bus')) pause(true); });
$('aimmode').value = G.settings.aimToggle ? 'toggle' : 'hold';
$('rawinput').checked = G.settings.rawInput !== false;
$('invscroll').checked = !!G.settings.invertScroll;
$('aimmode').onchange = (e) => { G.settings.aimToggle = e.target.value === 'toggle'; mouse.r = false; saveSettings(); };
$('rawinput').onchange = (e) => { G.settings.rawInput = e.target.checked; saveSettings(); };
$('invscroll').onchange = (e) => { G.settings.invertScroll = e.target.checked; saveSettings(); };
$('quality').onchange = (e) => { G.settings.quality = e.target.value; saveSettings(); applyQuality(); resize(); };
$('sens').oninput = (e) => { G.settings.sens = +e.target.value; saveSettings(); };
$('vol').oninput = (e) => { G.settings.volume = +e.target.value; saveSettings(); setVolume(G.settings.volume); };

// debug/test hook
window.__osr = {
  G, startMatch, keys, mouse, cam, view,
  get quality() { return quality; }, gpuName, autoQuality, setAutoLevel(v) { autoLevel = v; applyQuality(); resize(); }, setLocked(v) { locked = v; }, setDrawing(v) { drawing = v; }, pause, // tests: pretend the pointer is locked
  // fast-forward the simulation (testing aid)
  tick(n = 1) { for (let i = 0; i < n; i++) { simNow += 33; tick(1 / 30, simNow); } },
  sim(seconds, step = 1 / 30) { const t0 = performance.now(); for (let t = 0; t < seconds && (G.phase === 'play' || G.phase === 'bus'); t += step) updateMatch(step); return performance.now() - t0; },
};

boot().catch((e) => { console.error(e); $('loading').textContent = 'Failed to load: ' + e.message + '. Reload to try again.'; $('loading').classList.add('error'); });
