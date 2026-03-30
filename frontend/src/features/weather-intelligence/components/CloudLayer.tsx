/**
 * CloudLayer — animated cloud sphere.
 * Only adds itself to the scene when `active` is true.
 * Tears down and removes mesh whenever active, grid, or globeReady changes.
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GlobeMethods } from 'react-globe.gl';
import type { WindGrid } from '../wind/windUtils';
import { buildCloudTexture } from '../utils/dataTexture';

const CLOUD_SPHERE_RADIUS = 102.0;

// ── Vertex shader ─────────────────────────────────────────────────────────────
const CLOUD_VERT = /* glsl */ `
  precision highp float;
  varying vec2 vUv;
  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

// ── Fragment shader ───────────────────────────────────────────────────────────
// Three.js SphereGeometry UV: u=0 → lng=-180, v=0 → north pole.
// DataTexture layout:  row 0 → lat=-90 (south pole).
// Fix: flip v  →  texUV.y = 1 - vUv.y
//
// Cloud technique: domain-warped fBm.
//  Step 1: Compute a slow warp vector from two independent fBm calls.
//  Step 2: Offset the sample position by the warp → organic swirling shapes.
//  Step 3: Sample two fBm layers at different scales on the warped UV.
//  Result: Clouds appear to evolve and curl, not just slide across the sphere.
const CLOUD_FRAG = /* glsl */ `
  precision highp float;

  uniform sampler2D uCloudData;
  uniform float     uTime;

  varying vec2 vUv;

  // ── Smooth value noise (quintic interpolation) ──────────────────────────
  float hash21(vec2 p) {
    p = fract(p * vec2(443.897, 441.423));
    p += dot(p, p + 19.19);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * f * (f * (f * 6.0 - 15.0) + 10.0);
    return mix(
      mix(hash21(i),                   hash21(i + vec2(1.0, 0.0)), u.x),
      mix(hash21(i + vec2(0.0, 1.0)), hash21(i + vec2(1.0, 1.0)), u.x),
      u.y
    );
  }

  const mat2 ROT = mat2(0.8, -0.6, 0.6, 0.8);

  float fbm(vec2 p) {
    float val = 0.0, amp = 0.5;
    for (int i = 0; i < 4; i++) {
      val += amp * valueNoise(p);
      p    = ROT * p * 2.1;
      amp *= 0.5;
    }
    return val;
  }

  void main() {
    // Flip v to align with equirectangular DataTexture (row 0 = south pole)
    vec2 texUV    = vec2(vUv.x, 1.0 - vUv.y);

    // Base scroll: gentle eastward + slight poleward drift
    vec2 scrollUV = texUV + vec2(uTime * 0.0018, uTime * 0.00025);

    // Real cloud coverage (0–1) — sampled at non-drifted UV so data stays geographically accurate
    float cloudCover = texture2D(uCloudData, texUV).r;

    // ── Domain warp ─────────────────────────────────────────────────────
    // Two independent fBm fields drive a 2D warp of the sample position.
    // The warp evolves slowly over time → clouds appear to swirl and curl.
    float warpX = fbm(scrollUV * 2.2 + vec2(uTime * 0.00035, 1.73));
    float warpY = fbm(scrollUV * 2.2 + vec2(3.14, uTime * 0.00028));
    vec2  warpedUV = scrollUV + vec2(warpX - 0.5, warpY - 0.5) * 0.22;

    // ── Multi-scale cloud layers on warped UV ────────────────────────────
    // Large cloud systems (low frequency) — weather fronts, cyclones
    float bigClouds  = fbm(warpedUV * 2.6);
    // Fine cloud detail (high frequency) — cumulus texture, wisps
    float fineDetail = fbm(warpedUV * 6.8 + vec2(uTime * 0.0010, 0.0));

    // Blend: real data drives structure, procedural adds organic detail
    float raw   = cloudCover * 0.62 + bigClouds * 0.28 + fineDetail * 0.10;

    // Threshold: only genuinely cloudy regions are opaque
    float cloud = smoothstep(0.48, 0.70, raw);

    if (cloud < 0.02) discard;

    // Cloud colour: pure white core, faint blue-grey at thin edges
    float lum   = 0.78 + cloud * 0.22;
    vec3  color = vec3(lum * 0.95, lum * 0.97, lum);

    // Moderate opacity — globe, oceans and continents remain visible
    float alpha = cloud * 0.58;

    gl_FragColor = vec4(color, alpha);
  }
`;

// ── Props ─────────────────────────────────────────────────────────────────────
interface Props {
  globeRef:   React.RefObject<GlobeMethods | undefined>;
  globeReady: boolean;
  grid:       WindGrid | null;
  active:     boolean;   // ← exclusive toggle: only render when true
}

// ── Component ─────────────────────────────────────────────────────────────────
export default function CloudLayer({ globeRef, globeReady, grid, active }: Props) {
  const rafRef = useRef<number>(0);

  useEffect(() => {
    // Teardown runs first on every effect cycle
    const scene = globeRef.current?.scene?.();

    if (!globeReady || !active || !scene) return;

    const cloudTex = buildCloudTexture(grid);

    const geo = new THREE.SphereGeometry(CLOUD_SPHERE_RADIUS, 64, 32);
    const mat = new THREE.ShaderMaterial({
      vertexShader:   CLOUD_VERT,
      fragmentShader: CLOUD_FRAG,
      transparent:    true,
      depthWrite:     false,
      side:           THREE.FrontSide,
      blending:       THREE.NormalBlending,
      uniforms: {
        uCloudData: { value: cloudTex },
        uTime:      { value: 0 },
      },
    });

    const mesh          = new THREE.Mesh(geo, mat);
    mesh.renderOrder    = 2;
    mesh.frustumCulled  = false;
    scene.add(mesh);

    // Animate uTime for cloud drift
    function tick() {
      rafRef.current = requestAnimationFrame(tick);
      mat.uniforms.uTime.value += 0.016;
    }
    rafRef.current = requestAnimationFrame(tick);

    return () => {
      cancelAnimationFrame(rafRef.current);
      scene.remove(mesh);
      geo.dispose();
      (mat.uniforms.uCloudData.value as THREE.Texture).dispose();
      mat.dispose();
    };
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globeReady, grid, active]);

  return null;
}
