/**
 * windUtils.ts — Grid construction + sampling utilities for the
 * Earth Nullschool GPU wind-particle system.
 */

import * as THREE from 'three';
import type { WindFieldResponse } from '../types';

// ── WindGrid ──────────────────────────────────────────────────────────────────

/** Flat row-major wind grid.  Index = iLat * nLngs + iLng */
export interface WindGrid {
  nLats:   number;
  nLngs:   number;
  latMin:  number;
  latStep: number;
  lngMin:  number;
  lngStep: number;
  u:     Float32Array;   // east  component (m/s)
  v:     Float32Array;   // north component (m/s)
  cloud: Float32Array;   // cloud cover 0–100 %
  irr:   Float32Array;   // shortwave irradiance W/m²
}

// ── buildWindGrid ─────────────────────────────────────────────────────────────

/**
 * Convert a WindFieldResponse into a compact WindGrid ready for bilinear
 * sampling.  Missing cells are left at 0 (calm).
 */
export function buildWindGrid(resp: WindFieldResponse): WindGrid {
  const { meta, points } = resp;
  const size = meta.n_lats * meta.n_lngs;
  const u     = new Float32Array(size);
  const v     = new Float32Array(size);
  const cloud = new Float32Array(size);
  const irr   = new Float32Array(size);

  for (const pt of points) {
    const iLat = Math.round((pt.lat - meta.lat_min) / meta.lat_step);
    const iLng = Math.round((pt.lng - meta.lng_min) / meta.lng_step);
    if (iLat >= 0 && iLat < meta.n_lats && iLng >= 0 && iLng < meta.n_lngs) {
      const idx = iLat * meta.n_lngs + iLng;
      u[idx]     = pt.u;
      v[idx]     = pt.v;
      cloud[idx] = pt.cloud;
      irr[idx]   = pt.irr;
    }
  }

  return {
    nLats:   meta.n_lats,
    nLngs:   meta.n_lngs,
    latMin:  meta.lat_min,
    latStep: meta.lat_step,
    lngMin:  meta.lng_min,
    lngStep: meta.lng_step,
    u,
    v,
    cloud,
    irr,
  };
}

// ── physicsWind ───────────────────────────────────────────────────────────────

/**
 * Simplified global wind model used as fallback outside the real-data grid.
 * Reproduces the three main circulation belts:
 *   • Tropics  (|lat| < 20°): easterly trade winds
 *   • Mid-lat  (20–60°):      prevailing westerlies
 *   • Polar    (|lat| > 60°): polar easterlies
 */
function physicsWind(lat: number, lng: number): [number, number] {
  const lngRad = lng * Math.PI / 180;
  const latRad = lat * Math.PI / 180;
  const absLat = Math.abs(lat);

  let u: number;
  if (absLat < 20) {
    // Trade winds — easterly (negative u) with longitude variation
    u = -4.5 - 1.5 * Math.cos(lngRad);
  } else if (absLat < 60) {
    // Westerlies — positive u, stronger toward 45°
    u = 6.0 + 3.0 * Math.sin(latRad * 2.5);
  } else {
    // Polar easterlies
    u = -3.0;
  }

  // Add meridional (N-S) variation so streams aren't perfectly zonal
  const v = 2.5 * Math.sin(latRad * 3.0 + lngRad * 1.5);
  return [u, v];
}

// ── sampleWind ────────────────────────────────────────────────────────────────

/**
 * Sample the wind grid at (lat, lng) using bilinear interpolation.
 * Falls back to a global physics model when the point is outside the
 * APAC real-data grid bounds.
 */
export function sampleWind(lat: number, lng: number, grid: WindGrid): [number, number] {
  const { nLats, nLngs, latMin, latStep, lngMin, lngStep, u, v } = grid;

  // Continuous fractional indices
  const fi = (lat - latMin) / latStep;
  const fj = (lng - lngMin) / lngStep;

  // Outside APAC grid → use physics model
  if (fi < 0 || fi >= nLats - 1 || fj < 0 || fj >= nLngs - 1) {
    return physicsWind(lat, lng);
  }

  // Floor indices
  const i0 = Math.floor(fi);
  const j0 = Math.floor(fj);
  const i1 = i0 + 1;
  const j1 = j0 + 1;

  // Fractional weights
  const wi = fi - i0;
  const wj = fj - j0;

  const idx00 = i0 * nLngs + j0;
  const idx01 = i0 * nLngs + j1;
  const idx10 = i1 * nLngs + j0;
  const idx11 = i1 * nLngs + j1;

  const uVal =
    u[idx00] * (1 - wi) * (1 - wj) +
    u[idx01] * (1 - wi) *      wj  +
    u[idx10] *      wi  * (1 - wj) +
    u[idx11] *      wi  *      wj;

  const vVal =
    v[idx00] * (1 - wi) * (1 - wj) +
    v[idx01] * (1 - wi) *      wj  +
    v[idx10] *      wi  * (1 - wj) +
    v[idx11] *      wi  *      wj;

  return [uVal, vVal];
}

// ── latLonToVector3 ───────────────────────────────────────────────────────────

/**
 * Convert (lat°, lon°, radius) to a THREE.Vector3 on a sphere.
 *
 *   phi   = (90 - lat) * PI/180   (polar angle from +Y)
 *   theta = (lon + 180) * PI/180  (azimuthal, matching react-globe.gl convention)
 *
 *   x = -radius * sin(phi) * cos(theta)
 *   y =  radius * cos(phi)
 *   z =  radius * sin(phi) * sin(theta)
 */
export function latLonToVector3(lat: number, lon: number, radius: number): THREE.Vector3 {
  const phi   = (90 - lat)   * (Math.PI / 180);
  const theta = (lon + 180)  * (Math.PI / 180);
  return new THREE.Vector3(
    -radius * Math.sin(phi) * Math.cos(theta),
     radius * Math.cos(phi),
     radius * Math.sin(phi) * Math.sin(theta),
  );
}
