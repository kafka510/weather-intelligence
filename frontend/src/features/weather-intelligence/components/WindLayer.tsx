/**
 * WindLayer — GPU-shader Earth Nullschool wind-particle system.
 *
 * Each logical particle tracks a trail of TRAIL_LENGTH positions.
 * All trail points are rendered as a single THREE.Points draw call, with
 * aAge=1.0 at the head (bright) fading to aAge=0.0 at the tail (dim).
 * This gives the "flowing comet-tail streamline" look of Earth Nullschool.
 */

import { useEffect, useRef } from 'react';
import * as THREE from 'three';
import type { GlobeMethods } from 'react-globe.gl';
import type { WindGrid } from '../wind/windUtils';
import { sampleWind, latLonToVector3 } from '../wind/windUtils';
import { WIND_VERTEX_SHADER, WIND_FRAGMENT_SHADER } from '../wind/shaders';

// ── Constants ─────────────────────────────────────────────────────────────────

const PARTICLE_COUNT  = 4_000;   // logical particles (streams)
const TRAIL_LENGTH    = 32;      // points per trail (head + history)
const TOTAL_POINTS    = PARTICLE_COUNT * TRAIL_LENGTH;

const SPEED_SCALE     = 0.007;   // degrees per (m/s) per frame
const LIFETIME        = 250;     // base frames before particle resets
const LIFETIME_JITTER = 100;
const RADIUS          = 101;     // slightly above globe surface
const MAX_WIND_SPEED  = 20;      // m/s — used to normalise speed to [0,1]

// Global coverage bounds
const LAT_MIN = -75;
const LAT_MAX =  80;
const LNG_MIN = -180;
const LNG_MAX =  180;

// ── Helpers ───────────────────────────────────────────────────────────────────

function randomLat():    number { return LAT_MIN + Math.random() * (LAT_MAX - LAT_MIN); }
function randomLng():    number { return LNG_MIN + Math.random() * (LNG_MAX - LNG_MIN); }
function randomMaxAge(): number {
  return LIFETIME + Math.floor((Math.random() - 0.5) * 2 * LIFETIME_JITTER);
}

// ── Props ─────────────────────────────────────────────────────────────────────

interface Props {
  globeRef:   React.RefObject<GlobeMethods | undefined>;
  globeReady: boolean;
  grid:       WindGrid | null;
}

// ── Component ─────────────────────────────────────────────────────────────────

export default function WindLayer({ globeRef, globeReady, grid }: Props) {
  // ── CPU-side particle state (plain arrays — never triggers re-render) ────────
  const headLats  = useRef(new Float32Array(PARTICLE_COUNT));
  const headLngs  = useRef(new Float32Array(PARTICLE_COUNT));
  const ages      = useRef(new Float32Array(PARTICLE_COUNT));
  const maxAges   = useRef(new Float32Array(PARTICLE_COUNT));

  // Flat trail history: particle p, trail point t → index p*TRAIL_LENGTH+t
  // t=0 is the newest position (head), t=TRAIL_LENGTH-1 is the oldest (tail)
  const trailLats = useRef(new Float32Array(TOTAL_POINTS));
  const trailLngs = useRef(new Float32Array(TOTAL_POINTS));

  // Three.js objects
  const pointsRef   = useRef<THREE.Points | null>(null);
  const geometryRef = useRef<THREE.BufferGeometry | null>(null);
  const materialRef = useRef<THREE.ShaderMaterial | null>(null);
  const rafRef      = useRef<number | null>(null);

  useEffect(() => {
    // ── Teardown helper ─────────────────────────────────────────────────────
    function teardown() {
      if (rafRef.current !== null) {
        cancelAnimationFrame(rafRef.current);
        rafRef.current = null;
      }
      if (pointsRef.current) {
        globeRef.current?.scene?.()?.remove(pointsRef.current);
        pointsRef.current = null;
      }
      if (geometryRef.current) { geometryRef.current.dispose(); geometryRef.current = null; }
      if (materialRef.current) { materialRef.current.dispose(); materialRef.current = null; }
    }

    if (!grid || !globeReady || !globeRef.current) { teardown(); return teardown; }
    const scene = globeRef.current.scene?.();
    if (!scene) { return teardown; }

    // Capture narrowed grid so TypeScript knows it's non-null inside tick()
    const windGrid = grid;

    // ── Initialise particles ────────────────────────────────────────────────
    for (let p = 0; p < PARTICLE_COUNT; p++) {
      const lat = randomLat();
      const lng = randomLng();
      headLats.current[p]  = lat;
      headLngs.current[p]  = lng;
      ages.current[p]      = Math.floor(Math.random() * LIFETIME);
      maxAges.current[p]   = randomMaxAge();
      // Initialise entire trail to the head position
      const base = p * TRAIL_LENGTH;
      for (let t = 0; t < TRAIL_LENGTH; t++) {
        trailLats.current[base + t] = lat;
        trailLngs.current[base + t] = lng;
      }
    }

    // ── Build BufferGeometry ────────────────────────────────────────────────
    const positions = new Float32Array(TOTAL_POINTS * 3);
    const aAgeArr   = new Float32Array(TOTAL_POINTS);
    const aSpeedArr = new Float32Array(TOTAL_POINTS);

    const posAttr   = new THREE.BufferAttribute(positions, 3);
    const ageAttr   = new THREE.BufferAttribute(aAgeArr,   1);
    const speedAttr = new THREE.BufferAttribute(aSpeedArr, 1);

    posAttr.usage = ageAttr.usage = speedAttr.usage = THREE.DynamicDrawUsage;

    const geometry = new THREE.BufferGeometry();
    geometry.setAttribute('position', posAttr);
    geometry.setAttribute('aAge',     ageAttr);
    geometry.setAttribute('aSpeed',   speedAttr);
    geometryRef.current = geometry;

    // ── ShaderMaterial ──────────────────────────────────────────────────────
    const material = new THREE.ShaderMaterial({
      vertexShader:   WIND_VERTEX_SHADER,
      fragmentShader: WIND_FRAGMENT_SHADER,
      transparent:    true,
      depthWrite:     false,
      blending:       THREE.AdditiveBlending,
      uniforms: {
        uPointSize:  { value: 2.2 },
        uPixelRatio: { value: window.devicePixelRatio },
      },
    });
    materialRef.current = material;

    const points = new THREE.Points(geometry, material);
    points.renderOrder = 999;
    scene.add(points);
    pointsRef.current = points;

    // ── Animation loop ──────────────────────────────────────────────────────
    function tick() {
      const posData   = posAttr.array   as Float32Array;
      const ageData   = ageAttr.array   as Float32Array;
      const speedData = speedAttr.array as Float32Array;

      for (let p = 0; p < PARTICLE_COUNT; p++) {
        let lat    = headLats.current[p];
        let lng    = headLngs.current[p];
        let age    = ages.current[p];
        const maxAge = maxAges.current[p];
        const base   = p * TRAIL_LENGTH;

        // ── Wrap longitude (particles cross ±180° meridian) ────────────────
        if (lng > LNG_MAX) lng -= 360;
        if (lng < LNG_MIN) lng += 360;

        // ── Reset expired / out-of-latitude-bounds particles ────────────────
        if (age >= maxAge || lat < LAT_MIN || lat > LAT_MAX) {
          lat = randomLat();
          lng = randomLng();
          age = 0;
          maxAges.current[p] = randomMaxAge();
          for (let t = 0; t < TRAIL_LENGTH; t++) {
            trailLats.current[base + t] = lat;
            trailLngs.current[base + t] = lng;
          }
        }

        // ── Sample wind + advance position ──────────────────────────────────
        const [u, v] = sampleWind(lat, lng, windGrid);
        lat += v * SPEED_SCALE;
        lng += u * SPEED_SCALE / Math.max(0.01, Math.cos(lat * Math.PI / 180));
        age++;

        headLats.current[p] = lat;
        headLngs.current[p] = lng;
        ages.current[p]     = age;

        // ── Shift trail history (oldest drops off the tail) ─────────────────
        for (let t = TRAIL_LENGTH - 1; t > 0; t--) {
          trailLats.current[base + t] = trailLats.current[base + t - 1];
          trailLngs.current[base + t] = trailLngs.current[base + t - 1];
        }
        trailLats.current[base] = lat;
        trailLngs.current[base] = lng;

        // ── Write GPU buffers for every trail point ─────────────────────────
        const speed     = Math.sqrt(u * u + v * v);
        const normSpeed = Math.min(1, speed / MAX_WIND_SPEED);

        for (let t = 0; t < TRAIL_LENGTH; t++) {
          const gi = base + t;
          const b3 = gi * 3;

          const pos = latLonToVector3(trailLats.current[gi], trailLngs.current[gi], RADIUS);
          posData[b3]     = pos.x;
          posData[b3 + 1] = pos.y;
          posData[b3 + 2] = pos.z;

          // aAge: 1.0 at head (t=0, newest) → 0.0 at tail (t=T-1, oldest)
          ageData[gi]   = 1.0 - t / (TRAIL_LENGTH - 1);
          speedData[gi] = normSpeed;
        }
      }

      posAttr.needsUpdate   = true;
      ageAttr.needsUpdate   = true;
      speedAttr.needsUpdate = true;

      rafRef.current = requestAnimationFrame(tick);
    }

    rafRef.current = requestAnimationFrame(tick);
    return teardown;
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [grid, globeReady]);

  return null;
}
