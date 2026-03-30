/**
 * WeatherGlobeGL — Three.js WebGL globe with 4 overlay layers:
 *
 *  • Site dots      — coloured by alert severity / temperature
 *  • Irradiance     — glowing yellow→orange halo per site (W/m²)
 *  • Cloud cover    — translucent white disc per high-cloud site
 *  • Wind arrows    — 3D cone on globe surface showing direction + speed
 *  • Wind particles — animated trails flowing from each site in wind direction
 *
 * Theme-aware (light/dark).  Click background → toggle rotation.
 */
import { useEffect, useRef, useCallback, useState } from 'react';
import Globe, { type GlobeMethods } from 'react-globe.gl';
import * as THREE from 'three';
import { Pause, Play, Sun, Cloud, Wind } from 'lucide-react';
import type { WeatherMapData, WeatherLayer } from '../types';
import { useWindData } from '../wind/useWindData';
import WindGPU from '../wind/WindGPU';
import CloudLayer from './CloudLayer';
import IrradianceLayer from './IrradianceLayer';

// ── Types ──────────────────────────────────────────────────────────────────
interface Props {
  mapData:        WeatherMapData | null;
  activeLayers:   WeatherLayer[];
  selectedSiteId: string | null;
  onSiteClick:    (siteId: string) => void;
  theme:          'light' | 'dark';
}

interface SitePoint {
  lat:           number;
  lng:           number;
  size:          number;
  color:         string;
  site_id:       string;
  site_name:     string;
  country:       string;
  temp:          number;
  wind:          number;
  wind_dir:      number;
  cloud:         number;
  irr:           number;
  humidity:      number;
  alert:         string | null;
}

// ── Constants ──────────────────────────────────────────────────────────────

const GLOBE_CONFIG = {
  dark: {
    globeImage:      '//unpkg.com/three-globe/example/img/earth-night.jpg',
    bumpImage:       '//unpkg.com/three-globe/example/img/earth-topology.png',
    backgroundImage: '//unpkg.com/three-globe/example/img/night-sky.png',
    atmosphere:      'rgba(0,140,255,0.6)',
    wrapperBg:       '#020810',
    tooltipBg:       'rgba(6,12,30,0.96)',
    tooltipBorder:   'rgba(0,140,255,0.4)',
    tooltipText:     '#c8d6e8',
    tooltipTitle:    '#e8f0fb',
    tooltipMuted:    '#8ca0b8',
    legendText:      'rgba(180,200,220,0.8)',
  },
  light: {
    globeImage:      '//unpkg.com/three-globe/example/img/earth-blue-marble.jpg',
    bumpImage:       '//unpkg.com/three-globe/example/img/earth-topology.png',
    backgroundImage: null,
    atmosphere:      'rgba(60,140,255,0.4)',
    wrapperBg:       '#0d1f3c',
    tooltipBg:       'rgba(255,255,255,0.97)',
    tooltipBorder:   'rgba(0,90,200,0.3)',
    tooltipText:     '#2d3748',
    tooltipTitle:    '#1a202c',
    tooltipMuted:    '#718096',
    legendText:      'rgba(200,220,240,0.9)',
  },
} as const;

// ── Helpers ────────────────────────────────────────────────────────────────
function tempToHex(t: number): string {
  const n = Math.max(0, Math.min(1, (t - 15) / 40));
  if (n < 0.33) {
    const s = n / 0.33;
    return `rgb(${Math.round(30 + s * 30)},${Math.round(180 + s * 60)},255)`;
  } else if (n < 0.66) {
    const s = (n - 0.33) / 0.33;
    return `rgb(${Math.round(60 + s * 195)},255,${Math.round(240 - s * 240)})`;
  } else {
    const s = (n - 0.66) / 0.34;
    return `rgb(255,${Math.round(255 - s * 200)},0)`;
  }
}

/** Convert lat/lng to Three.js world position on globe surface */
function latLngToVec3(lat: number, lng: number, r: number): THREE.Vector3 {
  const phi   = (90 - lat) * (Math.PI / 180);
  const theta = (lng + 180) * (Math.PI / 180);
  return new THREE.Vector3(
    -r * Math.sin(phi) * Math.cos(theta),
     r * Math.cos(phi),
     r * Math.sin(phi) * Math.sin(theta),
  );
}

/** Wind direction (meteorological degrees) → tangent vector on sphere surface */
function windDirToTangent(lat: number, lng: number, windDeg: number): THREE.Vector3 {
  const rad    = windDeg * (Math.PI / 180);
  const latR   = lat * (Math.PI / 180);
  const lngR   = lng * (Math.PI / 180);

  // North tangent (dP/dlat)
  const north = new THREE.Vector3(
    -Math.cos(latR) * Math.cos(lngR),
    -Math.sin(latR),
     Math.cos(latR) * Math.sin(lngR),   // sign adjusted for gl coord
  ).normalize();

  // East tangent (dP/dlng)
  const east = new THREE.Vector3(
    Math.sin(lngR),
    0,
    Math.cos(lngR),
  ).normalize();

  return new THREE.Vector3()
    .addScaledVector(north, Math.cos(rad))
    .addScaledVector(east,  Math.sin(rad))
    .normalize();
}

// ── Component ──────────────────────────────────────────────────────────────
export function WeatherGlobeGL({ mapData, activeLayers, selectedSiteId, onSiteClick, theme }: Props) {
  const globeRef      = useRef<GlobeMethods | undefined>(undefined);
  const wrapRef       = useRef<HTMLDivElement>(null);
  const pointsDataRef = useRef<SitePoint[]>([]);

  const [dims, setDims]             = useState({ w: 800, h: 400 });
  const [hovered, setHovered]       = useState<SitePoint | null>(null);
  const [mousePos, setMousePos]     = useState({ x: 0, y: 0 });
  const [isSpinning, setIsSpinning] = useState(true);
  const [globeReady, setGlobeReady]     = useState(false);
  const [activeLayer, setActiveLayer]   = useState<'wind' | 'cloud' | 'heatmap'>('wind');

  const showWind    = activeLayer === 'wind';
  const showCloud   = activeLayer === 'cloud';
  const showHeatmap = activeLayer === 'heatmap';

  // Always keep wind data loaded so switching back is instant
  const { grid: windGrid } = useWindData(true);

  const pointClickedRef = useRef(false);
  const cfg = GLOBE_CONFIG[theme];

  // ── Container resize ────────────────────────────────────────────────────
  useEffect(() => {
    if (!wrapRef.current) return;
    const ro = new ResizeObserver((entries) => {
      const { width, height } = entries[0].contentRect;
      setDims({ w: Math.round(width), h: Math.round(height) });
    });
    ro.observe(wrapRef.current);
    setDims({ w: wrapRef.current.offsetWidth, h: wrapRef.current.offsetHeight });
    return () => ro.disconnect();
  }, []);

  // ── Initial camera + controls ───────────────────────────────────────────
  useEffect(() => {
    const g = globeRef.current;
    if (!g) return;
    g.pointOfView({ lat: 20, lng: 118, altitude: 1.8 }, 1000);
    g.controls().enableDamping = true;
  }, [dims]);

  useEffect(() => {
    const g = globeRef.current;
    if (!g) return;
    g.controls().autoRotate      = isSpinning;
    g.controls().autoRotateSpeed = 0.35;
  }, [isSpinning, dims]);


  // ── Build point data ────────────────────────────────────────────────────
  const points: SitePoint[] = [];
  if (mapData) {
    const weatherMap = new Map(mapData.siteWeather.map((w) => [w.site_id, w]));
    for (const site of mapData.sites) {
      const w = weatherMap.get(site.site_id);
      if (!w) continue;

      const hasAlert   = w.temperature > 45 || w.wind_speed > 15 || w.cloud_cover > 80;
      const isCritical = w.temperature > 50 || w.wind_speed > 20;
      const isSelected = site.site_id === selectedSiteId;
      const showTemp   = activeLayers.includes('temperature');

      const color = isCritical  ? '#ff3b3b'
                  : hasAlert    ? '#ffa500'
                  : showTemp    ? tempToHex(w.temperature)
                  :               '#00d4aa';

      points.push({
        lat:      site.latitude,
        lng:      site.longitude,
        size:     isSelected ? 0.9 : hasAlert ? 0.65 : 0.45,
        color,
        site_id:  site.site_id,
        site_name:site.site_name,
        country:  site.country,
        temp:     w.temperature,
        wind:     w.wind_speed,
        wind_dir: w.wind_direction,
        cloud:    w.cloud_cover,
        irr:      w.irradiance,
        humidity: w.humidity,
        alert:    isCritical ? 'CRITICAL' : hasAlert ? 'ALERT' : null,
      });
    }
  }

  // Keep ref in sync
  pointsDataRef.current = points;

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    setMousePos({ x: e.clientX, y: e.clientY });
  }, []);

  const handleWrapperClick = useCallback(() => {
    if (pointClickedRef.current) { pointClickedRef.current = false; return; }
    setIsSpinning((prev) => !prev);
  }, []);

  const windDir = (deg: number) =>
    ['N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'][Math.round(deg / 45) % 8];

  const showTemp = activeLayers.includes('temperature');

  // ── Render ───────────────────────────────────────────────────────────────
  return (
    <div
      ref={wrapRef}
      style={{ width: '100%', height: '100%', position: 'relative', background: cfg.wrapperBg }}
      onMouseMove={handleMouseMove}
      onClick={handleWrapperClick}
    >
      <Globe
        ref={globeRef}
        width={dims.w}
        height={dims.h}
        onGlobeReady={() => setGlobeReady(true)}
        globeImageUrl={cfg.globeImage}
        bumpImageUrl={cfg.bumpImage}
        backgroundImageUrl={cfg.backgroundImage ?? undefined}
        atmosphereColor={cfg.atmosphere}
        atmosphereAltitude={0.18}
        showGraticules={false}
        pointsData={points}
        pointLat="lat"
        pointLng="lng"
        pointColor="color"
        pointAltitude={0.01}
        pointRadius="size"
        pointResolution={8}
        pointsMerge={false}
        onPointClick={(pt) => {
          pointClickedRef.current = true;
          onSiteClick((pt as SitePoint).site_id);
        }}
        onPointHover={(pt) => setHovered(pt as SitePoint | null)}
      />

      {/* ── Three.js overlay layers ── */}
      <WindGPU         globeRef={globeRef} globeReady={globeReady} grid={windGrid} active={showWind} />
      <CloudLayer      globeRef={globeRef} globeReady={globeReady} grid={windGrid} active={showCloud} />
      <IrradianceLayer globeRef={globeRef} globeReady={globeReady} grid={windGrid} active={showHeatmap} />

      {/* ── Layer toggle buttons ── */}
      <div
        style={{
          position: 'absolute', top: 12, left: '50%', transform: 'translateX(-50%)',
          zIndex: 20, display: 'flex', gap: 8,
        }}
        onClick={(e) => e.stopPropagation()}
      >
        {([
          { key: 'wind'    as const, label: 'Wind Stream', icon: <Wind size={13} />,  active: showWind,    color: '#38c8ff' },
          { key: 'cloud'   as const, label: 'Cloud Cover', icon: <Cloud size={13} />, active: showCloud,   color: '#aac8ff' },
          { key: 'heatmap' as const, label: 'Irradiance',  icon: <Sun size={13} />,   active: showHeatmap, color: '#ffb347' },
        ]).map(({ key, label, icon, active, color }) => (
          <button
            key={label}
            onClick={() => setActiveLayer(key)}
            style={{
              display: 'flex', alignItems: 'center', gap: 6,
              background: active ? `${color}28` : 'rgba(6,12,28,0.7)',
              border: `1px solid ${active ? color : 'rgba(255,255,255,0.12)'}`,
              borderRadius: 20, padding: '5px 14px', cursor: 'pointer',
              color: active ? color : 'rgba(160,185,215,0.75)',
              fontSize: 12, fontWeight: active ? 700 : 500,
              backdropFilter: 'blur(8px)', transition: 'all 0.2s',
            }}
          >
            {icon} {label}
          </button>
        ))}
      </div>

      {/* ── Spin button ── */}
      <button
        onClick={(e) => { e.stopPropagation(); setIsSpinning((prev) => !prev); }}
        style={{
          position: 'absolute', bottom: 10, left: 10, zIndex: 20,
          display: 'flex', alignItems: 'center', gap: 4,
          background: 'rgba(0,0,0,0.45)', border: '1px solid rgba(255,255,255,0.15)',
          borderRadius: 6, padding: '3px 8px', cursor: 'pointer',
          color: 'rgba(200,220,240,0.85)', fontSize: 11, fontWeight: 600,
        }}
      >
        {isSpinning ? <><Pause size={9} /> Pause</> : <><Play size={9} /> Rotate</>}
      </button>

      {/* ── Tooltip ── */}
      {hovered && (
        <div style={{
          position: 'fixed', left: mousePos.x + 14, top: mousePos.y - 10,
          zIndex: 900, background: cfg.tooltipBg,
          border: `1px solid ${cfg.tooltipBorder}`, borderRadius: 8,
          padding: '8px 12px', fontSize: 14, color: cfg.tooltipText,
          pointerEvents: 'none', boxShadow: '0 4px 24px rgba(0,0,0,0.4)',
          minWidth: 180,
        }}>
          <div style={{ fontWeight: 700, fontSize: 15, color: cfg.tooltipTitle, marginBottom: 6, display: 'flex', alignItems: 'center', gap: 6 }}>
            {hovered.alert && (
              <span style={{
                fontSize: 11, fontWeight: 700,
                background: hovered.alert === 'CRITICAL' ? '#c0392b' : '#c87700',
                color: '#fff', borderRadius: 3, padding: '1px 5px',
              }}>{hovered.alert}</span>
            )}
            {hovered.site_name}
          </div>
          <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '2px 10px', color: cfg.tooltipMuted }}>
            <span>ID</span><span style={{ color: cfg.tooltipText, fontFamily: 'monospace', fontWeight: 600 }}>{hovered.site_id}</span>
            <span>Country</span><span style={{ color: cfg.tooltipText, fontWeight: 600 }}>{hovered.country}</span>
            <span>Temp</span>
            <span style={{ fontWeight: 700, color: hovered.temp > 45 ? '#ff4d4f' : hovered.temp > 35 ? '#ffa500' : '#52c41a' }}>
              {hovered.temp}°C
            </span>
            <span>Wind</span><span style={{ color: cfg.tooltipText }}>{hovered.wind} m/s {windDir(hovered.wind_dir)}</span>
            <span>Cloud</span><span style={{ color: cfg.tooltipText }}>{hovered.cloud}%</span>
            <span>Irradiance</span><span style={{ color: '#38b2ff' }}>{hovered.irr} W/m²</span>
            <span>Humidity</span><span style={{ color: cfg.tooltipText }}>{hovered.humidity}%</span>
          </div>
        </div>
      )}

      {/* ── Legend ── */}
      <div style={{ position: 'absolute', bottom: 10, right: 10, zIndex: 10, display: 'flex', flexDirection: 'column', gap: 3 }}>
        {[
          { color: '#ff3b3b', label: 'Critical alert' },
          { color: '#ffa500', label: 'Active alert' },
          { color: '#00d4aa', label: 'Normal' },
        ].map(({ color, label }) => (
          <div key={label} style={{ display: 'flex', alignItems: 'center', gap: 5, fontSize: 11, color: cfg.legendText }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: color, display: 'inline-block', flexShrink: 0 }} />
            {label}
          </div>
        ))}
        {showTemp && (
          <div style={{ marginTop: 4, fontSize: 11, color: cfg.legendText }}>
            <div style={{ marginBottom: 2 }}>Temp (°C)</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span>15</span>
              <div style={{ width: 60, height: 4, borderRadius: 2, background: 'linear-gradient(to right,#1eb4ff,#00ff88,#ff8800)' }} />
              <span>55</span>
            </div>
          </div>
        )}
        {showHeatmap && (
          <div style={{ marginTop: 2, fontSize: 11, color: cfg.legendText }}>
            <div style={{ marginBottom: 2 }}>Irradiance (W/m²)</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span>0</span>
              <div style={{ width: 60, height: 4, borderRadius: 2, background: 'linear-gradient(to right,#8b2000,#ff6600,#ffe000)' }} />
              <span>900</span>
            </div>
          </div>
        )}
        {showCloud && (
          <div style={{ marginTop: 2, fontSize: 11, color: cfg.legendText }}>
            <div style={{ marginBottom: 2 }}>Cloud cover</div>
            <div style={{ display: 'flex', alignItems: 'center', gap: 3 }}>
              <span>25%</span>
              <div style={{ width: 60, height: 4, borderRadius: 2, background: 'linear-gradient(to right,rgba(200,210,240,0.3),rgba(240,242,255,0.9))' }} />
              <span>100%</span>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
