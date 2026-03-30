/**
 * IrradianceLayer.tsx — Solar irradiance heatmap sphere.
 *
 * Rendered as a sphere at radius 101 (just inside the cloud layer at 102,
 * outside the globe at ~100).  Uses a 5-stop heat colour gradient from
 * dark brown through orange and yellow.
 */

import { useEffect } from 'react';
import * as THREE from 'three';
import type { GlobeMethods } from 'react-globe.gl';
import type { WindGrid } from '../wind/windUtils';
import { buildIrradianceTexture } from '../utils/dataTexture';

// ── Constants ──────────────────────────────────────────────────────────────────
const IRR_SPHERE_RADIUS = 101.0;

// ── Irradiance vertex shader ───────────────────────────────────────────────────
const IRR_VERT = /* glsl */ `
precision highp float;
varying vec2 vUv;
void main() {
  vUv = uv;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;

// ── Irradiance fragment shader ─────────────────────────────────────────────────
const IRR_FRAG = /* glsl */ `
precision highp float;

uniform sampler2D uIrradianceData;

varying vec2 vUv;

// 5-stop heat gradient
vec3 heatGradient(float t) {
  // Stop 0: dark brown  (0.10, 0.03, 0.01)
  // Stop 1: brown       (0.38, 0.12, 0.02)   at t=0.25
  // Stop 2: orange      (0.82, 0.36, 0.04)   at t=0.50
  // Stop 3: yellow      (1.00, 0.78, 0.12)   at t=0.75
  // Stop 4: light yell  (1.00, 0.97, 0.72)   at t=1.00
  const vec3 c0 = vec3(0.10, 0.03, 0.01);
  const vec3 c1 = vec3(0.38, 0.12, 0.02);
  const vec3 c2 = vec3(0.82, 0.36, 0.04);
  const vec3 c3 = vec3(1.00, 0.78, 0.12);
  const vec3 c4 = vec3(1.00, 0.97, 0.72);

  if (t < 0.25) return mix(c0, c1, t / 0.25);
  if (t < 0.50) return mix(c1, c2, (t - 0.25) / 0.25);
  if (t < 0.75) return mix(c2, c3, (t - 0.50) / 0.25);
                return mix(c3, c4, (t - 0.75) / 0.25);
}

void main() {
  // Flip v: Three.js sphere UV v=0 is north pole, texture row 0 = south
  vec2 texUV = vec2(vUv.x, 1.0 - vUv.y);

  float irr = texture2D(uIrradianceData, texUV).r;

  if (irr < 0.015) discard;

  vec3  color = heatGradient(irr);
  float alpha = 0.35 * smoothstep(0.015, 0.12, irr);

  gl_FragColor = vec4(color, alpha);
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
export default function IrradianceLayer({ globeRef, globeReady, grid, active }: Props) {
  useEffect(() => {
    if (!globeReady || !active) return;

    const globe = globeRef.current;
    if (!globe) return;

    const scene = globe.scene?.();
    if (!scene) return;

    // Build irradiance texture
    const irrTex = buildIrradianceTexture(grid);

    // Geometry + material
    const geo = new THREE.SphereGeometry(IRR_SPHERE_RADIUS, 64, 32);
    const mat = new THREE.ShaderMaterial({
      vertexShader:   IRR_VERT,
      fragmentShader: IRR_FRAG,
      uniforms: {
        uIrradianceData: { value: irrTex },
      },
      transparent: true,
      depthWrite:  false,
      side:        THREE.FrontSide,
      blending:    THREE.NormalBlending,
    });

    const mesh        = new THREE.Mesh(geo, mat);
    mesh.renderOrder  = 1;
    mesh.frustumCulled = false;
    scene.add(mesh);

    // Cleanup
    return () => {
      scene.remove(mesh);
      geo.dispose();
      (mat.uniforms.uIrradianceData.value as THREE.Texture).dispose();
      mat.dispose();
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [globeReady, active, grid]);

  return null;
}
