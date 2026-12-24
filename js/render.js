// Look of the island: one sky function drives the backdrop, the fog, reflections and
// water, so everything sits in the same late-afternoon air. HDR → bloom → grade.
import * as THREE from 'three';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';

export const SUN = new THREE.Vector3(-0.66, 0.36, 0.62).normalize();
const sunGL = `vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})`;

// linear HDR radiance of the sky without clouds
export const SKY_GLSL = `
  vec3 skyAir(vec3 d) {
    float s = max(dot(d, ${sunGL}), 0.0), y = max(d.y, 0.0);
    vec3 c = mix(vec3(0.86, 0.76, 0.64), vec3(0.16, 0.45, 0.82), 1.0 - exp(-y * 5.0));
    c = mix(c, vec3(0.05, 0.21, 0.56), smoothstep(0.25, 1.0, y));
    c = mix(c, vec3(1.95, 1.18, 0.56), pow(s, 4.0) * 0.62 * exp(-y * 1.5));
    c = mix(c, vec3(0.52, 0.74, 0.92), (1.0 - s) * 0.55 * exp(-y * 6.0));
    return c + vec3(1.0, 0.62, 0.28) * pow(s, 40.0) * 1.1;
  }`;

// Aerial perspective replaces three's flat fog everywhere, built-in materials included.
export function installAir() {
  const C = THREE.ShaderChunk;
  C.fog_pars_vertex = '#ifdef USE_FOG\n varying vec3 vAir;\n#endif';
  C.fog_vertex = '#ifdef USE_FOG\n vAir = transpose(mat3(viewMatrix)) * mvPosition.xyz;\n#endif';
  C.fog_pars_fragment = `#ifdef USE_FOG
    uniform vec3 fogColor; varying vec3 vAir;
    #ifdef FOG_EXP2
      uniform float fogDensity;
    #else
      uniform float fogNear; uniform float fogFar;
    #endif
    ${SKY_GLSL}
    vec3 applyAir(vec3 c, vec3 ray) {
      float dist = length(ray); vec3 d = ray / max(dist, 1e-3);
      float low = exp(-max(cameraPosition.y + ray.y * 0.5, 0.0) * 0.012); // haze pools near the sea
      float a = 1.0 - exp(-dist * fogDensity * mix(0.55, 1.35, low));
      return mix(c, skyAir(normalize(vec3(d.x, max(d.y, 0.03), d.z))) * 0.92, a * a * (1.4 - 0.4 * a));
    }
  #endif`;
  C.fog_fragment = '#ifdef USE_FOG\n gl_FragColor.rgb = applyAir(gl_FragColor.rgb, vAir);\n#endif';
}

export function makeSky(scene, renderer) {
  const mat = new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { uTime: { value: 0 }, uStorm: { value: 0 }, uDisc: { value: 1 } },
    vertexShader: 'varying vec3 vD; void main(){ vD = position; vec4 p = projectionMatrix * vec4(mat3(viewMatrix) * position, 1.0); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform float uTime, uDisc, uStorm; ${SKY_GLSL}
      float h(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
      float n(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i), h(i+vec2(1,0)), f.x), mix(h(i+vec2(0,1)), h(i+vec2(1,1)), f.x), f.y); }
      float fbm(vec2 p){ float a = 0.5, s = 0.0; for (int i = 0; i < 6; i++) { s += a * n(p); p = mat2(1.6, 1.2, -1.2, 1.6) * p; a *= 0.5; } return s; }
      void main(){
        vec3 d = normalize(vD), S = ${sunGL}; vec3 c = skyAir(d); float sd = max(dot(d, S), 0.0);
        c += vec3(9.0, 6.2, 3.4) * smoothstep(0.99925, 0.9996, sd) * uDisc;
        if (d.y > 0.015) {
          // two decks: streaked high cirrus and a broken lower layer lit from the sun side
          vec2 q = d.xz / (d.y + 0.10); float t = uTime * 0.004;
          float ci = smoothstep(0.42, 0.85, fbm(q * vec2(0.5, 1.7) + vec2(t * 2.0, 7.0))) * 0.45;
          c = mix(c, vec3(1.25, 1.06, 0.92), ci * smoothstep(0.04, 0.3, d.y));
          vec2 p = q * 0.85 + vec2(t, -t); float a = fbm(p + 3.0), b = fbm(p + 3.0 + S.xz * 0.16); float cov = smoothstep(0.52, 0.70, a);
          vec3 lit = mix(vec3(0.66, 0.68, 0.78), vec3(1.85, 1.50, 1.18), clamp((a - b) * 5.0 + 0.55, 0.0, 1.0)); lit += vec3(1.4, 0.8, 0.4) * pow(sd, 8.0) * (1.0 - cov) * 0.8;
          c = mix(c, lit, cov * smoothstep(0.03, 0.16, d.y) * 0.92);
        }
        gl_FragColor = vec4(c, 1.0);
      }`,
  });
  const sky = new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), mat); sky.frustumCulled = false; sky.renderOrder = -10;
  // image-based light from the same sky, with warm ground bounce below the horizon
  const es = new THREE.Scene(), em = mat.clone(); em.uniforms.uDisc.value = 0; em.vertexShader = 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0); }'; em.depthTest = false;
  em.fragmentShader = em.fragmentShader.replace('gl_FragColor = vec4(c, 1.0);', 'if (d.y < 0.0) c = mix(c, vec3(0.34, 0.27, 0.16), smoothstep(0.0, -0.12, d.y)); gl_FragColor = vec4(c, 1.0);');
  es.add(new THREE.Mesh(sky.geometry, em));
  const pm = new THREE.PMREMGenerator(renderer); scene.environment = pm.fromScene(es, 0, 0.1, 50).texture; scene.environmentIntensity = 0.62; pm.dispose();
  scene.add(sky);
  return sky;
}


// ------------------------------------------------------------------ light on everything
// Beyond the live shadow map the whole island is covered by one map baked at load, and
// drifting cloud shadows cross both. Every lit material opts in through lit().
export const L = { tFar: { value: null }, uFar: { value: new THREE.Matrix4() }, uFarOn: { value: 0 }, tDetail: { value: null }, tCloth: { value: null }, uTime: { value: 0 } };
export const LIGHT_GLSL = `
  uniform sampler2D tFar, tDetail; uniform mat4 uFar; uniform float uFarOn, uTime;
  float farTap(vec2 uv, float z) { vec4 t = texture2D(tFar, uv); return step(z, dot(t, vec4(255.0 / 256.0, 255.0 / 65536.0, 255.0 / 16777216.0, 0.0)) + 0.0016); }
  float farSun(vec3 wp) {
    vec3 p = (uFar * vec4(wp, 1.0)).xyz * 0.5 + 0.5; if (uFarOn < 0.5 || p.x < 0.002 || p.y < 0.002 || p.x > 0.998 || p.y > 0.998) return 1.0;
    if (uFarOn > 1.5) return farTap(p.xy, p.z);
    vec2 g = p.xy * 2048.0 - 0.5, f = fract(g), b = (floor(g) + 0.5) / 2048.0; float e = 1.0 / 2048.0;
    return mix(mix(farTap(b, p.z), farTap(b + vec2(e, 0.0), p.z), f.x), mix(farTap(b + vec2(0.0, e), p.z), farTap(b + e, p.z), f.x), f.y);
  }
  float cloudSun(vec3 wp) { vec2 q = (wp.xz + wp.y * vec2(${(-SUN.x / SUN.y).toFixed(3)}, ${(-SUN.z / SUN.y).toFixed(3)})) * 0.0017 + uTime * vec2(0.0011, -0.0008); return mix(0.42, 1.0, smoothstep(0.40, 0.56, texture2D(tDetail, q).r)); }`;
export function lit(sh) {
  sh.uniforms.tFar = L.tFar; sh.uniforms.uFar = L.uFar; sh.uniforms.uFarOn = L.uFarOn; sh.uniforms.tDetail = L.tDetail; if (!sh.uniforms.uTime) sh.uniforms.uTime = L.uTime;
  const chunk = THREE.ShaderChunk.lights_fragment_begin.replace('directLight.color *= ( directLight.visible && receiveShadow ) ? getShadow( directionalShadowMap[ i ], directionalLightShadow.shadowMapSize, directionalLightShadow.shadowIntensity, directionalLightShadow.shadowBias, directionalLightShadow.shadowRadius, vDirectionalShadowCoord[ i ] ) : 1.0;',
    (m) => `${m}\n#ifdef USE_FOG\n { vec3 lwp = cameraPosition + vAir; directLight.color *= cloudSun(lwp) * mix(1.0, farSun(lwp), uFarOn > 1.5 ? 1.0 : smoothstep(34.0, 52.0, length(vAir))); }\n#endif`);
  sh.fragmentShader = sh.fragmentShader.replace('#include <fog_pars_fragment>', `#include <fog_pars_fragment>\n${LIGHT_GLSL.replace('uniform float uFarOn, uTime;', /uniform float uTime/.test(sh.fragmentShader) ? 'uniform float uFarOn;' : 'uniform float uFarOn, uTime;')}`).replace('#include <lights_fragment_begin>', chunk);
}
export function bakeFarShadow(renderer, scene, hide) {
  const N = 2048, R = 330, cam = new THREE.OrthographicCamera(-R, R, R * 0.72, -R * 0.72, 10, 1100); cam.position.copy(SUN).multiplyScalar(560); cam.lookAt(0, 0, 0); cam.updateMatrixWorld();
  const rt = new THREE.WebGLRenderTarget(N, N, { minFilter: THREE.NearestFilter, magFilter: THREE.NearestFilter });
  const mat = new THREE.ShaderMaterial({ side: THREE.DoubleSide, vertexShader: 'void main(){ vec4 p = vec4(position, 1.0);\n#ifdef USE_INSTANCING\n p = instanceMatrix * p;\n#endif\n gl_Position = projectionMatrix * modelViewMatrix * p; }', fragmentShader: 'void main(){ float z = min(gl_FragCoord.z, 0.99999); vec3 e = fract(z * vec3(1.0, 256.0, 65536.0)); e.xy -= e.yz / 256.0; gl_FragColor = vec4(e * 256.0 / 255.0, 1.0); }' });
  const off = []; scene.traverse((o) => { if (o.visible && (o.isMesh || o.isSprite || o.isPoints) && hide(o)) { o.visible = false; off.push(o); } });
  const env = scene.environment, sm = renderer.shadowMap.enabled, cc = renderer.getClearColor(new THREE.Color()), ca = renderer.getClearAlpha(), buf = new Uint8Array(N * N * 4);
  scene.overrideMaterial = mat; renderer.shadowMap.enabled = false; renderer.setClearColor(0xffffff, 1); renderer.setRenderTarget(rt); renderer.clear(); renderer.render(scene, cam); renderer.readRenderTargetPixels(rt, 0, 0, N, N, buf);
  renderer.setRenderTarget(null); renderer.setClearColor(cc, ca); renderer.shadowMap.enabled = sm; scene.overrideMaterial = null; scene.environment = env; for (const o of off) o.visible = true; rt.dispose(); mat.dispose();
  const t = new THREE.DataTexture(buf, N, N, THREE.RGBAFormat); t.minFilter = t.magFilter = THREE.NearestFilter; t.needsUpdate = true;
  L.tFar.value = t; L.uFar.value.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); L.uFarOn.value = farMode;
}
// Low has no live shadow map: the baked one covers everything there, one sample each
let farMode = 1;
export function setFarMode(low) { farMode = low ? 2 : 1; if (L.tFar.value) L.uFarOn.value = farMode; }

// ------------------------------------------------------------------ frame
const VS = 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }';
const VIEW = `uniform sampler2D tDepth; uniform mat4 uInv, uProj; uniform vec2 uPx;
  vec3 at(vec2 uv) { float z = texture2D(tDepth, uv).r; vec4 p = uInv * vec4(vec3(uv, z) * 2.0 - 1.0, 1.0); return p.xyz / p.w; }`;
// Horizon-style ambient occlusion (r) and a short march toward the sun for contact shadows (g)
const AO = { uniforms: { tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() }, uSunV: { value: new THREE.Vector3() }, uSeed: { value: 0 } }, vertexShader: VS, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; ${VIEW} uniform vec3 uSunV; uniform float uSeed;
    float ign(vec2 p) { return fract(52.9829189 * fract(dot(p, vec2(0.06711056, 0.00583715)))); }
    void main() {
      float dz = texture2D(tDepth, vUv).r; if (dz >= 0.99999) { gl_FragColor = vec4(1.0, 1.0, 1.0, 1.0); return; }
      vec3 p = at(vUv), r = at(vUv + vec2(uPx.x, 0.0)) - p, l = p - at(vUv - vec2(uPx.x, 0.0)), u = at(vUv + vec2(0.0, uPx.y)) - p, d = p - at(vUv - vec2(0.0, uPx.y));
      vec3 n = normalize(cross(abs(r.z) < abs(l.z) ? r : l, abs(u.z) < abs(d.z) ? u : d)); float dist = -p.z; p += n * (0.004 + dist * 0.0012);
      float j = ign(gl_FragCoord.xy + uSeed), occ = 0.0, wide = clamp(uProj[1][1] * 0.5 / dist, 0.004, 0.24), near = 0.0;
      for (int i = 0; i < DIRS; i++) {
        float a = (float(i) + j) * 6.28318 / float(DIRS); vec2 dir = vec2(cos(a) * uPx.x / uPx.y, sin(a));
        float h = 0.0;
        for (int k = 0; k < STEPS; k++) { float t = (float(k) + 0.35 + 0.6 * fract(j * 7.13)) / float(STEPS); vec3 s = at(vUv + dir * wide * 1.5 * t * t) - p; float L2 = dot(s, s), L1 = sqrt(L2); h = max(h, max(dot(s, n) / L1 - 0.10, 0.0) * (1.0 - smoothstep(0.35, 1.7, L1))); }
        occ += h;
      }
      float ao = pow(clamp(1.0 - occ / float(DIRS) * 1.25, 0.0, 1.0), 1.5);
      float sun = 1.0; float reach = min(0.55, 0.12 + dist * 0.02); vec3 st = uSunV * reach / 10.0, q = p + st * j;
      if (dist < 45.0 && dot(n, uSunV) > 0.0) for (int i = 0; i < 10; i++) { q += st; vec4 c = uProj * vec4(q, 1.0); vec2 uv = c.xy / c.w * 0.5 + 0.5; if (uv.x < 0.0 || uv.y < 0.0 || uv.x > 1.0 || uv.y > 1.0) break; float dd = at(uv).z - q.z; if (dd > 0.012 + dist * 0.0015 && dd < 0.22) { sun = float(i) / 14.0; break; } }
      gl_FragColor = vec4(mix(ao, 1.0, smoothstep(70.0, 160.0, dist)), mix(sun, 1.0, smoothstep(25.0, 45.0, dist)), 1.0, 1.0);
    }` };
const Mix = { uniforms: { tScene: { value: null }, tAO: { value: null }, tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uProj: { value: new THREE.Matrix4() }, uPx: { value: new THREE.Vector2() } }, vertexShader: VS, depthTest: false, depthWrite: false,
  fragmentShader: `varying vec2 vUv; uniform sampler2D tScene, tAO; ${VIEW}
    void main() {
      vec4 c = texture2D(tScene, vUv); float z = at(vUv).z; vec2 s = vec2(0.0); float w = 0.0;
      for (int y = -2; y <= 2; y++) for (int x = -2; x <= 2; x++) { vec2 uv = vUv + vec2(float(x), float(y)) * uPx; float k = exp(-abs(at(uv).z - z) * 10.0 / (1.0 - z * 0.12)) + 1e-4; s += texture2D(tAO, uv).rg * k; w += k; }
      s /= w; float lum = dot(c.rgb, vec3(0.3, 0.6, 0.1));
      vec3 ao = mix(vec3(s.r), pow(vec3(s.r), vec3(0.62, 0.80, 1.0)), 0.8);          // bounce light keeps creases warm
      ao = mix(ao, vec3(1.0), smoothstep(1.4, 3.0, lum));
      gl_FragColor = vec4(c.rgb * ao * mix(0.52, 1.0, mix(s.g, 1.0, smoothstep(1.4, 3.0, lum))), 1.0);
    }` };

const Final = {
  uniforms: { tDiffuse: { value: null }, tDepth: { value: null }, uInv: { value: new THREE.Matrix4() }, uDof: { value: new THREE.Vector2(3, 0) }, uSun: { value: new THREE.Vector3() }, uAspect: { value: 1.7 }, uTime: { value: 0 }, uStorm: { value: 0 }, uHurt: { value: 0 }, uPx: { value: new THREE.Vector2() }, uExp: { value: 1.02 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec3 uSun; uniform float uAspect, uTime, uStorm, uHurt, uExp; uniform vec2 uPx, uDof;
    #ifdef DEPTH
    uniform sampler2D tDepth; uniform mat4 uInv; float dep(vec2 uv) { vec4 p = uInv * vec4(vec3(uv, texture2D(tDepth, uv).r) * 2.0 - 1.0, 1.0); return -p.z / p.w; }
    #endif
    vec3 aces(vec3 v){ // Hill's fit, keeps warm highlights from going neon
      v = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777) * v;
      v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
      return clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602) * v, 0.0, 1.0); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
      #ifdef DEPTH
      if (uDof.y > 0.0) { // portrait lens on the title screen and while aiming
        float z0 = dep(vUv), coc = clamp(abs(z0 - uDof.x) / z0 - 0.08, 0.0, 1.0) * uDof.y; vec3 s = c; float w = 1.0;
        for (int i = 1; i < 40; i++) { float a = float(i) * 2.39996, r = sqrt(float(i) / 40.0); vec2 uv = vUv + vec2(cos(a) / uAspect, sin(a)) * r * coc; float zi = dep(uv), ci = clamp(abs(zi - uDof.x) / zi - 0.08, 0.0, 1.0) * uDof.y; float k = zi > z0 ? 1.0 : smoothstep(0.0, 0.003, ci - r * coc); vec3 t = min(texture2D(tDiffuse, uv).rgb, 8.0); k *= 1.0 + dot(t, vec3(0.33)) * 0.6; s += t * k; w += k; }
        c = s / w;
      }
      #endif
      vec3 bl = texture2D(tDiffuse, vUv + vec2(uPx.x, 0.0)).rgb + texture2D(tDiffuse, vUv - vec2(uPx.x, 0.0)).rgb + texture2D(tDiffuse, vUv + vec2(0.0, uPx.y)).rgb + texture2D(tDiffuse, vUv - vec2(0.0, uPx.y)).rgb;
      c = max(c + clamp((c * 4.0 - bl) * 0.10, -0.12, 0.12), 0.0);
      #ifdef SHAFTS
      if (uSun.z > 0.0) {
        vec2 dv = (uSun.xy - vUv) / 20.0; vec2 p = vUv; float j = fract(sin(dot(vUv, vec2(12.9898, 78.233)) + uTime) * 43758.5453); p += dv * j; float w = 1.0; vec3 g = vec3(0.0);
        for (int i = 0; i < 18; i++) { vec3 s = texture2D(tDiffuse, p).rgb; g += min(max(s - 1.05, 0.0), 1.6) * w; w *= 0.93; p += dv; }
        c += g * 0.028 * uSun.z * vec3(1.0, 0.82, 0.6);
      }
      #endif
      vec2 q = (vUv - 0.5) * vec2(uAspect / 1.7, 1.0); float v = dot(q, q);
      c = mix(c, vec3(dot(c, vec3(0.3, 0.5, 0.2))) * vec3(0.92, 0.62, 1.25), uStorm * (0.35 + v));
      c = aces(c * uExp * 1.25);
      c = pow(c, vec3(1.0 / 2.2));
      float l = dot(c, vec3(0.3, 0.59, 0.11));
      c = mix(vec3(l), c, 1.10); c += mix(vec3(-0.010, 0.006, 0.022), vec3(0.018, 0.006, -0.016), smoothstep(0.1, 0.8, l)); // teal shade, amber light
      c *= 1.0 - v * 0.42; c = mix(c, vec3(0.55, 0.04, 0.02), uHurt * smoothstep(0.10, 0.55, v));
      c += (fract(sin(dot(vUv * 913.0, vec2(12.9898, 78.233)) + uTime) * 43758.5453) - 0.5) / 170.0;
      gl_FragColor = vec4(c, 1.0);
    }`,
};

export function makePipeline(renderer, scene, camera) {
  renderer.info.autoReset = false; // count every pass of a frame, not just the last
  let main = null, aoT = null, mixT = null, bloom = null, q = '', W = 1, H = 1; const tmp = new THREE.Vector3(), f = new THREE.Vector3();
  const quadCam = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1), quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2)); quad.frustumCulled = false; const qs = new THREE.Scene(); qs.add(quad);
  const mk = (d) => new THREE.ShaderMaterial({ ...d, uniforms: THREE.UniformsUtils.clone(d.uniforms), defines: {}, depthTest: false, depthWrite: false });
  const mAO = mk(AO), mMix = mk(Mix), mFin = mk(Final), draw = (m, t) => { quad.material = m; renderer.setRenderTarget(t); renderer.render(qs, quadCam); };
  const free = () => { for (const t of [main, aoT, mixT]) if (t) { if (t.depthTexture) t.depthTexture.dispose(); t.dispose(); } if (bloom) bloom.dispose(); main = aoT = mixT = bloom = null; };
  return {
    grade: { storm: 0, hurt: 0 }, dof: { focus: 3, amount: 0 },
    configure(quality, w, h) {
      const k = renderer.getPixelRatio(), pw = Math.max(1, Math.round(w * k)), ph = Math.max(1, Math.round(h * k)); if (main && q === quality && W === pw && H === ph) return;
      free(); q = quality; W = pw; H = ph; const deep = q !== 'low', HF = { type: THREE.HalfFloatType };
      main = new THREE.WebGLRenderTarget(pw, ph, { ...HF, samples: q === 'low' ? 0 : q === 'medium' ? 2 : 4 });
      if (deep) {
        main.depthTexture = new THREE.DepthTexture(pw, ph, THREE.UnsignedIntType); const s = q === 'ultra' ? 1 : 2; aoT = new THREE.WebGLRenderTarget(Math.ceil(pw / s), Math.ceil(ph / s), { depthBuffer: false }); mixT = new THREE.WebGLRenderTarget(pw, ph, { ...HF, depthBuffer: false });
        bloom = new UnrealBloomPass(new THREE.Vector2(pw / 2, ph / 2), 0.24, 0.6, 1.1); bloom.setSize(pw, ph);
        mAO.defines = { DIRS: q === 'ultra' ? 6 : q === 'high' ? 4 : 3, STEPS: q === 'medium' ? 3 : 5 }; mAO.uniforms.tDepth.value = mMix.uniforms.tDepth.value = mFin.uniforms.tDepth.value = main.depthTexture; mAO.uniforms.uPx.value.set(1 / aoT.width, 1 / aoT.height); mMix.uniforms.uPx.value.copy(mAO.uniforms.uPx.value); mMix.uniforms.tScene.value = main.texture; mMix.uniforms.tAO.value = aoT.texture;
      }
      mFin.defines = deep ? { SHAFTS: 1, DEPTH: 1 } : {}; mAO.needsUpdate = mFin.needsUpdate = true; mFin.uniforms.uPx.value.set(1 / pw, 1 / ph); mFin.uniforms.uAspect.value = w / h;
    },
    render(time) {
      renderer.info.reset(); L.uTime.value = time; renderer.setRenderTarget(main); renderer.clear(); renderer.render(scene, camera); let out = main;
      if (aoT) {
        for (const m of [mAO, mMix]) { m.uniforms.uInv.value.copy(camera.projectionMatrixInverse); m.uniforms.uProj.value.copy(camera.projectionMatrix); } mAO.uniforms.uSunV.value.copy(SUN).transformDirection(camera.matrixWorldInverse);
        draw(mAO, aoT); draw(mMix, mixT); out = mixT; bloom.render(renderer, null, mixT, 0, false);
      }
      const u = mFin.uniforms; u.tDiffuse.value = out.texture; u.uInv.value.copy(camera.projectionMatrixInverse); u.uDof.value.set(this.dof.focus, this.dof.amount); u.uTime.value = time % 61; u.uStorm.value = this.grade.storm; u.uHurt.value = this.grade.hurt;
      camera.getWorldDirection(f); const k = f.dot(SUN); tmp.copy(camera.position).addScaledVector(SUN, 900).project(camera);
      const off = Math.max(Math.abs(tmp.x), Math.abs(tmp.y)); u.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, k > 0 ? Math.max(0, 1 - Math.max(0, off - 0.9) * 1.6) : 0);
      draw(mFin, null);
    },
  };
}
