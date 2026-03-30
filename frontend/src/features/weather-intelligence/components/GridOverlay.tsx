/**
 * GridOverlay v3 — realistic cloud cover + light irradiance heatmap.
 *
 * Cloud cover  — InstancedMesh with multi-puff canvas cloud texture
 *   • Plane geometry oriented flat against the globe surface (no billboard edge blobs)
 *   • Organic cloud-shaped canvas texture (7 overlapping soft puffs per tile)
 *   • Per-instance breathing animation via ShaderMaterial + uTime uniform
 *   • Cloud tiles shown only where coverage > 25 %; scaled by density
 *
 * Irradiance   — InstancedMesh with radial-gradient soft-disc texture
 *   • opacity 0.13 + NormalBlending → globe (land, water, borders) fully visible
 *   • Subtle warm tint where sun is hitting; night side completely hidden
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GlobeMethods } from 'react-globe.gl';
import type { WindGrid } from '../wind/windUtils';
import { latLonToVector3 } from '../wind/windUtils';

// ── Grid definition ───────────────────────────────────────────────────────────

const G_LAT_MIN  = -75;
const G_LAT_MAX  =  78;
const G_LAT_STEP =   3;
const G_LNG_MIN  = -180;
const G_LNG_STEP =   3;

const G_N_LATS = Math.round((G_LAT_MAX - G_LAT_MIN) / G_LAT_STEP) + 1;  // 52
const G_N_LNGS = 120;
const G_N      = G_N_LATS * G_N_LNGS;                                    // 6 240

const CLOUD_RADIUS = 101.4;
const IRR_RADIUS   = 101.2;
const CLOUD_SIZE   = 7.5;   // PlaneGeometry side length — cloud puff area in globe units
const IRR_SIZE     = 6.5;   // CircleGeometry radius

// ── GLSL shaders (cloud InstancedMesh) ────────────────────────────────────────
//
// Three.js injects instanceMatrix automatically for InstancedMesh.
// #include <instanced_pars_vertex> / <instanced_vertex> apply it to `transformed`.

const CLOUD_VERT = /* glsl */ `
  precision mediump float;

  #include <common>
  #include <instanced_pars_vertex>

  attribute float aCloud;      // cloud coverage 0–100 per instance
  attribute float aVariation;  // random 0–1 per instance (phase offset)

  uniform float uTime;

  varying vec2  vUv;
  varying float vCloud;
  varying float vVariation;

  void main() {
    vUv        = uv;
    vCloud     = aCloud;
    vVariation = aVariation;

    #include <begin_vertex>
    #include <instanced_vertex>

    gl_Position = projectionMatrix * modelViewMatrix * vec4(transformed, 1.0);
  }
`;

const CLOUD_FRAG = /* glsl */ `
  precision mediump float;

  uniform sampler2D uCloudMap;
  uniform float     uTime;

  varying vec2  vUv;
  varying float vCloud;
  varying float vVariation;

  void main() {
    vec4 tex = texture2D(uCloudMap, vUv);
    if (tex.a < 0.01) discard;

    // Per-cloud slow breathing (different phase per instance)
    float breathe = 0.78 + 0.22 * sin(uTime * 0.30 + vVariation * 6.2832);

    float alpha = tex.a * (vCloud / 100.0) * 0.80 * breathe;
    if (alpha < 0.01) discard;

    // Slight blue-grey shadow at the wispy edges for realism
    float luminance = 0.88 + 0.12 * tex.a;
    gl_FragColor = vec4(luminance * 0.97, luminance * 0.98, luminance, alpha);
  }
`;

// ── Canvas textures ───────────────────────────────────────────────────────────

/**
 * Multi-puff cloud texture: 7 overlapping soft Gaussian blobs → organic cloud mass.
 * The alpha channel defines the cloud silhouette; background is fully transparent.
 */
function createCloudTexture(): THREE.CanvasTexture {
  const sz  = 128;
  const can = document.createElement('canvas');
  can.width = can.height = sz;
  const ctx = can.getContext('2d')!;

  // Puffs: {x, y, radius, peak-opacity}
  const puffs = [
    { x: 64, y: 64, r: 40, o: 0.90 },   // dominant center mass
    { x: 36, y: 56, r: 27, o: 0.68 },   // left lobe
    { x: 92, y: 54, r: 29, o: 0.70 },   // right lobe
    { x: 54, y: 40, r: 23, o: 0.60 },   // top-left wisp
    { x: 80, y: 42, r: 21, o: 0.56 },   // top-right wisp
    { x: 46, y: 80, r: 19, o: 0.50 },   // bottom-left trail
    { x: 82, y: 78, r: 21, o: 0.53 },   // bottom-right trail
  ];

  for (const { x, y, r, o } of puffs) {
    const g = ctx.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0.00, `rgba(255,255,255,${o})`);
    g.addColorStop(0.38, `rgba(248,251,255,${+(o * 0.52).toFixed(2)})`);
    g.addColorStop(0.72, `rgba(240,245,255,${+(o * 0.15).toFixed(2)})`);
    g.addColorStop(1.00, 'rgba(230,240,255,0)');
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(x, y, r, 0, Math.PI * 2);
    ctx.fill();
  }

  return new THREE.CanvasTexture(can);
}

/** Smooth radial-gradient disc for irradiance — bright centre, transparent edge. */
function createSoftDiscTexture(): THREE.CanvasTexture {
  const sz  = 64;
  const can = document.createElement('canvas');
  can.width = can.height = sz;
  const ctx = can.getContext('2d')!;
  const cx  = sz / 2;
  const g   = ctx.createRadialGradient(cx, cx, 0, cx, cx, cx);
  g.addColorStop(0.00, 'rgba(255,255,255,1.0)');
  g.addColorStop(0.42, 'rgba(255,255,255,0.72)');
  g.addColorStop(0.75, 'rgba(255,255,255,0.22)');
  g.addColorStop(1.00, 'rgba(255,255,255,0.00)');
  ctx.fillStyle = g;
  ctx.fillRect(0, 0, sz, sz);
  return new THREE.CanvasTexture(can);
}

// ── Physics / climatological fallbacks ───────────────────────────────────────

function sampleGrid(
  lat: number, lng: number,
  grid: WindGrid,
  field: 'cloud' | 'irr',
): number | null {
  const fi = (lat - grid.latMin) / grid.latStep;
  const fj = (lng - grid.lngMin) / grid.lngStep;
  if (fi < 0 || fi >= grid.nLats - 1 || fj < 0 || fj >= grid.nLngs - 1) return null;
  const i0 = Math.floor(fi), j0 = Math.floor(fj);
  const i1 = i0 + 1,         j1 = j0 + 1;
  const wi = fi - i0,         wj = fj - j0;
  const arr = field === 'cloud' ? grid.cloud : grid.irr;
  const n   = grid.nLngs;
  return (
    arr[i0 * n + j0] * (1 - wi) * (1 - wj) +
    arr[i0 * n + j1] * (1 - wi) *      wj  +
    arr[i1 * n + j0] *      wi  * (1 - wj) +
    arr[i1 * n + j1] *      wi  *      wj
  );
}

function physicsCloud(lat: number, lng: number): number {
  const absLat = Math.abs(lat);
  const lngRad = lng * Math.PI / 180;
  const latRad = lat * Math.PI / 180;
  let base: number;
  if      (absLat <  8) base = 70;
  else if (absLat < 20) base = 18;
  else if (absLat < 35) base = 30;
  else if (absLat < 55) base = 62;
  else if (absLat < 68) base = 55;
  else                  base = 65;
  return Math.max(0, Math.min(100, base + 16 * Math.sin(lngRad * 1.6 + latRad * 2.4)));
}

function physicsIrradiance(lat: number, lng: number): number {
  const now     = new Date();
  const utcH    = now.getUTCHours() + now.getUTCMinutes() / 60;
  const startY  = Date.UTC(now.getUTCFullYear(), 0, 1);
  const doy     = Math.floor((now.getTime() - startY) / 86_400_000) + 1;
  const decl    = 23.45 * Math.sin((Math.PI / 180) * (360 / 365) * (doy - 81));
  const solarH  = ((utcH + lng / 15) + 24) % 24;
  const haRad   = (solarH - 12) * 15 * Math.PI / 180;
  const latRad  = lat  * Math.PI / 180;
  const declRad = decl * Math.PI / 180;
  const sinEl   =
    Math.sin(latRad) * Math.sin(declRad) +
    Math.cos(latRad) * Math.cos(declRad) * Math.cos(haRad);
  return Math.max(0, 920 * sinEl);
}

// ── Irradiance colour map (light, transparent — globe stays visible) ───────────

const _col = new THREE.Color();

function irrToColorLight(irr: number): THREE.Color {
  const n = Math.min(1, irr / 920);
  if (n < 0.35) {
    const t = n / 0.35;
    _col.setRGB(1.0, 0.85 + t * 0.12, 0.22 + t * 0.28);
  } else if (n < 0.70) {
    const t = (n - 0.35) / 0.35;
    _col.setRGB(1.0, 0.76 - t * 0.12, 0.14 - t * 0.06);
  } else {
    const t = (n - 0.70) / 0.30;
    _col.setRGB(1.0, 0.64 - t * 0.14, 0.08);
  }
  return _col;
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  globeRef:    React.RefObject<GlobeMethods | undefined>;
  globeReady:  boolean;
  grid:        WindGrid | null;
  showCloud:   boolean;
  showHeatmap: boolean;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function GridOverlay({ globeRef, globeReady, grid, showCloud, showHeatmap }: Props) {
  const cloudMeshRef = useRef<THREE.InstancedMesh | null>(null);
  const cloudMatRef  = useRef<THREE.ShaderMaterial | null>(null);
  const cloudRafRef  = useRef<number | null>(null);
  const heatMeshRef  = useRef<THREE.InstancedMesh | null>(null);

  useEffect(() => {
    const scene = globeRef.current?.scene?.();

    function teardown() {
      if (cloudRafRef.current !== null) {
        cancelAnimationFrame(cloudRafRef.current);
        cloudRafRef.current = null;
      }
      for (const ref of [cloudMeshRef, heatMeshRef]) {
        if (ref.current) {
          scene?.remove(ref.current);
          ref.current.geometry.dispose();
          (ref.current.material as THREE.Material).dispose();
          (ref as { current: THREE.InstancedMesh | null }).current = null;
        }
      }
      if (cloudMatRef.current) {
        cloudMatRef.current.dispose();
        cloudMatRef.current = null;
      }
    }

    teardown();
    if (!globeReady || !scene) return teardown;

    const dummy = new THREE.Object3D();
    const up    = new THREE.Vector3(0, 0, 1);

    // ── Cloud cover ─────────────────────────────────────────────────────────
    if (showCloud) {
      const cloudTex = createCloudTexture();

      // Per-instance attributes stored on the geometry
      const aCloudArr  = new Float32Array(G_N);
      const aVarArr    = new Float32Array(G_N);

      const mat = new THREE.ShaderMaterial({
        vertexShader:   CLOUD_VERT,
        fragmentShader: CLOUD_FRAG,
        transparent:    true,
        depthWrite:     false,
        side:           THREE.DoubleSide,
        blending:       THREE.NormalBlending,
        uniforms: {
          uTime:     { value: 0.0 },
          uCloudMap: { value: cloudTex },
        },
      });
      cloudMatRef.current = mat;

      const geo  = new THREE.PlaneGeometry(CLOUD_SIZE, CLOUD_SIZE);
      const mesh = new THREE.InstancedMesh(geo, mat, G_N);
      mesh.renderOrder = 998;

      let idx = 0;
      for (let i = 0; i < G_N_LATS; i++) {
        const lat = G_LAT_MIN + i * G_LAT_STEP;
        for (let j = 0; j < G_N_LNGS; j++) {
          const lng   = G_LNG_MIN + j * G_LNG_STEP;
          const cloud = grid
            ? (sampleGrid(lat, lng, grid, 'cloud') ?? physicsCloud(lat, lng))
            : physicsCloud(lat, lng);

          aCloudArr[idx] = cloud;
          aVarArr[idx]   = Math.random();

          if (cloud < 25) {
            dummy.scale.setScalar(0.001);
            dummy.position.set(0, 0, 0);
          } else {
            const pos = latLonToVector3(lat, lng, CLOUD_RADIUS);
            dummy.position.copy(pos);
            dummy.quaternion.setFromUnitVectors(up, pos.clone().normalize());
            // Scale: thin wispy clouds → small, dense thunderstorm → large
            dummy.scale.setScalar(0.55 + ((cloud - 25) / 75) * 0.75);
          }
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }

      // Attach per-instance attributes to geometry AFTER geometry creation
      geo.setAttribute('aCloud',     new THREE.InstancedBufferAttribute(aCloudArr, 1));
      geo.setAttribute('aVariation', new THREE.InstancedBufferAttribute(aVarArr,   1));

      mesh.instanceMatrix.needsUpdate = true;
      scene.add(mesh);
      cloudMeshRef.current = mesh;

      // Animate only the uTime uniform — no per-frame geometry rebuild
      function tickCloud() {
        mat.uniforms.uTime.value += 0.016;
        cloudRafRef.current = requestAnimationFrame(tickCloud);
      }
      cloudRafRef.current = requestAnimationFrame(tickCloud);
    }

    // ── Irradiance heatmap (light, globe fully visible) ──────────────────────
    if (showHeatmap) {
      const irrTex = createSoftDiscTexture();
      const mat = new THREE.MeshBasicMaterial({
        map:         irrTex,
        transparent: true,
        opacity:     0.13,
        depthWrite:  false,
        side:        THREE.DoubleSide,
        blending:    THREE.NormalBlending,
      });

      const geo  = new THREE.CircleGeometry(IRR_SIZE, 24);
      const mesh = new THREE.InstancedMesh(geo, mat, G_N);
      mesh.renderOrder = 997;

      let idx = 0;
      for (let i = 0; i < G_N_LATS; i++) {
        const lat = G_LAT_MIN + i * G_LAT_STEP;
        for (let j = 0; j < G_N_LNGS; j++) {
          const lng = G_LNG_MIN + j * G_LNG_STEP;
          const irr = grid
            ? (sampleGrid(lat, lng, grid, 'irr') ?? physicsIrradiance(lat, lng))
            : physicsIrradiance(lat, lng);

          if (irr < 30) {
            dummy.scale.setScalar(0.001);
            dummy.position.set(0, 0, 0);
          } else {
            const pos = latLonToVector3(lat, lng, IRR_RADIUS);
            dummy.position.copy(pos);
            dummy.quaternion.setFromUnitVectors(up, pos.clone().normalize());
            dummy.scale.setScalar(0.65 + (irr / 920) * 0.50);
            mesh.setColorAt(idx, irrToColorLight(irr));
          }
          dummy.updateMatrix();
          mesh.setMatrixAt(idx, dummy.matrix);
          idx++;
        }
      }

      mesh.instanceMatrix.needsUpdate = true;
      if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
      scene.add(mesh);
      heatMeshRef.current = mesh;
    }

    return teardown;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, globeReady, showCloud, showHeatmap]);

  return null;
}
