/**
 * WeatherMap — Leaflet map with:
 *  • Animated wind particle canvas overlay
 *  • Temperature heatmap canvas
 *  • Cloud density canvas
 *  • Site markers with weather popup tooltips
 */

import { useEffect, useRef, useCallback } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import type { WeatherMapData, WeatherLayer, WindGridPoint, SiteWeather, WeatherSite } from '../types';
import {
  GRID_LAT_MIN, GRID_LNG_MIN,
  GRID_LAT_STEP, GRID_LNG_STEP, GRID_COLS,
} from '../mockData';

// ── Types ─────────────────────────────────────────────────────
interface Particle {
  lat:    number;
  lng:    number;
  age:    number;
  maxAge: number;
}

interface Props {
  mapData:        WeatherMapData | null;
  activeLayers:   WeatherLayer[];
  selectedSiteId: string | null;
  onSiteClick:    (siteId: string) => void;
}

// ── Grid interpolation ────────────────────────────────────────
function interpolateWind(lat: number, lng: number, grid: WindGridPoint[]): { u: number; v: number } {
  const x = (lng - GRID_LNG_MIN) / GRID_LNG_STEP;
  const y = (lat - GRID_LAT_MIN) / GRID_LAT_STEP;

  const x0 = Math.max(0, Math.min(Math.floor(x), GRID_COLS - 2));
  const x1 = x0 + 1;
  const y0 = Math.max(0, Math.floor(y));
  const rows = Math.ceil(grid.length / GRID_COLS);
  const y1   = Math.min(y0 + 1, rows - 1);

  const fx = x - x0;
  const fy = y - y0;

  const q = (row: number, col: number) => grid[row * GRID_COLS + col] ?? { u: 0, v: 0 };
  const q00 = q(y0, x0); const q10 = q(y0, x1);
  const q01 = q(y1, x0); const q11 = q(y1, x1);

  return {
    u: (1 - fx) * (1 - fy) * q00.u + fx * (1 - fy) * q10.u + (1 - fx) * fy * q01.u + fx * fy * q11.u,
    v: (1 - fx) * (1 - fy) * q00.v + fx * (1 - fy) * q10.v + (1 - fx) * fy * q01.v + fx * fy * q11.v,
  };
}


// ── Colour helpers ────────────────────────────────────────────
/** Map temperature 0–55°C → rgba string */
function tempToRgba(t: number, alpha = 0.55): string {
  const n = Math.max(0, Math.min(1, (t - 10) / 45));
  if (n < 0.25) {
    const s = n / 0.25;
    return `rgba(${Math.round(s*50)},${Math.round(100+s*100)},255,${alpha})`;
  } else if (n < 0.5) {
    const s = (n - 0.25) / 0.25;
    return `rgba(${Math.round(50+s*205)},255,${Math.round(255-s*255)},${alpha})`;
  } else if (n < 0.75) {
    const s = (n - 0.5) / 0.25;
    return `rgba(255,${Math.round(255-s*155)},0,${alpha})`;
  } else {
    const s = (n - 0.75) / 0.25;
    return `rgba(255,${Math.round(100-s*100)},0,${alpha + s*0.1})`;
  }
}

/** Wind speed → rgba */
function windSpeedToRgba(speed: number, alpha = 0.8): string {
  const n = Math.min(1, speed / 18);
  const r = Math.round(n * 255);
  const g = Math.round((1 - n) * 180 + 50);
  return `rgba(${r},${g},255,${alpha})`;
}

// ── Marker factory ────────────────────────────────────────────
function makeSiteIcon(hasAlert: boolean, alertSeverity?: string): L.DivIcon {
  const color = hasAlert
    ? alertSeverity === 'critical' ? '#c0392b'
    : alertSeverity === 'high'     ? '#c87700'
    : '#0072ce'
    : '#0f7b3c';

  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="28" height="38" viewBox="0 0 28 38">
    <filter id="s"><feDropShadow dx="1" dy="2" stdDeviation="2" flood-opacity="0.3"/></filter>
    <path d="M14 0C8.5 0 4 4.5 4 10c0 7 10 21 10 21S24 17 24 10C24 4.5 19.5 0 14 0z"
          fill="${color}" filter="url(#s)"/>
    <circle cx="14" cy="10" r="5" fill="white" opacity="0.9"/>
    <circle cx="14" cy="10" r="3" fill="${color}"/>
  </svg>`;

  return L.divIcon({
    html: `<div style="line-height:0">${svg}</div>`,
    iconSize:   [28, 38],
    iconAnchor: [14, 38],
    popupAnchor:[0, -40],
    className:  '',
  });
}

function buildPopupHtml(site: WeatherSite, w: SiteWeather): string {
  const windDir = ['N','NE','E','SE','S','SW','W','NW'][Math.round(w.wind_direction / 45) % 8];
  const tempColor = w.temperature > 45 ? '#ff4d4f' : w.temperature > 35 ? '#fa8c16' : '#52c41a';
  return `
    <div style="min-width:230px;font-family:Inter,system-ui,sans-serif;font-size:15px;line-height:1.6;
                background:#0d1829;color:#c8d6e8;border-radius:8px;padding:2px">
      <div style="font-weight:700;font-size:16px;color:#e8f0fb;margin-bottom:8px;padding-bottom:6px;
                  border-bottom:1px solid rgba(0,114,206,0.5);display:flex;align-items:center;gap:6px">
        <span style="display:inline-block;width:8px;height:8px;border-radius:50%;background:#0072ce;flex-shrink:0"></span>
        ${site.site_name}
      </div>
      <div style="display:grid;grid-template-columns:auto 1fr;gap:3px 12px;margin-bottom:8px">
        <span style="color:#5b7fa6;font-size:14px">Country</span>
        <span style="font-weight:600;color:#c8d6e8">${site.country}</span>
        <span style="color:#5b7fa6;font-size:14px">Capacity</span>
        <span style="font-weight:600;color:#38b2ff">${site.capacity_mw} MW</span>
        <span style="color:#5b7fa6;font-size:14px">Temperature</span>
        <span style="font-weight:700;color:${tempColor}">${w.temperature}°C</span>
        <span style="color:#5b7fa6;font-size:14px">Wind</span>
        <span style="font-weight:600;color:#c8d6e8">${w.wind_speed} m/s ${windDir}</span>
        <span style="color:#5b7fa6;font-size:14px">Cloud</span>
        <span style="font-weight:600;color:#c8d6e8">${w.cloud_cover}%</span>
        <span style="color:#5b7fa6;font-size:14px">Irradiance</span>
        <span style="font-weight:600;color:#38b2ff">${w.irradiance} W/m²</span>
        <span style="color:#5b7fa6;font-size:14px">Humidity</span>
        <span style="font-weight:600;color:#c8d6e8">${w.humidity}%</span>
      </div>
      <div style="font-size:12.5px;color:#3d5a7a;border-top:1px solid rgba(0,114,206,0.2);padding-top:4px">
        ${site.site_id} · ${site.portfolio} · ${new Date(w.timestamp).toLocaleTimeString()}
      </div>
    </div>`;
}

// ── Constants ─────────────────────────────────────────────────
const PARTICLE_COUNT  = 550;   // more particles for large globe display
const PARTICLE_LIFE   = 120;   // frames
// pixels-per-(m/s) per-frame at zoom 4 — scales with zoom
const WIND_PX_SCALE   = 0.18;
const APAC = { north: 45, south: 1, west: 94, east: 146 };

// ── Component ─────────────────────────────────────────────────
export function WeatherMap({ mapData, activeLayers, selectedSiteId, onSiteClick }: Props) {
  const containerRef = useRef<HTMLDivElement>(null);
  const mapRef       = useRef<L.Map | null>(null);
  const canvasRef    = useRef<HTMLCanvasElement | null>(null);
  const animRef      = useRef<number>(0);
  const particlesRef = useRef<Particle[]>([]);
  const markersRef   = useRef<L.Marker[]>([]);

  // Spawn a particle at a random APAC lat/lng
  const spawnParticle = useCallback((): Particle => ({
    lat:    APAC.south + Math.random() * (APAC.north - APAC.south),
    lng:    APAC.west  + Math.random() * (APAC.east  - APAC.west),
    age:    0,
    maxAge: PARTICLE_LIFE * (0.5 + Math.random() * 0.5),
  }), []);

  // ── Initialise Leaflet map once ───────────────────────────
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center:      [20, 118] as [number, number],
      zoom:        4,
      zoomControl: false,
      attributionControl: true,
    });

    // CARTO Dark Matter — deep-space aesthetic for globe visualization
    L.tileLayer('https://{s}.basemaps.cartocdn.com/dark_all/{z}/{x}/{y}{r}.png', {
      attribution: '&copy; <a href="https://openstreetmap.org/copyright">OpenStreetMap</a> &copy; <a href="https://carto.com/attributions">CARTO</a>',
      subdomains:  'abcd',
      maxZoom:     19,
    }).addTo(map);

    L.control.zoom({ position: 'topright' }).addTo(map);

    mapRef.current = map;

    // Create canvas overlay (pointer-events: none so map interaction works)
    const canvas = document.createElement('canvas');
    Object.assign(canvas.style, {
      position:      'absolute',
      top:           '0',
      left:          '0',
      width:         '100%',
      height:        '100%',
      pointerEvents: 'none',
      zIndex:        '400',
    });
    containerRef.current.appendChild(canvas);
    canvasRef.current = canvas;

    const resize = () => {
      if (!containerRef.current || !canvasRef.current) return;
      canvasRef.current.width  = containerRef.current.offsetWidth;
      canvasRef.current.height = containerRef.current.offsetHeight;
    };
    resize();

    const resizeObs = new ResizeObserver(resize);
    if (containerRef.current) resizeObs.observe(containerRef.current);

    // Seed particles
    particlesRef.current = Array.from({ length: PARTICLE_COUNT }, spawnParticle);

    return () => {
      resizeObs.disconnect();
      cancelAnimationFrame(animRef.current);
      markersRef.current.forEach((m) => m.remove());
      markersRef.current = [];
      map.remove();
      mapRef.current = null;
    };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // ── Update site markers when data / selection changes ──────
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapData) return;

    markersRef.current.forEach((m) => m.remove());
    markersRef.current = [];

    const weatherBysite = new Map(mapData.siteWeather.map((w) => [w.site_id, w]));

    mapData.sites.forEach((site) => {
      const w = weatherBysite.get(site.site_id);
      if (!w) return;

      const hasAlert = w.temperature > 45 || w.wind_speed > 15 || w.cloud_cover > 80;
      const severity = w.temperature > 50 || w.wind_speed > 20 ? 'critical'
                     : hasAlert ? 'high'
                     : undefined;

      const marker = L.marker([site.latitude, site.longitude], {
        icon:  makeSiteIcon(hasAlert, severity),
        title: site.site_name,
        zIndexOffset: selectedSiteId === site.site_id ? 1000 : 0,
      });

      marker.bindPopup(buildPopupHtml(site, w), { maxWidth: 280 });
      marker.on('click', () => onSiteClick(site.site_id));
      marker.addTo(map);
      markersRef.current.push(marker);

      if (selectedSiteId === site.site_id) {
        marker.openPopup();
      }
    });
  }, [mapData, selectedSiteId, onSiteClick]);

  // ── Canvas draw + animation ───────────────────────────────
  useEffect(() => {
    const map    = mapRef.current;
    const canvas = canvasRef.current;
    if (!map || !canvas || !mapData) return;

    const windGrid  = mapData.windGrid;
    const tempGrid  = mapData.temperatureGrid;
    const cloudGrid = mapData.cloudGrid;

    const showWind  = activeLayers.includes('wind');
    const showTemp  = activeLayers.includes('temperature');
    const showCloud = activeLayers.includes('cloud');

    // ── Static layers (temp + cloud) drawn once per render ──
    function drawStaticLayers(ctx: CanvasRenderingContext2D) {
      if (showTemp) {
        // Draw temperature heatmap — radial gradients at grid points
        for (const pt of tempGrid) {
          const px = map!.latLngToContainerPoint([pt.lat, pt.lng]);
          const r  = Math.max(20, 60 / map!.getZoom() * 4);
          const grd = ctx.createRadialGradient(px.x, px.y, 0, px.x, px.y, r);
          const col = tempToRgba(pt.value, 0.55);
          grd.addColorStop(0,   col);
          grd.addColorStop(1,   'rgba(0,0,0,0)');
          ctx.fillStyle = grd;
          ctx.beginPath();
          ctx.arc(px.x, px.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }

      if (showCloud) {
        // Blue-grey cloud blobs where cover > 30%
        for (const pt of cloudGrid) {
          if (pt.value < 30) continue;
          const px    = map!.latLngToContainerPoint([pt.lat, pt.lng]);
          const alpha = (pt.value - 30) / 70 * 0.45;
          const r     = Math.max(18, 55 / map!.getZoom() * 4);
          const grd   = ctx.createRadialGradient(px.x, px.y, 0, px.x, px.y, r);
          grd.addColorStop(0,   `rgba(140,170,220,${alpha})`);
          grd.addColorStop(1,   'rgba(140,170,220,0)');
          ctx.fillStyle = grd;
          ctx.beginPath();
          ctx.arc(px.x, px.y, r, 0, Math.PI * 2);
          ctx.fill();
        }
      }
    }

    // ── Particle animation ───────────────────────────────────
    let frameCount = 0;

    function animate() {
      animRef.current = requestAnimationFrame(animate);
      const ctx = canvas!.getContext('2d');
      if (!ctx) return;

      frameCount++;

      // Full clear on static layer update, trail fade for wind
      if (showWind) {
        ctx.fillStyle = 'rgba(0,0,0,0.04)';
        ctx.fillRect(0, 0, canvas!.width, canvas!.height);
      } else {
        ctx.clearRect(0, 0, canvas!.width, canvas!.height);
      }

      // Redraw static layers every 8 frames (cheap enough)
      if (frameCount % 8 === 0 || !showWind) {
        if (!showWind) ctx.clearRect(0, 0, canvas!.width, canvas!.height);
        drawStaticLayers(ctx);
      }

      if (!showWind) return;

      // Advance + draw particles
      const zoom      = map!.getZoom();
      const speedScale = WIND_PX_SCALE * Math.pow(2, zoom - 4);

      particlesRef.current.forEach((p, i) => {
        // Respawn if out of APAC bounds or too old
        if (
          p.age >= p.maxAge ||
          p.lat < APAC.south || p.lat > APAC.north ||
          p.lng < APAC.west  || p.lng > APAC.east
        ) {
          particlesRef.current[i] = spawnParticle();
          return;
        }

        // Interpolate wind at particle position
        const { u, v } = interpolateWind(p.lat, p.lng, windGrid);
        const speed    = Math.sqrt(u * u + v * v);

        // Convert pixel displacement back to lat/lng delta
        // At zoom z: 1 px ≈ 360/(256*2^z) degrees lng; lat similar
        const degPerPx = 360 / (256 * Math.pow(2, zoom));
        const dLng     =  u * speedScale * degPerPx;
        const dLat     = -v * speedScale * degPerPx;  // v positive = northward

        // Get current pixel position
        const px = map!.latLngToContainerPoint([p.lat, p.lng]);

        // Draw particle trail segment
        const opacity = (1 - p.age / p.maxAge) * 0.8;
        ctx.strokeStyle = windSpeedToRgba(speed, opacity);
        ctx.lineWidth   = 1.2;
        ctx.beginPath();
        ctx.moveTo(px.x, px.y);
        ctx.lineTo(px.x + u * speedScale * 0.5, px.y - v * speedScale * 0.5);
        ctx.stroke();

        // Advance particle
        p.lat += dLat;
        p.lng += dLng;
        p.age++;
      });
    }

    // Start animation
    frameCount = 0;
    drawStaticLayers(canvasRef.current!.getContext('2d')!);
    animate();

    // Redraw static layers on map move (pan/zoom)
    const onMove = () => {
      const ctx = canvasRef.current?.getContext('2d');
      if (!ctx) return;
      if (!showWind) ctx.clearRect(0, 0, canvas!.width, canvas!.height);
      drawStaticLayers(ctx);
    };
    map.on('move zoom', onMove);

    return () => {
      cancelAnimationFrame(animRef.current);
      map.off('move zoom', onMove);
    };
  }, [mapData, activeLayers, spawnParticle]);

  // ── Legend for temperature ────────────────────────────────
  const showTempLegend = activeLayers.includes('temperature');

  return (
    <div style={{ position: 'relative', width: '100%', height: '100%' }}>
      {/* Leaflet map container */}
      <div ref={containerRef} style={{ width: '100%', height: '100%' }} />

      {/* Globe vignette — deep edge darkening gives depth/curvature illusion */}
      <div
        style={{
          position:      'absolute',
          inset:         0,
          pointerEvents: 'none',
          zIndex:        450,
          background:    'radial-gradient(ellipse at 50% 50%, transparent 45%, rgba(6,12,24,0.75) 80%, rgba(6,12,24,0.96) 100%)',
          borderRadius:  'inherit',
        }}
      />

      {/* Legends — stacked bottom-right so they don't block the map center */}
      <div
        style={{
          position: 'absolute',
          bottom:   10,
          right:    10,
          zIndex:   500,
          display:  'flex',
          flexDirection: 'column',
          gap:      4,
          alignItems: 'flex-end',
        }}
      >
        {activeLayers.includes('wind') && (
          <div
            style={{
              background:   'rgba(6,12,24,0.82)',
              border:       '1px solid rgba(0,114,206,0.3)',
              borderRadius: 5,
              padding:      '4px 8px',
              fontSize:     11,
              fontWeight:   600,
              color:        'rgba(180,200,220,0.85)',
            }}
          >
            <div style={{ marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Wind</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span>0</span>
              <div style={{ width: 70, height: 5, borderRadius: 3, background: 'linear-gradient(to right, rgba(0,180,255,0.8), rgba(255,100,0,0.8))' }} />
              <span>18+ m/s</span>
            </div>
          </div>
        )}
        {showTempLegend && (
          <div
            style={{
              background:   'rgba(6,12,24,0.82)',
              border:       '1px solid rgba(0,114,206,0.3)',
              borderRadius: 5,
              padding:      '4px 8px',
              fontSize:     11,
              fontWeight:   600,
              color:        'rgba(180,200,220,0.85)',
            }}
          >
            <div style={{ marginBottom: 3, textTransform: 'uppercase', letterSpacing: '0.06em' }}>Temp</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span>10°C</span>
              <div style={{ width: 70, height: 5, borderRadius: 3, background: 'linear-gradient(to right, #0064ff, #00c8ff, #ffff00, #ff8800, #ff2000)' }} />
              <span>55°C</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
