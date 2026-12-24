// The air itself: sunlit motes and seeds drifting around the camera, and gulls over the bay.
// Everything moves in the vertex shader.
import * as THREE from 'three';
import { SUN, SKY_GLSL } from './render.js';

export function makeAtmosphere(scene) {
  const N = 900, P = new Float32Array(N * 3), g = new THREE.BufferGeometry(); for (let i = 0; i < N * 3; i++) P[i] = Math.random(); g.setAttribute('position', new THREE.BufferAttribute(P, 3));
  const u = { uTime: { value: 0 }, uH: { value: 700 } }, S = `vec3(${SUN.x.toFixed(4)}, ${SUN.y.toFixed(4)}, ${SUN.z.toFixed(4)})`;
  const motes = new THREE.Points(g, new THREE.ShaderMaterial({ uniforms: u, transparent: true, depthWrite: false, blending: THREE.AdditiveBlending,
    vertexShader: `uniform float uTime, uH; varying float vA; void main(){ float R = 22.0; vec3 p = position * R + vec3(uTime * 0.5 + sin(uTime * 0.6 + position.y * 30.0) * 0.5, sin(uTime * 0.35 + position.x * 40.0) * 0.6, uTime * 0.22); p = mod(p - cameraPosition, R) - R * 0.5; vec3 w = cameraPosition + p; float d = length(p); vA = smoothstep(R * 0.5, R * 0.3, d) * smoothstep(0.5, 1.8, d) * (0.25 + 1.8 * pow(max(dot(normalize(p), ${S}), 0.0), 4.0)) * (0.5 + 0.5 * sin(uTime * 2.0 + position.z * 60.0)); gl_Position = projectionMatrix * viewMatrix * vec4(w, 1.0); gl_PointSize = uH * (0.010 + 0.014 * position.x) / gl_Position.w; }`,
    fragmentShader: 'varying float vA; void main(){ float r = length(gl_PointCoord - 0.5); gl_FragColor = vec4(vec3(1.5, 1.05, 0.6) * vA * smoothstep(0.5, 0.0, r) * 0.55, 1.0); }' }));
  motes.frustumCulled = false; scene.add(motes);

  // gulls: two hinged wings each
  const M = 26, B = new THREE.InstancedBufferGeometry(); B.setAttribute('position', new THREE.Float32BufferAttribute([0, 0, 0.28, 0, 0, -0.3, 0.62, 0, 0.12, 0.62, 0, 0.12, 0, 0, -0.3, 0.62, 0, -0.1, 0.62, 0, 0.12, 0.62, 0, -0.1, 1.25, 0, -0.18, 0, 0, 0.28, -0.62, 0, 0.12, 0, 0, -0.3, -0.62, 0, 0.12, -0.62, 0, -0.1, 0, 0, -0.3, -0.62, 0, 0.12, -1.25, 0, -0.18, -0.62, 0, -0.1], 3));
  const a = new Float32Array(M * 4); for (let i = 0; i < M; i++) a.set([Math.random() * 6.28, 60 + Math.random() * 190, 26 + Math.random() * 40, Math.random()], i * 4); B.setAttribute('a', new THREE.InstancedBufferAttribute(a, 4)); B.instanceCount = M;
  const gulls = new THREE.Mesh(B, new THREE.ShaderMaterial({ uniforms: { uTime: u.uTime }, side: THREE.DoubleSide,
    vertexShader: 'uniform float uTime; attribute vec4 a; varying vec3 vR; varying float vT; void main(){ float s = 0.055 + a.w * 0.04, th = a.x + uTime * s; vec2 c = vec2(cos(a.w * 40.0), sin(a.w * 40.0)) * 70.0; vec3 o = vec3(c.x + cos(th) * a.y, a.z + sin(uTime * 0.3 + a.x) * 4.0, c.y + sin(th) * a.y); vec3 f = normalize(vec3(-sin(th), 0.0, cos(th))), r = vec3(f.z, 0.0, -f.x); float glide = smoothstep(-0.2, 0.5, sin(uTime * 0.4 + a.x * 5.0)); float fl = sin(uTime * 8.0 + a.x * 9.0) * glide * 0.55 + 0.16; float k = abs(position.x); vec3 p = o + r * position.x * (1.0 - abs(fl) * 0.2) + f * position.z + vec3(0.0, k * fl - max(k - 0.62, 0.0) * fl * 1.2 + position.x * 0.25, 0.0); vT = k; vR = p - cameraPosition; gl_Position = projectionMatrix * viewMatrix * vec4(p, 1.0); }',
    fragmentShader: `varying vec3 vR; varying float vT; ${SKY_GLSL} void main(){ vec3 c = mix(vec3(0.85, 0.78, 0.70), vec3(0.16), smoothstep(0.95, 1.1, vT)); float d = length(vR), k = 1.0 - exp(-d * 0.0017); gl_FragColor = vec4(mix(c, skyAir(normalize(vR)), k * k), 1.0); }` }));
  gulls.frustumCulled = false; scene.add(gulls);
  return { update(t, dt, cam) { u.uTime.value = t; u.uH.value = innerHeight; void dt; void cam; } };
}
