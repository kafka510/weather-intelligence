/**
 * KPI strip — compact horizontal bar beneath the globe.
 *
 * Shows live APAC portfolio-wide weather averages from Open-Meteo:
 *   • Avg Irradiance  (W/m²)  — solar potential
 *   • Avg Cloud Cover (%)     — weather impact
 *   • Avg Wind Speed  (m/s)   — structural risk
 *   • Active Alerts   (count) — operational status
 */
import { Sun, Cloud, Wind, TriangleAlert } from 'lucide-react';
import type { WeatherKpiSummary } from '../types';

interface Props {
  kpis:     WeatherKpiSummary | null;
  loading:  boolean;
  compact?: boolean;
}

interface CardDef {
  label:       string;
  value:       string;
  unit:        string;
  hint:        string;
  icon:        React.ReactNode;
  accentColor: string;
}

function buildCards(kpis: WeatherKpiSummary): CardDef[] {
  const irradianceColor = kpis.avg_irradiance > 600 ? 'var(--color-warning)'
                        : kpis.avg_irradiance > 300 ? 'var(--color-success)'
                        :                              'var(--color-info)';

  const cloudColor = kpis.avg_cloud_cover > 70 ? 'var(--color-danger)'
                   : kpis.avg_cloud_cover > 40 ? 'var(--color-warning)'
                   :                              'var(--color-success)';

  const windColor = kpis.avg_wind_speed > 15 ? 'var(--color-danger)'
                  : kpis.avg_wind_speed > 10 ? 'var(--color-warning)'
                  :                             'var(--color-info)';

  return [
    {
      label:       'Avg Irradiance',
      value:       kpis.avg_irradiance.toFixed(0),
      unit:        'W/m²',
      hint:        'Mean solar irradiance across all sites',
      icon:        <Sun size={13} />,
      accentColor: irradianceColor,
    },
    {
      label:       'Avg Cloud Cover',
      value:       kpis.avg_cloud_cover.toFixed(1),
      unit:        '%',
      hint:        'Mean cloud cover across all sites',
      icon:        <Cloud size={13} />,
      accentColor: cloudColor,
    },
    {
      label:       'Avg Wind Speed',
      value:       kpis.avg_wind_speed.toFixed(1),
      unit:        'm/s',
      hint:        'Mean wind speed across all sites',
      icon:        <Wind size={13} />,
      accentColor: windColor,
    },
    {
      label:       'Active Alerts',
      value:       String(kpis.active_alerts_count),
      unit:        'alerts',
      hint:        'Current threshold breaches across APAC',
      icon:        <TriangleAlert size={13} />,
      accentColor: kpis.active_alerts_count > 5 ? 'var(--color-danger)'
                 : kpis.active_alerts_count > 0 ? 'var(--color-warning)'
                 :                                 'var(--color-success)',
    },
  ];
}

export function WeatherKpiCards({ kpis, loading, compact = false }: Props) {
  const cards = kpis ? buildCards(kpis) : [];

  // ── Compact pill layout (globe view) ───────────────────────
  if (compact) {
    return (
      <div style={{ display: 'flex', gap: 8, alignItems: 'stretch' }}>
        {loading || !kpis
          ? Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="skeleton" style={{ flex: 1, height: 34, borderRadius: 6 }} />
            ))
          : cards.map((card) => (
              <div
                key={card.label}
                title={card.hint}
                style={{
                  flex:         1,
                  display:      'flex',
                  alignItems:   'center',
                  gap:          7,
                  padding:      '5px 8px',
                  background:   'var(--bg-secondary)',
                  border:       '1px solid var(--border-color)',
                  borderLeft:   `3px solid ${card.accentColor}`,
                  borderRadius: 6,
                  minWidth:     0,
                }}
              >
                <span style={{ color: card.accentColor, flexShrink: 0 }}>{card.icon}</span>
                <div style={{ minWidth: 0, flex: 1 }}>
                  <div
                    style={{
                      fontSize:      11,
                      fontWeight:    600,
                      color:         'var(--text-tertiary)',
                      textTransform: 'uppercase',
                      letterSpacing: '0.04em',
                      whiteSpace:    'nowrap',
                      overflow:      'hidden',
                      textOverflow:  'ellipsis',
                    }}
                  >
                    {card.label}
                  </div>
                  <div style={{ display: 'flex', alignItems: 'baseline', gap: 3 }}>
                    <span style={{ fontSize: 19, fontWeight: 700, color: 'var(--text-primary)', lineHeight: 1 }}>
                      {card.value}
                    </span>
                    {card.unit && (
                      <span style={{ fontSize: 11, fontWeight: 600, color: 'var(--text-tertiary)' }}>
                        {card.unit}
                      </span>
                    )}
                  </div>
                </div>
              </div>
            ))}
      </div>
    );
  }

  // ── Original grid layout ───────────────────────────────────
  return (
    <div className="kpi-grid" style={{ gridTemplateColumns: 'repeat(4, 1fr)' }}>
      {loading || !kpis
        ? Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="kpi-card">
              <div className="skeleton h-3 w-28 mb-2" />
              <div className="skeleton h-7 w-20 mb-1" />
              <div className="skeleton h-3 w-32" />
            </div>
          ))
        : cards.map((card) => (
            <div key={card.label} className="kpi-card" style={{ borderLeftColor: card.accentColor }}>
              <div className="flex items-start justify-between gap-2">
                <span className="kpi-label flex-1">{card.label}</span>
                <span className="kpi-icon shrink-0" style={{ color: card.accentColor }}>{card.icon}</span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="kpi-value">{card.value}</span>
                {card.unit && <span className="kpi-unit">{card.unit}</span>}
              </div>
              <p className="kpi-hint">{card.hint}</p>
            </div>
          ))}
    </div>
  );
}
