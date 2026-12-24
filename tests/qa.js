// In-browser QA suite. Open the game, then in the console: await import('./tests/qa.js'); then read window.__qa
(async () => {
const o=__osr; o.setDrawing(false); const G=o.G, R=[]; const errs=[]; addEventListener('error',e=>errs.push(e.message));
// automation can't hold pointer lock; don't let lock-loss pause the run
document.addEventListener('pointerlockchange', e => e.stopImmediatePropagation(), true);
const ok=(name,cond,info='')=>R.push((cond?'PASS ':'FAIL ')+name+(info?' — '+info:''));
const key=(c)=>{dispatchEvent(new KeyboardEvent('keydown',{code:c})); dispatchEvent(new KeyboardEvent('keyup',{code:c}));};
const click=()=>{o.mouse.l=true;o.mouse.lPressed=true;o.tick(1);o.mouse.l=false;};
const m = await import('../js/physics.js'); const L = await import('../js/loot.js');
const settle=()=>{ let i=0; do { o.tick(5); i++; } while(!P.onGround && i<100); o.tick(3); };
const TT = await import('../js/terrain.js');
const openSpot=()=>{ let best=null,bs=9; for(let x=-160;x<160;x+=4) for(let z=-160;z<160;z+=4){ if(TT.terrainHeight(x,z)<3||m.queryBox(x-7,z-6,x+9,z+18).length) continue; const h=[[-4,-4],[2,2],[8,0],[2,10],[2,17]].map(([a,b])=>TT.terrainHeight(x+a,z+b)), v=Math.max(...h)-Math.min(...h); if(v<bs){bs=v;best=[x,z];} } return best; };
const aimAt=(v)=>{ for(let i=0;i<14;i++){ const c=G.camera.position; o.cam.yaw=Math.atan2(v.x-c.x, v.z-c.z); o.cam.pitch=Math.atan2(v.y-c.y, Math.hypot(v.x-c.x, v.z-c.z)); o.tick(1);} };
const P=G.player;

o.startMatch();
ok('match starts in the plane', G.phase==='bus' && P.mode==='bus' && G.alive===30);
o.tick(30); key('Space'); ok('space jumps from the plane', P.mode==='sky' && G.phase==='play');
o.cam.pitch=-1.2; let t=0; while(P.mode!=='ground' && t<60){o.tick(5); t+=5/30;} ok('skydive → glide → land', P.mode==='ground', t.toFixed(1)+'s');

const real = G.bots.map(b=>b); G.bots.forEach(b=>{b.alive=false;b.mode='dead';}); G.alive=30;
const [sx,sz]=openSpot(); const home=()=>{ P.pos.set(sx + 2, 40, sz + 2); P.vel.set(0,0,0); settle(); };
home(); ok('player settles on ground', P.onGround);

L.spawnLoot({kind:'weapon',type:'ar',rarity:2,mag:30}, P.pos.x+1, P.pos.y, P.pos.z);
L.spawnLoot({kind:'ammo',type:'medium',count:60}, P.pos.x-0.5, P.pos.y, P.pos.z+0.5);
o.tick(3); key('KeyE'); o.tick(1);
ok('E picks up weapon & auto-equips', P.slots[0]&&P.slots[0].type==='ar' && P.active===0);
ok('ammo auto-picked', P.ammo.medium>=60, 'medium='+P.ammo.medium);

const ch=G.chests.find(c=>!c.opened); P.pos.set(ch.x+1.2, ch.y+0.5, ch.z); P.vel.set(0,0,0); settle();
const near=()=>G.loot.filter(l=>Math.hypot(l.x-ch.x,l.z-ch.z)<5).length; const n0=near(); const mats0=P.mats.wood; const ammo0=JSON.stringify(P.ammo);
key('KeyE'); o.tick(40);
ok('E opens chest & drops loot', ch.opened && near()+(P.mats.wood>mats0?1:0)+(JSON.stringify(P.ammo)!==ammo0?1:0) >= n0+4, 'opened='+ch.opened);
home();

key('Digit1'); ok('1 = pickaxe', P.active===-1); key('Digit2'); ok('2 = slot 1', P.active===0);
o.mouse.wheel=1; o.tick(1); ok('wheel cycles', P.active===1); key('Digit2'); o.tick(10);

const b=real[0]; b.resetBot('normal'); b.alive=true; b.mode='ground'; b.pos.set(P.pos.x, P.pos.y+0.5, P.pos.z+14); b.vel.set(0,0,0); G.alive=30;
const bu=b.update; b.update=function(dt){ this.tickTimers(dt); }; // stand still
o.tick(10); aimAt(b.chest);
o.mouse.l=true; o.mouse.r=true; let n=0; while(b.alive && n<150){ if(n%10===0) aimAt(b.chest); o.tick(1); n++; } o.mouse.l=false; o.mouse.r=false; o.tick(2);
delete b.update;
ok('shooting kills bot', !b.alive, 'ticks='+n+' kills='+P.kills+' dmg='+Math.round(G.stats.damage));
ok('alive count drops', G.alive===29);
ok('victim drops loot', G.loot.some(l=>Math.hypot(l.x-b.pos.x,l.z-b.pos.z)<5));
ok('HUD kill counter', document.getElementById('kills').textContent==='1');

P.item.mag=3; const res0=P.ammo.medium; key('KeyR'); o.tick(Math.ceil(2.4*30)); ok('R reloads from reserve', P.item.mag===30 && P.ammo.medium===res0-27, 'reserve '+res0+'→'+P.ammo.medium);
P.health=40; P.slots[2]={kind:'heal',type:'bandage',count:5}; key('Digit4'); o.tick(10); click(); o.tick(Math.ceil(3.2*30)); ok('bandage heals', P.health===55 && P.slots[2].count===4, 'hp='+P.health);
P.slots[3]={kind:'heal',type:'shield',count:1}; key('Digit5'); o.tick(10); click(); o.tick(Math.ceil(4.2*30)); ok('shield potion', P.shield===50 && P.slots[3]===null, 'shield='+P.shield);
key('Digit2');

home(); o.cam.yaw=0; o.cam.pitch=-0.1; P.mats.wood=100; P.mats.stone=0; const nb=G.builds.length;
key('KeyQ'); ok('Q enters wall mode', o.view.building==='wall'); click(); o.tick(5);
key('KeyF'); click(); o.tick(5); key('KeyV'); click(); o.tick(5);
ok('wall+floor+ramp placed (immediately after slot switch)', G.builds.length===nb+3, G.builds.slice(nb).map(x=>x.type).join(','));
ok('mats spent 10 each', P.mats.wood===70, 'wood='+P.mats.wood);
key('KeyF'); o.tick(5); click(); o.tick(5); ok('no duplicate floor in same spot', G.builds.length===nb+3);
key('KeyG'); ok('G cycles material', P.matSel===1); click(); o.tick(5); ok('cannot build without mats', G.builds.length===nb+3); key('KeyG'); key('KeyG');
key('Digit2'); ok('number key exits build mode', o.view.building===null);
const wall=G.builds.find(x=>x.type==='wall'); wall.grow=0; const hp0=wall.hp; key('Digit1'); o.tick(10);
aimAt(wall.mesh.position.clone().setY(wall.y+1.5)); o.mouse.l=true; o.tick(30); o.mouse.l=false;
ok('pickaxe damages builds', !G.builds.includes(wall) || wall.hp<hp0, hp0.toFixed(0)+'→'+wall.hp.toFixed(0));

const tree=G.world.nodes.find(n=>n.kind==='tree'&&n.alive&&Math.hypot(n.x,n.z)<150);
P.pos.set(tree.x, tree.y+3, tree.z-2.4); P.vel.set(0,0,0); settle(); key('Digit1'); o.tick(10);
const w0=P.mats.wood; aimAt({x:tree.x, y:tree.y+1.3, z:tree.z}); o.mouse.l=true; o.tick(30*4); o.mouse.l=false;
ok('pickaxe harvests tree', P.mats.wood>w0, w0+'→'+P.mats.wood+(tree.alive?'':' (tree felled)'));

home(); P.health=100; P.shield=50; const st={...G.storm}; G.storm.r=1; G.storm.cx=200; G.storm.cz=200; o.tick(70);
ok('storm hurts outside & bypasses shield', P.health<100 && P.shield===50, 'hp='+P.health);
ok('storm tint shown', document.getElementById('stormtint').classList.contains('on'));
Object.assign(G.storm, st);

key('KeyM'); const mapOn=!document.getElementById('bigmap').classList.contains('hidden'); key('KeyM'); ok('M toggles map', mapOn && document.getElementById('bigmap').classList.contains('hidden'));
P.slots[1]={kind:'weapon',type:'sniper',rarity:3,mag:1}; key('Digit3'); o.tick(10); o.mouse.r=true; o.tick(30); ok('sniper scope overlay', o.view.scoped && document.getElementById('scope').classList.contains('on')); o.mouse.r=false; o.tick(20);
await new Promise(r=>setTimeout(r,600));
ok('hotbar icons render', [...document.querySelectorAll('#hotbar img')].filter(i=>i.complete&&i.naturalWidth>0&&i.style.display!=='none').length>=4);

home(); P.mats.wood=300; o.cam.yaw=0; key('KeyV'); o.keys.add('KeyW'); o.mouse.l=true; const y0=P.pos.y; o.tick(30*3); o.mouse.l=false; o.keys.delete('KeyW'); key('Digit2');
ok('ramp rush climbs', P.pos.y > y0+6, 'climbed '+(P.pos.y-y0).toFixed(1)+'m');

P.takeDamage(500, real[1], {weapon:'ar'}); await new Promise(r=>setTimeout(r,2100));
ok('death → end screen', G.phase==='end' && !document.getElementById('end').classList.contains('hidden'), document.getElementById('end-place').textContent+' / '+document.getElementById('end-sub').textContent);
document.getElementById('again').click(); ok('play again fully resets', G.phase==='bus' && G.alive===30 && G.builds.length===0 && P.alive && P.slots.every(s=>!s) && P.mats.wood===0 && G.chests.every(c=>!c.opened) && G.bots.every(b=>b.mode==='bus'));
document.getElementById('quit').click(); ok('quit to menu', G.phase==='menu' && document.getElementById('hud').classList.contains('hidden'));

// ---- new: Magic Mouse input
o.startMatch(); G.bots.forEach(b=>{b.alive=false;b.mode='dead';b.deadT=9;}); P.mode='ground'; P.noGravity=false; G.phase='play'; home();
P.give({kind:'weapon',type:'ar',rarity:1,mag:30}); P.give({kind:'weapon',type:'smg',rarity:1,mag:30}); P.give({kind:'weapon',type:'pistol',rarity:1,mag:12});
o.setLocked(true); key('Digit1'); o.tick(1);
const wheel=(dy,mode=0,at)=>{ const e=new WheelEvent('wheel',{deltaY:dy,deltaMode:mode}); if(at) Object.defineProperty(e,'timeStamp',{value:at}); dispatchEvent(e); };
const wait=(ms)=>new Promise(r=>setTimeout(r,ms));
// a Magic Mouse swipe: ~30 small momentum events over ~350 ms
{ const t0=performance.now(); for(let i=0;i<30;i++) wheel(Math.max(1, 14 - i*0.45), 0, t0+i*12); } await wait(400); o.tick(1);
const afterSwipe=P.active;
ok('magic mouse swipe = one slot', afterSwipe===0, 'active='+afterSwipe);
await wait(250); key('Digit1'); o.tick(1);
for(let i=0;i<3;i++){ wheel(100); await wait(70); o.tick(1); } ok('notched wheel = one slot per click', P.active===2, 'active='+P.active);
await wait(250); key('Digit1'); o.tick(1); wheel(3,1); o.tick(1); ok('line-mode wheel steps', P.active===0);
G.settings.invertScroll=true; await wait(250); key('Digit3'); o.tick(1); wheel(100); o.tick(1); ok('invert scroll', P.active===0, 'active='+P.active); G.settings.invertScroll=false;
key('KeyQ'); await wait(250); wheel(100); o.tick(1); ok('wheel cycles build piece in build mode', o.view.building==='floor', o.view.building); key('Digit2');
const cv=document.getElementById('game');
cv.dispatchEvent(new MouseEvent('mousedown',{button:0,ctrlKey:true,bubbles:true})); o.tick(1); ok('ctrl+click aims (no right click)', o.mouse.r===true && !o.mouse.l);
dispatchEvent(new MouseEvent('mouseup',{button:0,bubbles:true})); o.tick(1); ok('ctrl+click release stops aiming', o.mouse.r===false);
G.settings.aimToggle=true; cv.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true})); dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true})); o.tick(1); const tog1=o.mouse.r;
cv.dispatchEvent(new MouseEvent('mousedown',{button:2,bubbles:true})); dispatchEvent(new MouseEvent('mouseup',{button:2,bubbles:true})); o.tick(1);
ok('toggle aim mode', tog1===true && o.mouse.r===false); G.settings.aimToggle=false; o.mouse.r=false; o.setLocked(false);

// ---- new: emote, llamas, supply drop, XP, robots
key('KeyB'); o.tick(20); ok('B starts dance emote', P.emote && P.ch.g.dance>0.5, P.ch.g.dance.toFixed(2));
o.keys.add('KeyW'); o.tick(2); o.keys.delete('KeyW'); ok('moving cancels emote', !P.emote);
const llamas=G.chests.filter(c=>c.kind==='llama'); ok('3 loot llamas spawned', llamas.length===3);
const lm=llamas[0]; P.pos.set(lm.x+1.5, lm.y+2, lm.z); P.vel.set(0,0,0); settle(); const xp0=G.stats.xp, l0=G.loot.length; key('KeyE'); o.tick(40);
ok('llama smashes into loot + XP', lm.opened && !lm.mesh.visible && G.stats.xp>=xp0+50 && G.loot.length - l0 >= 5, 'loot+'+(G.loot.length-l0)+' xp+'+(G.stats.xp-xp0));
G.storm.phase=1; G.storm.state='wait'; G.onStormEvent('wait'); const dr=G.chests.find(c=>c.kind==='drop'); ok('supply drop spawns in the safe zone', !!dr && Math.hypot(dr.x-G.storm.toX, dr.z-G.storm.toZ) <= G.storm.toR);
P.pos.set(dr.x+1.6, dr.y+3, dr.z); P.vel.set(0,0,0); settle(); key('KeyE'); o.tick(2); ok('drop locked while falling', !dr.opened);
o.tick(30*14); key('KeyE'); o.tick(20); ok('drop lands and opens', !dr.locked && dr.opened);
ok('everyone is a skinned islander', [P,...G.bots].every(b=>b.ch.mesh.isSkinnedMesh));
const hb=G.bots[3]; hb.resetBot('normal'); hb.alive=true; hb.mode='ground'; hb.pos.set(P.pos.x+3,P.pos.y,P.pos.z); hb.shield=20; hb.health=100; o.tick(2);
let broke=false; const ob=G.onShieldBreak; G.onShieldBreak=(v,s)=>{broke=true; ob(v,s);}; hb.takeDamage(30, P, {}); G.onShieldBreak=ob;
hb.takeDamage(200, P, {}); for(let i=0;i<60;i++) o.tick(1);
ok('dead islander plays death then vanishes', !hb.ch.root.visible && hb.deadT>=1.6);
const killer=G.bots[4]; killer.resetBot('normal'); killer.alive=true; killer.mode='ground'; killer.pos.set(P.pos.x+20,P.pos.y,P.pos.z); const vict=G.bots[5]; vict.resetBot('normal'); vict.alive=true; vict.mode='ground'; vict.pos.set(P.pos.x+22,P.pos.y,P.pos.z);
let danced=false; for(let k=0;k<20 && !danced;k++){ vict.alive=true; vict.health=100; vict.mode='ground'; killer.target=null; vict.takeDamage(500, killer, {weapon:'ar'}); killer.lastHurtT=-99; killer.target=null; o.tick(5); danced=killer.emote; }
ok('bots dance after an elimination (sometimes)', danced);
o.startMatch(); P.takeDamage=()=>0; o.sim(450); await wait(300);
ok('victory: dance + confetti, results card waits', G.won && P.emote && document.getElementById('end').classList.contains('hidden'));
o.tick(30); ok('victory dance animation', P.ch.g.dance>0.5, P.ch.g.dance.toFixed(2));
await wait(4300); ok('results card shows XP', !document.getElementById('end').classList.contains('hidden') && /XP/.test(document.getElementById('end-stats').textContent), document.getElementById('end-stats').textContent);
delete P.takeDamage;

// ---- terrain, map content, feel, bot senses, menus
const T = await import('../js/terrain.js');
o.startMatch(); P.mode='ground'; P.noGravity=false; G.phase='play'; G.bots.forEach(b=>{b.alive=false;b.mode='dead';b.deadT=9;}); home();
{ let worst=0; const mesh=G.scene.children.find(c=>c.isMesh && c.geometry.type==='PlaneGeometry' && c.geometry.attributes.position.count>40000), a=mesh.geometry.attributes.position; for(let i=0;i<a.count;i+=37) worst=Math.max(worst, Math.abs(a.getY(i)-T.terrainHeight(a.getX(i), a.getZ(i)))); ok('physics ground = visible ground', worst<0.01, 'max gap '+worst.toFixed(4)+'m'); }
ok('every town has a landmark', G.world.landmarks.filter(l=>!l.prop).length===7);
ok('roads do not run through houses', G.world.houses.every(h=>T.roadAt(h.x,h.z)<0.2));
ok('loot spots and doorways are clear of crates and rocks', G.world.lootSpots.every(s=>G.world.clear(s.x,s.z,0.1)) && G.world.houses.every(h=>G.world.clear(h.doorOut.x,h.doorOut.z,0.2)));
{ const c=G.world.nodes.find(n=>n.kind==='crate' && m.queryBox(n.x-0.55,n.z-2.6,n.x+0.55,n.z-0.65).length===0); const w1=P.mats.wood; P.pos.set(c.x,c.y+3,c.z-1.6); P.vel.set(0,0,0); settle(); key('Digit1'); o.tick(10); aimAt({x:c.x,y:c.y+0.7,z:c.z}); o.mouse.l=true; o.tick(50); o.mouse.l=false; ok('crates break into wood', !c.alive && P.mats.wood>w1, 'wood +'+(P.mats.wood-w1)); }
home(); { dispatchEvent(new KeyboardEvent('keydown',{code:'Space'})); dispatchEvent(new KeyboardEvent('keyup',{code:'Space'})); o.tick(1); ok('tapped jump is not lost between frames', !P.onGround && P.vel.y>5); settle(); }
{ P.slots=[{kind:'weapon',type:'ar',rarity:0,mag:30},{kind:'heal',type:'bandage',count:13},{kind:'weapon',type:'smg',rarity:0,mag:35},{kind:'weapon',type:'pistol',rarity:0,mag:12},{kind:'weapon',type:'shotgun',rarity:0,mag:5}]; key('Digit2');
  const l=L.spawnLoot({kind:'heal',type:'bandage',count:5},P.pos.x+0.5,P.pos.y,P.pos.z); key('KeyE'); ok('topping up a stack keeps your gun', P.slots[0].type==='ar' && P.slots[1].count===15 && l.item.count===3); L.removeLoot(l); }
{ // same rate of fire whatever the frame rate
  o.tick(15);  const shots=(dt)=>{ P.item.mag=30; P.ammo.medium=0; P.fireCd=0; o.mouse.l=true; for(let t=0;t<2;t+=dt) o.sim(dt,dt); o.mouse.l=false; return 30-P.item.mag; }; const a=shots(1/30), b=shots(1/120); ok('fire rate independent of frame rate', Math.abs(a-b)<=1, a+' vs '+b); }
{ const b=G.bots[0], w=G.world.houses[0]; b.resetBot('hard'); b.alive=true; b.mode='ground'; b.slots[0]={kind:'weapon',type:'ar',rarity:2,mag:30}; b.active=0; b.pos.set(P.pos.x,P.pos.y,P.pos.z+20); b.vel.set(0,0,0);
  b.target=P; b.losOk=false; b.lastSeen={x:b.pos.x+9,z:b.pos.z,t:G.time}; const cs=b.canSee; b.canSee=()=>false; b.decide(); ok('bots chase the last place they saw you, not you', b.goalKind==='chase' && Math.abs(b.goal.x-(b.lastSeen.x))<0.01); b.canSee=cs;
  b.slots=[{kind:'weapon',type:'shotgun',rarity:1,mag:5},{kind:'weapon',type:'ar',rarity:1,mag:30},null,null,null]; b.active=0; b.reloadT=0; b.swapT=-9; b.pickGun(40); const far=b.item.type; b.swapT=-9; b.pickGun(4); ok('bots pick a gun for the range', far==='ar' && b.item.type==='shotgun', far+' far, '+b.item.type+' close');
  b.target=null; b.heard=null; G.time=100; P.noiseT=-9; let heard=false; for(let i=0;i<40&&!heard;i++){ P.noiseT=-9; b.target=null; G.onShot(P); heard=!!b.heard; } ok('bots hear gunfire', heard); b.alive=false; b.mode='dead'; b.deadT=9; }
o.pause(true); ok('pause shows settings and freezes the match', G.phase==='paused' && document.getElementById('pause').contains(document.getElementById('sens'))); { const t=G.time; o.tick(10); ok('time stops while paused', G.time===t); } o.pause(false); ok('resume', G.phase==='play'); await wait(300);
document.getElementById('quit').click(); ok('settings return to the menu', document.getElementById('menu').contains(document.getElementById('sens')));

// ---- movement: slide, crouch, mantle; animation contacts
o.startMatch(); G.bots.forEach(b=>{b.alive=false;b.mode='dead';b.deadT=9;}); P.mode='ground'; P.noGravity=false; G.phase='play'; G.bus.t=1e3; home(); o.cam.yaw=0; o.cam.pitch=0; o.keys.add('KeyW'); o.keys.add('ShiftLeft'); o.tick(25); { const v0=Math.hypot(P.vel.x,P.vel.z); key('KeyC'); o.tick(4); const v1=Math.hypot(P.vel.x,P.vel.z), low=P.duck; ok('C while sprinting slides: faster and lower', P.slideT>0 && v1>v0+0.8 && low>0.25, v0.toFixed(1)+' to '+v1.toFixed(1)+' m/s'); o.tick(40); ok('slide ends on its own', P.slideT<=0); }
o.keys.delete('KeyW'); o.keys.delete('ShiftLeft'); o.tick(20); o.keys.add('KeyC'); o.tick(20); ok('holding C crouches', P.crouch && P.headPos.y-P.pos.y<1.4); o.keys.delete('KeyC'); o.tick(20); ok('stands back up', !P.crouch && P.duck<0.05);
{ const m2=await import('../js/physics.js'); home(); const c=m2.addCollider({minX:P.pos.x-2,maxX:P.pos.x+2,minY:P.pos.y-1,maxY:P.pos.y+1.9,minZ:P.pos.z+0.9,maxZ:P.pos.z+3,kind:'house'}); const y0=P.pos.y; o.keys.add('KeyW'); o.tick(6); o.keys.add('Space'); o.tick(24); o.keys.delete('Space'); o.keys.delete('KeyW'); o.tick(4); ok('jumping at a 1.9 m ledge climbs it', P.pos.y>y0+1.8, '+'+(P.pos.y-y0).toFixed(2)+' m'); m2.removeCollider(c); }
{ home(); P.give({kind:'weapon',type:'ar',rarity:1,mag:30}); key('Digit2'); o.tick(40); P.ch.root.updateMatrixWorld(true); const f=(n)=>{ const b=P.ch.bs.find(x=>x.name===n); return b.getWorldPosition(P.pos.clone()); }; const gun=P.ch.weapon.getWorldPosition(P.pos.clone()); ok('hands hold the gun', f('HandR').distanceTo(gun)<0.14 && (()=>{ const q=P.ch.weapon.getWorldQuaternion(P.ch.weapon.quaternion.clone()).invert(), l=f('HandL').sub(gun).applyQuaternion(q); return Math.hypot(l.x,l.y)<0.09 && l.z>0.05 && l.z<0.3; })(), f('HandR').distanceTo(gun).toFixed(2)+' / '+f('HandL').distanceTo(gun).toFixed(2)+' m'); ok('feet are on the ground', Math.abs(f('FootL').y-P.pos.y-0.1)<0.05 && Math.abs(f('FootR').y-P.pos.y-0.1)<0.05); }

// every two-storey house: door → upstairs → downstairs → round the staircase → onto the steps → out
{ o.startMatch(); G.bots.forEach(b=>{b.alive=false;b.mode='dead';b.deadT=9;}); P.mode='ground'; P.noGravity=false; G.phase='play'; P.pos.set(sx+2,40,sz+2); Object.assign(G.storm,{done:true,r:1e4,cx:0,cz:0,toR:1e4}); G.bus.t=1e3;
  const bad=[]; let legs=0; const b=G.bots[0];
  for(const h of G.world.houses){ if(!h.stair) continue; const s=h.stair, start=()=>{ b.pos.set(h.doorOut.x,h.y+0.5,h.doorOut.z); b.vel.set(0,0,0); b.transit=null; };
    b.resetBot('normal'); b.alive=true; b.mode='ground'; b.noGravity=false; b.decide=()=>{}; start();
    for(const [name,g] of [['up',{x:h.x0+1.5,y:s.top,z:h.z}],['down',{x:h.x0+1.5,y:h.y+0.15,z:h.z+0.5}],['behind stairs',{x:s.x,y:h.y+0.15,z:s.z1+1.2}],['on stairs',{x:s.x,y:h.y+2.2,z:(s.z0+s.z1)/2}],['out',{x:h.doorOut.x,z:h.doorOut.z}]]){
      b.goal={...g}; b.goalKind='wander'; legs++; let t=0; while(b.goal && t<14){ o.sim(1/30); t+=1/30; } if(b.goal){ bad.push(name+' @'+h.x+','+h.z+' stopped '+b.pos.toArray().map(v=>v.toFixed(1))); start(); } } }
  delete b.decide; b.alive=false; b.mode='dead'; b.deadT=9; ok('bots can use every staircase', legs>20 && !bad.length, (legs-bad.length)+'/'+legs+' routes'+(bad.length?': '+bad.slice(0,6).join('; '):'')); }

// ---- island-wide light: the baked sun map agrees with the world, and nothing blurs in play
{ const R=await import('../js/render.js'); const d=R.L.tFar.value.image.data, N=2048; let lit=0, wrong=0, n=0; const V3=P.pos.clone(); const depth=(x,y)=>{ const i=(y*N+x)*4; return d[i]/256+d[i+1]/65536+d[i+2]/16777216; };
  for(let i=0;i<400;i++){ const x=Math.sin(i*7.1)*150, z=Math.cos(i*3.7)*150, y=TT.terrainHeight(x,z)+0.3; if(y<2) continue; const q=V3.set(x,y,z).clone().applyMatrix4(R.L.uFar.value).multiplyScalar(0.5).addScalar(0.5), sun=depth(Math.floor(q.x*N),Math.floor(q.y*N))+0.0016>=q.z; const h=m.rayWorld(x,y,z,R.SUN.x,R.SUN.y,R.SUN.z,120); if(h&&h.collider&&h.collider.kind==='node') continue; n++; if(sun) lit++; if(sun===!!h) wrong++; }
  ok('baked island shadows match the world', n>150 && lit>n*0.4 && wrong/n<0.12, lit+' lit of '+n+', '+wrong+' disagree'); }

// ---- Auto graphics: real frame times in, quality out
{ const run=(ms,n)=>{ for(let i=0;i<n;i++) o.autoQuality(ms/1000); }, was=G.settings.quality; G.settings.quality='auto'; G.phase='menu'; o.setDrawing(true);
  o.setAutoLevel('high'); run(16,600); const smooth=o.quality; o.setAutoLevel('high'); run(400,14); const crawl=o.quality; o.setAutoLevel('high'); run(33,95); const meh=o.quality; o.setDrawing(false); G.settings.quality=was; o.setAutoLevel('low');
  ok('Auto graphics: stays at 60 fps, eases down at 30, drops to Low at 2', smooth==='high'&&meh==='medium'&&crawl==='low', [smooth,meh,crawl].join(', ')); }

const times=[]; for(let k=0;k<3;k++){ o.startMatch(); P.takeDamage=()=>0; o.sim(450); times.push(G.phase==='end'?Math.round(G.time)+'s':'STUCK('+G.phase+','+G.alive+')'); delete P.takeDamage; }
await new Promise(r=>setTimeout(r,800));
ok('3 full matches end in victory', times.every(x=>x.endsWith('s')) && document.getElementById('end-title').textContent==='Last one standing', times.join(', '));
ok('no JS errors', errs.length===0, errs.join(' | '));
window.__qa = R.join('\n');
})();
