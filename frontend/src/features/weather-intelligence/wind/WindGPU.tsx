/**
 * WindGPU.tsx — GPU FBO ping-pong wind particle simulation.
 * 16 384 particles (128×128 render targets) updated entirely on the GPU.
 *
 * Architecture:
 *   1. Simulation pass  — PlaneGeometry(2,2) fullscreen quad, renders
 *      updated lat/lng/age into a WebGLRenderTarget (ping-pong).
 *   2. Render pass      — Points geometry reads position RT texture via
 *      aUV attribute, converts to 3-D sphere coords in the vertex shader.
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GlobeMethods } from 'react-globe.gl';
import type { WindGrid } from './windUtils';
import { buildWindTexture } from '../utils/dataTexture';

// ── Constants ──────────────────────────────────────────────────────────────────
const SIM_W          = 128;
const SIM_H          = 128;
const PARTICLE_COUNT = SIM_W * SIM_H; // 16 384
const GLOBE_RADIUS   = 101.5;

// ── Simulation vertex shader ───────────────────────────────────────────────────
const SIM_VERT = /* glsl */ `
precision highp float;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// ── Simulation fragment shader ─────────────────────────────────────────────────
const SIM_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uPositions;
uniform sampler2D uWindField;
uniform float     uDelta;
uniform float     uTime;

varying vec2 vUv;

// ── PRNG (hash-based, no trig) ──
float hash(vec2 p) {
  p = fract(p * vec2(443.897, 441.423));
  p += dot(p, p + 19.19);
  return fract(p.x * p.y);
}

float rand2(vec2 seed) {
  return hash(seed + vec2(uTime * 0.001, uTime * 0.00137));
}

void main() {
  vec2 uv   = gl_FragCoord.xy / vec2(${SIM_W}.0, ${SIM_H}.0);
  vec4 state = texture2D(uPositions, uv);

  // Decode
  // x = latN  0-1 → lat  -75 .. +80
  // y = lngN  0-1 → lng -180 .. +180
  // z = age   0-1 normalised by maxAge
  // w = maxAge in same 0-1 scale (stored as 0-1 fraction of 1 unit)
  float latN   = state.x;
  float lngN   = state.y;
  float age    = state.z;
  float maxAge = state.w;

  float lat = latN * 155.0 - 75.0;   // -75 .. +80
  float lng = lngN * 360.0 - 180.0;  // -180 .. +180

  // Increment age
  age += uDelta * 0.28;

  bool reset = age >= maxAge || lat < -76.0 || lat > 81.0;

  if (reset) {
    // Randomise new position
    vec2 seed  = uv + vec2(uTime * 0.013, uTime * 0.0073);
    float rLat = (rand2(seed)                 * 155.0) - 75.0;
    float rLng = (rand2(seed + vec2(1.3,2.7)) * 360.0) - 180.0;
    latN   = (rLat + 75.0) / 155.0;
    lngN   = (rLng + 180.0) / 360.0;
    age    = 0.0;
    maxAge = 0.3 + rand2(seed + vec2(3.1,5.7)) * 0.7; // 0.3 .. 1.0
    lat    = rLat;
    lng    = rLng;
  }

  // Sample wind field
  vec2 windUV = vec2(
    (lng + 180.0) / 360.0,
    clamp((lat + 90.0) / 180.0, 0.0, 1.0)
  );
  vec4 wind = texture2D(uWindField, windUV);

  // Decode wind: R=(u/25+1)/2, G=(v/25+1)/2
  float u = (wind.r * 2.0 - 1.0) * 25.0;
  float v = (wind.g * 2.0 - 1.0) * 25.0;

  // Advance position
  const float SPEED = 0.00042;
  float cosLat = cos(lat * 3.14159265 / 180.0);
  lat += v * SPEED;
  lng += u * SPEED / max(0.08, cosLat);

  // Wrap longitude
  if (lng >  180.0) lng -= 360.0;
  if (lng < -180.0) lng += 360.0;

  // Renormalise
  latN = (lat + 75.0) / 155.0;
  lngN = (lng + 180.0) / 360.0;

  gl_FragColor = vec4(latN, lngN, age, maxAge);
}
`;

// ── Render vertex shader ───────────────────────────────────────────────────────
const RENDER_VERT = /* glsl */ `
precision highp float;

uniform sampler2D uPositions;
uniform float     uPointSize;
uniform float     uPixelRatio;

attribute vec2 aUV;

varying float vLife;

const float GLOBE_R  = ${GLOBE_RADIUS.toFixed(1)};
const float PI       = 3.14159265359;

void main() {
  vec4 state = texture2D(uPositions, aUV);

  float latN   = state.x;
  float lngN   = state.y;
  float age    = state.z;
  float maxAge = state.w;

  // Clip invisible / dying particles
  float lifeRatio = 1.0 - (age / max(maxAge, 0.001));
  vLife = lifeRatio;

  if (lifeRatio < 0.04 || age > maxAge * 0.96) {
    // Move to clipping plane to discard
    gl_Position = vec4(2.0, 2.0, 2.0, 1.0);
    gl_PointSize = 0.0;
    return;
  }

  float lat = latN * 155.0 - 75.0;
  float lng = lngN * 360.0 - 180.0;

  float phi   = (90.0 - lat) * PI / 180.0;
  float theta = (lng + 180.0) * PI / 180.0;

  vec3 pos = vec3(
    -GLOBE_R * sin(phi) * cos(theta),
     GLOBE_R * cos(phi),
     GLOBE_R * sin(phi) * sin(theta)
  );

  vec4 mvPos   = modelViewMatrix * vec4(pos, 1.0);
  gl_Position  = projectionMatrix * mvPos;

  gl_PointSize = uPointSize * lifeRatio * (300.0 / -mvPos.z) * uPixelRatio;
}
`;

// ── Render fragment shader ─────────────────────────────────────────────────────
const RENDER_FRAG = /* glsl */ `
precision highp float;

varying float vLife;

void main() {
  // Circular clip
  vec2 coord = gl_PointCoord - 0.5;
  float r    = length(coord) * 2.0;
  if (r > 1.0) discard;

  // Radial glow
  float glow = pow(1.0 - smoothstep(0.0, 0.82, r), 2.2);

  float alpha = glow * pow(vLife, 1.6);

  // Color gradient: deep navy → electric blue → aqua → near-white
  // vLife = 1 is freshly spawned (bright), 0 is dying (dim)
  vec3 col;
  if (vLife < 0.3) {
    // deep navy → electric blue
    float t = vLife / 0.3;
    col = mix(vec3(0.04, 0.06, 0.22), vec3(0.10, 0.50, 1.00), t);
  } else if (vLife < 0.65) {
    // electric blue → aqua
    float t = (vLife - 0.3) / 0.35;
    col = mix(vec3(0.10, 0.50, 1.00), vec3(0.16, 0.92, 0.96), t);
  } else {
    // aqua → near-white
    float t = (vLife - 0.65) / 0.35;
    col = mix(vec3(0.16, 0.92, 0.96), vec3(0.85, 0.96, 1.00), t);
  }

  gl_FragColor = vec4(col, alpha);
}
`;

// ── Props ──────────────────────────────────────────────────────────────────────
interface Props {
  globeRef:   React.RefObject<GlobeMethods | undefined>;
  globeReady: boolean;
  grid:       WindGrid | null;
  active:     boolean;
}

// ── Component ──────────────────────────────────────────────────────────────────
export default function WindGPU({ globeRef, globeReady, grid, active }: Props) {
  const rafRef = useRef<number>(0);

  useEffect(() => {
    if (!globeReady || !active) return;

    const globe = globeRef.current;
    if (!globe) return;

    const renderer = globe.renderer?.();
    const scene    = globe.scene?.();
    if (!renderer || !scene) return;

    // ── Build wind DataTexture ─────────────────────────────────────────────
    const windTex = buildWindTexture(grid);

    // ── Build initial positions DataTexture ───────────────────────────────
    const initData = new Float32Array(PARTICLE_COUNT * 4);
    for (let i = 0; i < PARTICLE_COUNT; i++) {
      const idx    = i * 4;
      const latN   = Math.random();                     // 0-1
      const lngN   = Math.random();                     // 0-1
      const age    = Math.random();                     // start at various ages
      const maxAge = 0.3 + Math.random() * 0.7;        // 0.3-1.0
      initData[idx + 0] = latN;
      initData[idx + 1] = lngN;
      initData[idx + 2] = age;
      initData[idx + 3] = maxAge;
    }
    const initTex = new THREE.DataTexture(
      initData, SIM_W, SIM_H, THREE.RGBAFormat, THREE.FloatType,
    );
    initTex.needsUpdate = true;

    // ── Render targets ─────────────────────────────────────────────────────
    const rtOptions: THREE.RenderTargetOptions = {
      minFilter:   THREE.NearestFilter,
      magFilter:   THREE.NearestFilter,
      format:      THREE.RGBAFormat,
      type:        THREE.HalfFloatType,
      depthBuffer: false,
      stencilBuffer: false,
    };
    let readRT  = new THREE.WebGLRenderTarget(SIM_W, SIM_H, rtOptions);
    let writeRT = new THREE.WebGLRenderTarget(SIM_W, SIM_H, rtOptions);

    // ── Simulation scene (orthographic, fullscreen quad) ───────────────────
    const simCamera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0, 1);
    const simScene  = new THREE.Scene();

    const simMat = new THREE.ShaderMaterial({
      vertexShader:   SIM_VERT,
      fragmentShader: SIM_FRAG,
      uniforms: {
        uPositions: { value: initTex },
        uWindField: { value: windTex },
        uDelta:     { value: 1 / 60 },
        uTime:      { value: 0 },
      },
    });
    const simGeo  = new THREE.PlaneGeometry(2, 2);
    const simMesh = new THREE.Mesh(simGeo, simMat);
    simScene.add(simMesh);

    // ── Particle render geometry ───────────────────────────────────────────
    const positions = new Float32Array(PARTICLE_COUNT * 3); // dummy, stays at 0
    const uvs       = new Float32Array(PARTICLE_COUNT * 2);

    for (let i = 0; i < SIM_H; i++) {
      for (let j = 0; j < SIM_W; j++) {
        const idx   = i * SIM_W + j;
        uvs[idx * 2 + 0] = (j + 0.5) / SIM_W;
        uvs[idx * 2 + 1] = (i + 0.5) / SIM_H;
      }
    }

    const renderGeo = new THREE.BufferGeometry();
    renderGeo.setAttribute('position', new THREE.BufferAttribute(positions, 3));
    renderGeo.setAttribute('aUV',      new THREE.BufferAttribute(uvs,       2));

    const renderMat = new THREE.ShaderMaterial({
      vertexShader:   RENDER_VERT,
      fragmentShader: RENDER_FRAG,
      uniforms: {
        uPositions: { value: readRT.texture },
        uPointSize: { value: 1.8 },
        uPixelRatio: { value: renderer.getPixelRatio() },
      },
      blending:    THREE.AdditiveBlending,
      depthWrite:  false,
      transparent: true,
    });

    const points        = new THREE.Points(renderGeo, renderMat);
    points.renderOrder  = 999;
    points.frustumCulled = false;
    scene.add(points);

    // ── Animation loop ─────────────────────────────────────────────────────
    let firstFrame = true;
    let lastTime   = performance.now();

    function animate() {
      rafRef.current = requestAnimationFrame(animate);

      const now   = performance.now();
      const delta = Math.min((now - lastTime) / 1000, 0.05);
      lastTime    = now;

      simMat.uniforms.uDelta.value = delta;
      simMat.uniforms.uTime.value += delta;

      if (firstFrame) {
        simMat.uniforms.uPositions.value = initTex;
        firstFrame = false;
      } else {
        simMat.uniforms.uPositions.value = readRT.texture;
      }

      // Render simulation pass into writeRT
      const prevRT = renderer.getRenderTarget();
      renderer.setRenderTarget(writeRT);
      renderer.render(simScene, simCamera);
      renderer.setRenderTarget(prevRT);

      // Swap ping-pong
      const tmp = readRT;
      readRT    = writeRT;
      writeRT   = tmp;

      // Feed new positions to render pass
      renderMat.uniforms.uPositions.value = readRT.texture;
    }

    animate();

    // ── Cleanup ────────────────────────────────────────────────────────────
    return () => {
      cancelAnimationFrame(rafRef.current);
      scene.remove(points);
      renderGeo.dispose();
      renderMat.dispose();
      simGeo.dispose();
      simMat.dispose();
      readRT.dispose();
      writeRT.dispose();
      windTex.dispose();
      initTex.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globeReady, grid, active]);

  return null;
}
