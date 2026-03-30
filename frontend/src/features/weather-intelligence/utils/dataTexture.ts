/**
 * dataTexture.ts — Build THREE.DataTexture objects from WindGrid data.
 *
 * Layout (all textures):
 *   360 × 181 pixels
 *   Row 0   = lat = -90 (south pole)
 *   Row 180 = lat =  90 (north pole)
 *   Col 0   = lng = -180
 *   Col 359 = lng ≈ +179
 */

import * as THREE from 'three';
import type { WindGrid } from '../wind/windUtils';

// ── Constants ──────────────────────────────────────────────────────────────────
export const TEX_W = 360;
export const TEX_H = 181;

// ── Helpers ────────────────────────────────────────────────────────────────────

/** Bilinear sample of a flat Float32Array grid at continuous (fi, fj) */
function bilinear(
  data: Float32Array,
  nLats: number,
  nLngs: number,
  fi: number,
  fj: number,
): number {
  const i0 = Math.floor(fi);
  const j0 = Math.floor(fj);
  const i1 = Math.min(i0 + 1, nLats - 1);
  const j1 = Math.min(j0 + 1, nLngs - 1);
  const wi = fi - i0;
  const wj = fj - j0;
  return (
    data[i0 * nLngs + j0] * (1 - wi) * (1 - wj) +
    data[i0 * nLngs + j1] * (1 - wi) * wj +
    data[i1 * nLngs + j0] * wi * (1 - wj) +
    data[i1 * nLngs + j1] * wi * wj
  );
}

/** Physics fallback wind (Hadley/Ferrel/Polar circulation belts) */
function physicsWind(lat: number, lng: number): [number, number] {
  const lngRad = (lng * Math.PI) / 180;
  const latRad = (lat * Math.PI) / 180;
  const absLat = Math.abs(lat);
  let u: number;
  if (absLat < 20) {
    u = -4.5 - 1.5 * Math.cos(lngRad);
  } else if (absLat < 60) {
    u = 6.0 + 3.0 * Math.sin(latRad * 2.5);
  } else {
    u = -3.0;
  }
  const v = 2.5 * Math.sin(latRad * 3.0 + lngRad * 1.5);
  return [u, v];
}

/** Physics fallback cloud cover (0-100) using Hadley cell model */
function physicsCloud(lat: number): number {
  const absLat = Math.abs(lat);
  // ITCZ (0-10°): ~70%
  if (absLat < 10) return 70;
  // Subtropics (10-35°): ~18% (descending air, clear)
  if (absLat < 35) return 18;
  // Mid-latitudes (35-60°): ~62%
  if (absLat < 60) return 62;
  // Polar (60-90°): ~65%
  return 65;
}

/** Physics fallback irradiance (W/m²) — daily-mean clear-sky potential.
 *
 * Uses solar-noon elevation (hour angle = 0) scaled by 2/π to represent
 * the day-averaged value.  This avoids the hard day/night terminator and
 * shows irradiance POTENTIAL across the whole globe — appropriate for a
 * solar-energy dashboard where location capacity matters more than the
 * instantaneous moment.
 */
function physicsIrr(lat: number): number {
  const now = new Date();
  const dayOfYear = Math.floor(
    (Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()) -
      Date.UTC(now.getUTCFullYear(), 0, 0)) /
      86400000,
  );

  // Solar declination
  const declination = 23.45 * Math.sin(((360 * (284 + dayOfYear)) / 365) * (Math.PI / 180));
  const decRad = (declination * Math.PI) / 180;
  const latRad = (lat * Math.PI) / 180;

  // Solar noon elevation (hour angle = 0)
  const sinNoon =
    Math.sin(latRad) * Math.sin(decRad) + Math.cos(latRad) * Math.cos(decRad);

  // Daily mean ≈ noon × (2/π); floor at 40 W/m² so no area is completely dark
  return Math.max(40, 920 * Math.max(0, sinNoon) * (2 / Math.PI));
}

// ── buildWindTexture ───────────────────────────────────────────────────────────

/**
 * 360×181 RGBA FloatType DataTexture encoding wind components.
 *   R = (u/25 + 1) / 2   — east  component normalised 0–1
 *   G = (v/25 + 1) / 2   — north component normalised 0–1
 *   B = speed / 25        — wind speed normalised 0–1
 *   A = 1
 */
export function buildWindTexture(grid: WindGrid | null): THREE.DataTexture {
  const data = new Float32Array(TEX_W * TEX_H * 4);

  for (let row = 0; row < TEX_H; row++) {
    // Row 0 = lat -90, Row 180 = lat 90
    const lat = -90 + row;

    for (let col = 0; col < TEX_W; col++) {
      // Col 0 = lng -180
      const lng = -180 + col;
      const idx = (row * TEX_W + col) * 4;

      let u: number;
      let v: number;

      if (grid) {
        const { nLats, nLngs, latMin, latStep, lngMin, lngStep } = grid;
        const fi = (lat - latMin) / latStep;
        const fj = (lng - lngMin) / lngStep;

        if (fi >= 0 && fi <= nLats - 1 && fj >= 0 && fj <= nLngs - 1) {
          u = bilinear(grid.u, nLats, nLngs, fi, fj);
          v = bilinear(grid.v, nLats, nLngs, fi, fj);
        } else {
          [u, v] = physicsWind(lat, lng);
        }
      } else {
        [u, v] = physicsWind(lat, lng);
      }

      const speed = Math.sqrt(u * u + v * v);

      data[idx + 0] = (u / 25 + 1) / 2;           // R
      data[idx + 1] = (v / 25 + 1) / 2;           // G
      data[idx + 2] = Math.min(speed / 25, 1);     // B
      data[idx + 3] = 1;                           // A
    }
  }

  const tex = new THREE.DataTexture(data, TEX_W, TEX_H, THREE.RGBAFormat, THREE.FloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ── buildCloudTexture ──────────────────────────────────────────────────────────

/**
 * 360×181 RGBA FloatType DataTexture encoding cloud cover.
 *   R = cloud / 100   — cloud cover normalised 0–1
 *   A = 1
 */
export function buildCloudTexture(grid: WindGrid | null): THREE.DataTexture {
  const data = new Float32Array(TEX_W * TEX_H * 4);

  for (let row = 0; row < TEX_H; row++) {
    const lat = -90 + row;

    for (let col = 0; col < TEX_W; col++) {
      const lng = -180 + col;
      const idx = (row * TEX_W + col) * 4;

      let cloud: number;

      if (grid) {
        const { nLats, nLngs, latMin, latStep, lngMin, lngStep } = grid;
        const fi = (lat - latMin) / latStep;
        const fj = (lng - lngMin) / lngStep;

        if (fi >= 0 && fi <= nLats - 1 && fj >= 0 && fj <= nLngs - 1) {
          cloud = bilinear(grid.cloud, nLats, nLngs, fi, fj);
        } else {
          cloud = physicsCloud(lat);
        }
      } else {
        cloud = physicsCloud(lat);
      }

      data[idx + 0] = Math.max(0, Math.min(cloud / 100, 1)); // R
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 1; // A
    }
  }

  const tex = new THREE.DataTexture(data, TEX_W, TEX_H, THREE.RGBAFormat, THREE.FloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}

// ── buildIrradianceTexture ─────────────────────────────────────────────────────

/**
 * 360×181 RGBA FloatType DataTexture encoding solar irradiance.
 *   R = irr / 920   — irradiance normalised 0–1 (clamped)
 *   A = 1
 */
export function buildIrradianceTexture(grid: WindGrid | null): THREE.DataTexture {
  const data = new Float32Array(TEX_W * TEX_H * 4);

  for (let row = 0; row < TEX_H; row++) {
    const lat = -90 + row;

    for (let col = 0; col < TEX_W; col++) {
      const lng = -180 + col;
      const idx = (row * TEX_W + col) * 4;

      let irr: number;

      if (grid) {
        const { nLats, nLngs, latMin, latStep, lngMin, lngStep } = grid;
        const fi = (lat - latMin) / latStep;
        const fj = (lng - lngMin) / lngStep;

        if (fi >= 0 && fi <= nLats - 1 && fj >= 0 && fj <= nLngs - 1) {
          irr = bilinear(grid.irr, nLats, nLngs, fi, fj);
          // If real data is nighttime-zero, use daily-mean potential instead
          if (irr < 10) irr = physicsIrr(lat);
        } else {
          irr = physicsIrr(lat);
        }
      } else {
        irr = physicsIrr(lat);
      }

      data[idx + 0] = Math.max(0, Math.min(irr / 920, 1)); // R
      data[idx + 1] = 0;
      data[idx + 2] = 0;
      data[idx + 3] = 1; // A
    }
  }

  const tex = new THREE.DataTexture(data, TEX_W, TEX_H, THREE.RGBAFormat, THREE.FloatType);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.ClampToEdgeWrapping;
  tex.minFilter = THREE.LinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.needsUpdate = true;
  return tex;
}
