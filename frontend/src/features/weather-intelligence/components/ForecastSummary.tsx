/**
 * 24/48/72/7d forecast summary per site — displayed inside the right panel.
 * Shows avg temperature, cloud cover, wind speed, and irradiance per horizon.
 */
import { useState } from 'react';
import { Sun, Cloud, Wind, Zap } from 'lucide-react';
import type { SiteForecast, ForecastPoint } from '../types';

interface Props {
  forecasts: SiteForecast[];
  loading:   boolean;
}

type Horizon = '24h' | '48h' | '72h' | '7d';
const HORIZON_HOURS: Record<Horizon, number> = { '24h': 24, '48h': 48, '72h': 72, '7d': 168 };

function avg(points: ForecastPoint[], field: keyof ForecastPoint): number {
  if (!points.length) return 0;
  return points.reduce((s, p) => s + (p[field] as number), 0) / points.length;
}

function irradianceColor(irr: number): string {
  if (irr > 600) return 'var(--color-warning)';
  if (irr > 300) return 'var(--color-success)';
  return 'var(--text-tertiary)';
}

export function ForecastSummary({ forecasts, loading }: Props) {
  const [horizon, setHorizon] = useState<Horizon>('24h');

  if (loading) {
    return (
      <div>
        <div className="chart-card-header">
          <span className="chart-card-title">Forecast Summary</span>
        </div>
        {Array.from({ length: 3 }).map((_, i) => (
          <div key={i} className="p-3 border-b" style={{ borderColor: 'var(--border-color)' }}>
            <div className="skeleton h-3 w-32 mb-2" />
            <div className="skeleton h-3 w-full mb-1" />
            <div className="skeleton h-3 w-3/4" />
          </div>
        ))}
      </div>
    );
  }

  if (!forecasts.length) {
    return (
      <div className="p-4 text-center hint-text">No forecast data available for current filters.</div>
    );
  }

  return (
    <div>
      {/* Header + horizon picker */}
      <div className="chart-card-header">
        <span className="chart-card-title">Forecast Summary</span>
        <div className="flex items-center gap-1">
          {(['24h', '48h', '72h', '7d'] as Horizon[]).map((h) => (
            <button
              key={h}
              onClick={() => setHorizon(h)}
              className={horizon === h ? 'btn-primary' : 'btn-secondary'}
              style={{ padding: '3px 8px', fontSize: 14, minWidth: 36 }}
            >
              {h}
            </button>
          ))}
        </div>
      </div>

      {/* Site forecast cards */}
      <div className="overflow-y-auto" style={{ maxHeight: 340 }}>
        {forecasts.map((fc) => {
          const pts      = fc.forecast.slice(0, HORIZON_HOURS[horizon]);
          const dayPts   = pts.filter(p => p.irradiance > 10);  // sun hours only
          const avgTemp  = avg(dayPts.length ? dayPts : pts, 'temperature');
          const avgCloud = avg(dayPts.length ? dayPts : pts, 'cloud_cover');
          const avgWind  = avg(pts, 'wind_speed');
          const avgIrr   = dayPts.length ? avg(dayPts, 'irradiance') : 0;

          return (
            <div
              key={fc.site_id}
              className="p-3"
              style={{ borderBottom: '1px solid var(--border-color)' }}
            >
              {/* Asset code */}
              <p
                className="body-text font-medium"
                style={{
                  fontSize:      15,
                  color:         'var(--text-primary)',
                  fontFamily:    'monospace',
                  letterSpacing: '0.03em',
                  marginBottom:  6,
                }}
              >
                {fc.site_id}
              </p>

              {/* 4-metric row — all averages over sun hours only (irr > 10 W/m²) */}
              <div className="flex items-center gap-3 flex-wrap">
                <span className="hint-text flex items-center gap-1">
                  <Sun size={11} /> {avgTemp.toFixed(1)}°C
                </span>
                <span className="hint-text flex items-center gap-1">
                  <Cloud size={11} /> {avgCloud.toFixed(0)}%
                </span>
                <span className="hint-text flex items-center gap-1">
                  <Wind size={11} /> {avgWind.toFixed(1)} m/s
                </span>
                <span className="hint-text flex items-center gap-1" style={{ color: irradianceColor(avgIrr) }}>
                  <Zap size={11} /> {avgIrr.toFixed(0)} W/m²
                </span>
                <span className="hint-text flex items-center gap-1" style={{ color: 'var(--color-warning)', fontSize: 12 }}>
                  ☀ {dayPts.length}h sun
                </span>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
