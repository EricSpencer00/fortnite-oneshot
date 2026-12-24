// DOM HUD. Writes are diffed so we don't thrash layout every frame.
import * as THREE from 'three';
import { WEAPONS, HEALS, RARITY_COLORS, RARITY_NAMES, WORLD_SIZE, MATS, POIS } from './config.js';
import { G } from './state.js';
import { makeWeaponModel } from './character.js';

const $ = (id) => document.getElementById(id);
const cache = new Map();
function setText(el, v) { if (cache.get(el) !== v) { cache.set(el, v); el.textContent = v; } }
function setStyle(el, k, v) { const st = el._st || (el._st = {}); if (st[k] !== v) { st[k] = v; el.style[k] = v; } }
function setClass(el, c, on) { el.classList.toggle(c, on); }

let els, mapImg, mini, miniCtx, big, bigCtx, dirCtx, cmpCtx, cmpKey = '', dirDirty = false;
const dmgPool = [], dmgActive = [];
const hurtDirs = [];

export function initHud(mapCanvas) {
  mapImg = mapCanvas;
  els = {
    hud: $('hud'), alive: $('alive'), kills: $('kills'), stormtime: $('stormtime'), stormmsg: $('stormmsg'),
    feed: $('feed'), center: $('center-msg'), elim: $('elim-msg'), prompt: $('prompt'), progress: $('progress'),
    shieldBar: document.querySelector('.bar.shield i'), shieldTxt: document.querySelector('.bar.shield span'),
    hpBar: document.querySelector('.bar.health i'), hpTxt: document.querySelector('.bar.health span'),
    hotbar: $('hotbar'), buildbar: $('buildbar'), mag: $('mag'), reserve: $('reserve'), mats: $('mats'),
    cross: $('crosshair'), hit: $('hitmarker'), scope: $('scope'), stormtint: $('stormtint'), hurt: $('hurt'),
    dmgnums: $('dmgnums'), bigmap: $('bigmap'), bushint: $('bushint'),
  };
  mini = $('minimap'); miniCtx = mini.getContext('2d');
  big = els.bigmap.querySelector('canvas'); bigCtx = big.getContext('2d');
  Object.assign(els, { lockhint: $('lockhint'), ammohint: $('ammohint'), ammo: $('ammo'), wname: $('wname') });
  dirCtx = $('dmgdir').getContext('2d');
  cmpCtx = document.querySelector('#compass canvas').getContext('2d');
  // hotbar: pickaxe + 5
  for (let i = 0; i < 6; i++) {
    const d = document.createElement('div');
    d.className = 'slot';
    d.innerHTML = `<span class="k">${i + 1}</span><img alt=""><span class="n"></span>`;
    els.hotbar.appendChild(d);
  }
  for (let i = 0; i < 30; i++) { const d = document.createElement('div'); d.style.display = 'none'; els.dmgnums.appendChild(d); dmgPool.push(d); }
}

// Item icons are rendered from the game's own models at boot.
const icons = {};
export const iconUrl = (t) => icons[t] || '';
export function makeIcons(renderer, env) {
  const W = 256, H = 160, rt = new THREE.WebGLRenderTarget(W, H, { samples: 4, colorSpace: THREE.SRGBColorSpace }), sc = new THREE.Scene(); sc.environment = env; sc.environmentIntensity = 1.3; const l = new THREE.DirectionalLight(0xffe2b8, 5); l.position.set(-1, 2, 2); sc.add(l);
  const cam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.1, 10), buf = new Uint8Array(W * H * 4), c = document.createElement('canvas'); c.width = W; c.height = H; const x = c.getContext('2d'), box = new THREE.Box3(), v = new THREE.Vector3(), s = new THREE.Vector3();
  const old = renderer.getRenderTarget(), col = renderer.getClearColor(new THREE.Color()), al = renderer.getClearAlpha(); renderer.setClearColor(0, 0);
  for (const t of ['ar', 'shotgun', 'smg', 'sniper', 'pistol', 'pickaxe', 'bandage', 'medkit', 'shield']) {
    const m = makeWeaponModel(t, 0); m.rotation.set(0.12, ['bandage', 'medkit', 'shield'].includes(t) ? 0.5 : Math.PI / 2 - 0.18, 0); if (t === 'pickaxe') m.rotation.z = 0.5; sc.add(m); m.updateMatrixWorld(true); box.setFromObject(m); box.getCenter(v); box.getSize(s);
    const k = Math.max(s.x / 2, s.y / 2 * W / H) * 1.08; cam.left = -k; cam.right = k; cam.top = k * H / W; cam.bottom = -cam.top; cam.position.set(v.x, v.y, 5); cam.updateProjectionMatrix();
    renderer.setRenderTarget(rt); renderer.clear(); renderer.render(sc, cam); renderer.readRenderTargetPixels(rt, 0, 0, W, H, buf); const im = x.createImageData(W, H);
    for (let y = 0; y < H; y++) for (let i = 0; i < W; i++) { const a = ((H - 1 - y) * W + i) * 4, b = (y * W + i) * 4; for (let j = 0; j < 3; j++) im.data[b + j] = 255 * Math.min(1, Math.pow(buf[a + j] / 255, 1 / 2.2) * 1.12); im.data[b + 3] = buf[a + 3]; }
    x.putImageData(im, 0, 0); icons[t] = c.toDataURL(); sc.remove(m);
  }
  renderer.setRenderTarget(old); renderer.setClearColor(col, al); rt.dispose();
}

let centerT = 0;
export function centerMsg(text, dur = 3) { els.center.innerHTML = text; els.center.classList.add('on'); centerT = dur; }
export function elimMsg(name) {
  els.elim.classList.remove('on'); void els.elim.offsetWidth;
  els.elim.innerHTML = `ELIMINATED <b>${name}</b>`; els.elim.classList.add('on');
}
export function feed(html, you = false) {
  const d = document.createElement('div');
  d.innerHTML = html; if (you) d.className = 'you';
  els.feed.prepend(d);
  while (els.feed.children.length > 6) els.feed.lastChild.remove();
  setTimeout(() => d.remove(), 7000);
}
export function clearFeed() { els.feed.innerHTML = ''; }

let hitT = 0, hurtT = 0;
export function hitMarker(head) { hitT = 0.12; els.hit.classList.add('on'); setClass(els.hit, 'head', head); }
export function hurtFlash(fromPos) {
  hurtT = 0.5;
  if (fromPos) hurtDirs.push({ x: fromPos.x, z: fromPos.z, t: 1.2 });
}

const proj = new THREE.Vector3();
export function damageNumber(pos, amount, head, shield, cls = '') {
  const d = dmgPool.pop() || dmgActive.shift()?.el;
  if (!d) return;
  d.textContent = amount;
  d.className = cls || (head ? 'h' : shield ? 's' : '');
  d.style.display = 'block';
  dmgActive.push({ el: d, pos: pos.clone().add(new THREE.Vector3((Math.random() - 0.5) * 0.6, 0.3, 0)), t: 0.9 });
}

export function showBigMap(on) { setClass(els.bigmap, 'hidden', !on); if (on) drawMap(bigCtx, 720, 0, 0, 720 / WORLD_SIZE, true); }

function fmtTime(s) { s = Math.max(0, Math.ceil(s)); return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`; }

function drawMap(ctx, size, cx, cz, scale, full) {
  // scale: pixels per metre; (cx,cz) world point at canvas centre
  ctx.save();
  ctx.fillStyle = '#2a7078'; ctx.fillRect(0, 0, size, size);
  const imgPx = mapImg.width / WORLD_SIZE;
  ctx.translate(size / 2, size / 2);
  ctx.scale(scale / imgPx, scale / imgPx);
  ctx.drawImage(mapImg, -mapImg.width / 2 - cx * imgPx, -mapImg.height / 2 - cz * imgPx);
  ctx.restore();
  const toS = (x, z) => [size / 2 + (x - cx) * scale, size / 2 + (z - cz) * scale];
  const s = G.storm;
  if (s) {
    // storm: purple everything outside current circle
    const [sx, sy] = toS(s.cx, s.cz);
    ctx.save();
    ctx.beginPath(); ctx.rect(0, 0, size, size); ctx.arc(sx, sy, Math.max(0, s.r * scale), 0, Math.PI * 2, true);
    ctx.fillStyle = 'rgba(74, 40, 110, 0.5)'; ctx.fill();
    ctx.beginPath(); ctx.arc(sx, sy, Math.max(0, s.r * scale), 0, Math.PI * 2); ctx.strokeStyle = '#c58bff'; ctx.lineWidth = 2; ctx.stroke();
    const [nx, ny] = toS(s.toX, s.toZ);
    ctx.beginPath(); ctx.arc(nx, ny, Math.max(0, s.toR * scale), 0, Math.PI * 2); ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.setLineDash([6, 4]); ctx.stroke();
    ctx.restore();
  }
  if (full) {
    ctx.font = '700 16px "Barlow SC", sans-serif'; ctx.textAlign = 'center'; ctx.fillStyle = '#fff';
    ctx.shadowColor = '#000'; ctx.shadowBlur = 4;
    for (const p of POIS) { const [x, y] = toS(p.x, p.z); ctx.fillText(p.name, x, y); }
    ctx.shadowBlur = 0;
    for (const c of G.chests) {
      if (c.kind !== 'drop' || c.opened) continue;
      const [x, y] = toS(c.x, c.z);
      ctx.fillStyle = '#5fc6cf'; ctx.strokeStyle = '#fff'; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(x, y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
    }
    if (G.bus && G.bus.t < G.bus.dur) {
      const b = G.bus; const [x0, y0] = toS(b.sx, b.sz); const [x1, y1] = toS(b.ex, b.ez);
      ctx.strokeStyle = '#d5532b'; ctx.lineWidth = 3; ctx.setLineDash([10, 6]); ctx.beginPath(); ctx.moveTo(x0, y0); ctx.lineTo(x1, y1); ctx.stroke(); ctx.setLineDash([]);
    }
  }
  // player arrow
  const p = G.player;
  const [px, py] = toS(p.pos.x, p.pos.z);
  ctx.save();
  ctx.translate(px, py); ctx.rotate(Math.PI - p.yaw);
  ctx.fillStyle = '#d5532b'; ctx.strokeStyle = '#000'; ctx.lineWidth = 1.5;
  ctx.beginPath(); ctx.moveTo(0, -9); ctx.lineTo(6, 7); ctx.lineTo(0, 3); ctx.lineTo(-6, 7); ctx.closePath(); ctx.fill(); ctx.stroke();
  ctx.restore();
}

// Heading strip: compass points plus the next safe zone and any live supply drop.
const PTS = ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'];
function drawCompass(p, camYaw) {
  // yaw 0 looks along +z, which is south on the map; +x is east
  const head = (((180 - camYaw * 180 / Math.PI) % 360) + 360) % 360;
  const s = G.storm, drop = G.chests.find((c) => c.kind === 'drop' && !c.opened);
  const key = `${head.toFixed(1)}|${Math.round(p.pos.x)}|${Math.round(p.pos.z)}|${s.toX}|${!!drop}`;
  if (key === cmpKey) return; cmpKey = key;
  const ctx = cmpCtx, W = 840, k = W / 130;
  const rel = (deg) => ((deg - head + 540) % 360) - 180;
  const bearing = (x, z) => ((Math.atan2(x - p.pos.x, -(z - p.pos.z)) * 180 / Math.PI) + 360) % 360;
  ctx.clearRect(0, 0, W, 60); ctx.textAlign = 'center'; ctx.shadowColor = 'rgba(0,0,0,0.8)'; ctx.shadowBlur = 5; ctx.fillStyle = '#fff';
  for (let d = 0; d < 360; d += 15) {
    const x = W / 2 + rel(d) * k;
    if (x < 0 || x > W) continue;
    if (d % 45 === 0) { ctx.font = `700 ${d % 90 ? 30 : 40}px "Barlow SC", sans-serif`; ctx.fillText(PTS[d / 45], x, 34); }
    else { ctx.font = '500 23px "Barlow SC", sans-serif'; ctx.globalAlpha = 0.75; ctx.fillText(d, x, 31); ctx.globalAlpha = 1; }
  }
  const mark = (deg, col) => { const x = W / 2 + Math.max(-60, Math.min(60, rel(deg))) * k; ctx.fillStyle = col; ctx.beginPath(); ctx.moveTo(x, 42); ctx.lineTo(x + 10, 57); ctx.lineTo(x - 10, 57); ctx.fill(); };
  if (Math.hypot(p.pos.x - s.toX, p.pos.z - s.toZ) > s.toR) mark(bearing(s.toX, s.toZ), '#d6a8ff');
  if (drop) mark(bearing(drop.x, drop.z), '#5fc6cf');
  ctx.shadowBlur = 0; ctx.fillStyle = '#d5532b'; ctx.fillRect(W / 2 - 1.5, 0, 3, 9);
}

let slotKey = '';
export function updateHud(dt, view) {
  const p = G.player;
  setText(els.alive, String(G.alive));
  setText(els.kills, String(p.kills));
  const s = G.storm;
  if (s) {
    setText(els.stormtime, s.done ? '0:00' : fmtTime(s.timer));
    setText(els.stormmsg, s.done ? 'Final circle' : s.state === 'wait' ? `Storm shrinks in ${fmtTime(s.timer)}` : 'Storm closing!');
  }
  setStyle(els.shieldBar, 'width', `${p.shield}%`); setText(els.shieldTxt, String(Math.ceil(p.shield)));
  setStyle(els.hpBar, 'width', `${p.health}%`); setText(els.hpTxt, String(Math.ceil(p.health)));

  // hotbar
  const key = !!view.building + '|' + p.active + '|' + p.slots.map((s) => s ? s.type + s.rarity + (s.count || '') + (s.kind === 'weapon' ? ':' + s.mag : '') : '-').join(',');
  if (key !== slotKey) {
    slotKey = key;
    const ch = els.hotbar.children;
    for (let i = 0; i < 6; i++) {
      const d = ch[i], it = i === 0 ? { kind: 'weapon', type: 'pickaxe', rarity: 0 } : p.slots[i - 1];
      d.className = 'slot' + ((i === 0 ? p.active === -1 : p.active === i - 1) && !view.building ? ' active' : '') + (it && it.kind === 'weapon' && i > 0 ? ' r' + it.rarity : '');
      const img = d.querySelector('img'), n = d.querySelector('.n');
      if (it) { const u = iconUrl(it.type); if (img.getAttribute('src') !== u) img.src = u; img.style.display = ''; }
      else { img.removeAttribute('src'); img.style.display = 'none'; }
      n.textContent = it ? (it.kind === 'heal' ? it.count : it.kind === 'weapon' && i > 0 ? it.mag : '') : '';
    }
  }
  setClass(els.buildbar, 'on', !!view.building);
  for (const d of els.buildbar.children) setClass(d, 'sel', d.dataset.p === view.building);

  // ammo
  const it = p.item, w = p.weapon;
  if (w && !w.melee) { setText(els.mag, String(it.mag)); setText(els.reserve, String(p.ammo[w.ammo])); }
  else if (it.kind === 'heal') { setText(els.mag, String(it.count)); setText(els.reserve, ''); }
  else { setText(els.mag, '∞'); setText(els.reserve, ''); }
  const gun = w && !w.melee, dry = gun && it.mag <= 0 && p.ammo[w.ammo] <= 0;
  setClass(els.ammo, 'low', !!gun && it.mag <= w.mag * 0.25);
  setText(els.wname, gun ? `${RARITY_NAMES[it.rarity]} ${w.name}` : it.kind === 'heal' ? HEALS[it.type].name : '');
  setStyle(els.wname, 'color', gun ? RARITY_COLORS[it.rarity] : '#fff');
  const hint = !p.alive || p.mode !== 'ground' || view.building || view.progress ? '' : dry ? `Out of ${w.ammo} ammo` : gun && it.mag <= w.mag * 0.25 && w.mag > 1 ? 'Reload [R]' : '';
  setText(els.ammohint, hint); setStyle(els.ammohint, 'display', hint ? 'block' : 'none');
  setStyle(els.lockhint, 'display', view.needClick ? 'block' : 'none');
  drawCompass(p, view.camYaw);
  const mc = els.mats.children;
  for (let i = 0; i < 3; i++) { setText(mc[i].lastElementChild, String(p.mats[MATS[i]])); setClass(mc[i], 'sel', p.matSel === i); }

  // prompt / progress
  if (view.prompt) { els.prompt.style.display = 'block'; if (els.prompt._h !== view.prompt.html) { els.prompt.innerHTML = view.prompt.html; els.prompt._h = view.prompt.html; } els.prompt.style.borderLeftColor = view.prompt.color || '#fff'; }
  else els.prompt.style.display = 'none';
  if (view.progress) {
    els.progress.style.display = 'block';
    els.progress.querySelector('i').style.width = `${view.progress.k * 100}%`;
    setText(els.progress.querySelector('span'), view.progress.label);
  } else els.progress.style.display = 'none';

  // crosshair spread
  const gap = Math.min(60, 4 + view.spread * 420);
  const c = els.cross.children;
  setStyle(c[0], 'top', `${-gap - 8}px`); setStyle(c[1], 'top', `${gap}px`); setStyle(c[2], 'left', `${-gap - 8}px`); setStyle(c[3], 'left', `${gap}px`);
  setStyle(els.cross, 'display', view.scoped || view.hideCross ? 'none' : 'block');
  setClass(els.scope, 'on', !!view.scoped);
  setClass(els.stormtint, 'on', !!view.inStorm);
  els.bushint.style.display = G.phase === 'bus' ? 'block' : 'none'; setClass(els.hud, 'aloft', p.mode === 'bus' || p.mode === 'sky' || p.mode === 'glide');

  if (hitT > 0) { hitT -= dt; if (hitT <= 0) els.hit.classList.remove('on'); }
  if (hurtT > 0) hurtT -= dt;
  view.hurt = Math.max(0, hurtT * 1.5 + (p.health < 30 && p.alive ? 0.3 + Math.sin(G.time * 5) * 0.1 : 0));
  if (centerT > 0) { centerT -= dt; if (centerT <= 0) els.center.classList.remove('on'); }

  // damage numbers
  const cam = G.camera, W = innerWidth, H = innerHeight;
  for (let i = dmgActive.length - 1; i >= 0; i--) {
    const d = dmgActive[i];
    d.t -= dt; d.pos.y += dt * 1.2;
    proj.copy(d.pos).project(cam);
    if (d.t <= 0 || proj.z > 1) { d.el.style.display = 'none'; dmgPool.push(d.el); dmgActive.splice(i, 1); continue; }
    d.el.style.transform = `translate(${(proj.x * 0.5 + 0.5) * W}px, ${(-proj.y * 0.5 + 0.5) * H}px) translate(-50%,-50%) scale(${0.8 + d.t * 0.4})`;
    d.el.style.opacity = Math.min(1, d.t * 3).toFixed(2);
  }

  // damage direction arcs
  if (dirDirty || hurtDirs.length) dirCtx.clearRect(0, 0, 300, 300);
  dirDirty = hurtDirs.length > 0;
  for (let i = hurtDirs.length - 1; i >= 0; i--) {
    const h = hurtDirs[i];
    h.t -= dt;
    if (h.t <= 0) { hurtDirs.splice(i, 1); continue; }
    const ang = Math.atan2(h.x - p.pos.x, h.z - p.pos.z) - view.camYaw;
    // screen: up = forward
    const a = -ang - Math.PI / 2;
    dirCtx.beginPath();
    dirCtx.arc(150, 150, 120, a - 0.35, a + 0.35);
    dirCtx.strokeStyle = `rgba(255,110,70,${Math.min(1, h.t)})`; dirCtx.lineWidth = 6; dirCtx.stroke();
  }

  // minimap (10 Hz is plenty)
  view.mapT = (view.mapT || 0) - dt;
  if (view.mapT <= 0) {
    view.mapT = 0.1;
    drawMap(miniCtx, 200, p.pos.x, p.pos.z, 200 / 140, false);
    if (!els.bigmap.classList.contains('hidden')) drawMap(bigCtx, 720, 0, 0, 720 / WORLD_SIZE, true);
  }
}

export function lootPrompt(l) {
  const it = l.item;
  if (it.kind === 'weapon') return { html: `<kbd>E</kbd>${RARITY_NAMES[it.rarity]} ${WEAPONS[it.type].name}`, color: RARITY_COLORS[it.rarity] };
  if (it.kind === 'heal') return { html: `<kbd>E</kbd>${HEALS[it.type].name} ×${it.count}`, color: RARITY_COLORS[1] };
  if (it.kind === 'ammo') return { html: `<kbd>E</kbd>${it.type} ammo ×${it.count}`, color: '#fff' };
  return { html: `<kbd>E</kbd>${it.type} ×${it.count}`, color: '#fff' };
}

export function showHud(on) { setClass(els.hud, 'hidden', !on); }
