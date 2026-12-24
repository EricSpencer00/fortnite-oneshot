// Look of the island: one sky function drives the backdrop, the fog, reflections and
// water, so everything sits in the same late-afternoon air. HDR → bloom → grade.
import * as THREE from 'three';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { ShaderPass } from 'three/addons/postprocessing/ShaderPass.js';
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

const Final = {
  uniforms: { tDiffuse: { value: null }, uSun: { value: new THREE.Vector3() }, uAspect: { value: 1.7 }, uTime: { value: 0 }, uStorm: { value: 0 }, uHurt: { value: 0 }, uPx: { value: new THREE.Vector2() }, uExp: { value: 1.02 } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }',
  fragmentShader: `varying vec2 vUv; uniform sampler2D tDiffuse; uniform vec3 uSun; uniform float uAspect, uTime, uStorm, uHurt, uExp; uniform vec2 uPx;
    vec3 aces(vec3 v){ // Hill's fit, keeps warm highlights from going neon
      v = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777) * v;
      v = (v * (v + 0.0245786) - 0.000090537) / (v * (0.983729 * v + 0.4329510) + 0.238081);
      return clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602) * v, 0.0, 1.0); }
    void main(){
      vec3 c = texture2D(tDiffuse, vUv).rgb;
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
  let comp = null, fin = null, q = '', W = 1, H = 1, bloom = null; const tmp = new THREE.Vector3(), f = new THREE.Vector3();
  return {
    grade: { storm: 0, hurt: 0 },
    configure(quality, w, h) {
      const dpr = renderer.getPixelRatio(); W = w; H = h;
      if (q !== quality || !comp) {
        if (comp) { comp.renderTarget1.dispose(); comp.renderTarget2.dispose(); if (bloom) bloom.dispose(); fin.dispose(); }
        q = quality;
        comp = new EffectComposer(renderer, new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: quality === 'low' ? 0 : quality === 'medium' ? 2 : 4 }));
        comp.addPass(new RenderPass(scene, camera));
        bloom = null; if (quality !== 'low') { bloom = new UnrealBloomPass(new THREE.Vector2(w / 2, h / 2), 0.26, 0.55, 1.05); comp.addPass(bloom); }
        fin = new ShaderPass(Final); if (quality !== 'low') fin.material.defines.SHAFTS = 1; comp.addPass(fin);
      }
      comp.setPixelRatio(dpr); comp.setSize(w, h); fin.uniforms.uPx.value.set(1 / (w * dpr), 1 / (h * dpr)); fin.uniforms.uAspect.value = w / h;
    },
    render(time) {
      const u = fin.uniforms; u.uTime.value = time % 61; u.uStorm.value = this.grade.storm; u.uHurt.value = this.grade.hurt;
      camera.getWorldDirection(f); const k = f.dot(SUN); tmp.copy(camera.position).addScaledVector(SUN, 900).project(camera);
      const off = Math.max(Math.abs(tmp.x), Math.abs(tmp.y)); u.uSun.value.set(tmp.x * 0.5 + 0.5, tmp.y * 0.5 + 0.5, k > 0 ? Math.max(0, 1 - Math.max(0, off - 0.9) * 1.6) : 0);
      renderer.info.reset(); comp.render();
    },
  };
}
