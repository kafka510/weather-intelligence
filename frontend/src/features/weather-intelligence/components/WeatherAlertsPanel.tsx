/**
 * Right panel — Active Alerts + Forecast Alerts + Forecast Summary stacked vertically.
 */
import { useState } from 'react';
import { TriangleAlert, Thermometer, Wind, Cloud, Zap, RefreshCw, Clock, CloudLightning, Snowflake, CloudRain, Tornado } from 'lucide-react';
import type { WeatherAlert, AlertSeverity, AlertType, SiteForecast } from '../types';
import { ForecastSummary } from './ForecastSummary';
import { formatDistanceToNow } from 'date-fns';

// ── Alert icon map ────────────────────────────────────────────
const ALERT_ICONS: Record<AlertType, React.ReactNode> = {
  high_temperature: <Thermometer size={13} />,
  high_wind:        <Wind size={13} />,
  cloud_impact:     <Cloud size={13} />,
  low_irradiance:   <Zap size={13} />,
  typhoon:          <Tornado size={13} />,
  windstorm:        <Wind size={13} />,
  thunderstorm:     <CloudLightning size={13} />,
  snowstorm:        <Snowflake size={13} />,
  heavy_rain:       <CloudRain size={13} />,
};

const SEVERITY_LABELS: Record<AlertSeverity, string> = {
  critical: 'Critical',
  high:     'High',
  medium:   'Medium',
  low:      'Low',
};

const SEVERITY_ORDER: AlertSeverity[] = ['critical', 'high', 'medium', 'low'];
type SeverityFilter = 'all' | AlertSeverity;

function AlertItem({ alert }: { alert: WeatherAlert }) {
  const isForecast = alert.is_forecast === true;
  const timeLabel  = isForecast
    ? `in ~${alert.forecast_eta_hours}h`
    : formatDistanceToNow(new Date(alert.timestamp), { addSuffix: true });

  return (
    <div className={`alert-item alert-item-${alert.severity}`}>
      {/* Header row */}
      <div className="flex items-start justify-between gap-2 mb-1">
        <div
          className="flex items-center gap-1.5"
          style={{ color: `var(--color-${alert.severity === 'critical' || alert.severity === 'high' ? 'danger' : alert.severity === 'medium' ? 'info' : 'success'})` }}
        >
          {ALERT_ICONS[alert.type]}
          <span style={{ fontSize: 15, fontWeight: 700, color: 'var(--text-primary)', fontFamily: 'monospace', letterSpacing: '0.03em' }}>
            {alert.site_id}
          </span>
        </div>
        <div className="flex items-center gap-1">
          {isForecast && (
            <span style={{
              fontSize: 11, fontWeight: 700, padding: '1px 5px',
              background: 'var(--color-info)', color: '#fff', borderRadius: 4,
              display: 'flex', alignItems: 'center', gap: 2,
            }}>
              <Clock size={8} /> FORECAST
            </span>
          )}
          <span className={`badge badge-${alert.severity}`}>
            {SEVERITY_LABELS[alert.severity]}
          </span>
        </div>
      </div>

      {/* Message */}
      <p className="hint-text mb-1.5" style={{ fontSize: 14 }}>{alert.message}</p>

      {/* Value row */}
      <div className="flex items-center justify-between">
        <span className="hint-text">
          <b style={{ color: 'var(--text-primary)', fontWeight: 600 }}>
            {alert.value} {alert.unit}
          </b>
          {' '}&gt; {alert.threshold} {alert.unit}
        </span>
        <span className="hint-text">{timeLabel}</span>
      </div>
    </div>
  );
}

// ── Severity filter pill row ──────────────────────────────────
function SeverityFilterBar({
  counts,
  active,
  onChange,
}: {
  counts: Record<AlertSeverity, number>;
  active: SeverityFilter;
  onChange: (f: SeverityFilter) => void;
}) {
  const filters: { key: SeverityFilter; label: string; badgeCls: string }[] = [
    { key: 'all',      label: 'All',      badgeCls: 'badge-neutral'  },
    { key: 'critical', label: 'Critical', badgeCls: 'badge-critical' },
    { key: 'high',     label: 'High',     badgeCls: 'badge-high'     },
    { key: 'medium',   label: 'Medium',   badgeCls: 'badge-medium'   },
    { key: 'low',      label: 'Low',      badgeCls: 'badge-low'      },
  ];

  return (
    <div style={{ display: 'flex', gap: 4, padding: '5px 12px', flexWrap: 'wrap', borderBottom: '1px solid var(--border-color)' }}>
      {filters.map(({ key, label, badgeCls }) => {
        const count = key === 'all'
          ? Object.values(counts).reduce((a, b) => a + b, 0)
          : counts[key as AlertSeverity];
        if (key !== 'all' && count === 0) return null;
        const isActive = active === key;
        return (
          <button
            key={key}
            onClick={() => onChange(key)}
            style={{
              display:      'flex',
              alignItems:   'center',
              gap:          4,
              padding:      '2px 8px',
              borderRadius: 5,
              border:       isActive ? '1px solid var(--accent-primary)' : '1px solid var(--border-color)',
              background:   isActive ? 'var(--accent-secondary)' : 'transparent',
              color:        isActive ? 'var(--accent-primary)' : 'var(--text-secondary)',
              fontSize:     12.5,
              fontWeight:   isActive ? 700 : 500,
              cursor:       'pointer',
            }}
          >
            {label}
            {count > 0 && (
              <span className={`badge ${badgeCls}`} style={{ fontSize: 11, padding: '0 4px' }}>
                {count}
              </span>
            )}
          </button>
        );
      })}
    </div>
  );
}

function countBySeverity(alerts: WeatherAlert[]): Record<AlertSeverity, number> {
  return {
    critical: alerts.filter((a) => a.severity === 'critical').length,
    high:     alerts.filter((a) => a.severity === 'high').length,
    medium:   alerts.filter((a) => a.severity === 'medium').length,
    low:      alerts.filter((a) => a.severity === 'low').length,
  };
}

// ── Main panel ────────────────────────────────────────────────

interface Props {
  alerts:         WeatherAlert[];
  forecastAlerts: WeatherAlert[];
  forecasts:      SiteForecast[];
  loading:        boolean;
  onRefresh:      () => void;
}

export function WeatherAlertsPanel({ alerts, forecastAlerts, forecasts, loading, onRefresh }: Props) {
  const [activeFilter,         setActiveFilter]         = useState<SeverityFilter>('all');
  const [forecastActiveFilter, setForecastActiveFilter] = useState<SeverityFilter>('all');

  const filteredAlerts = activeFilter === 'all'
    ? alerts
    : alerts.filter((a) => a.severity === activeFilter);

  const filteredForecast = forecastActiveFilter === 'all'
    ? forecastAlerts
    : forecastAlerts.filter((a) => a.severity === forecastActiveFilter);

  const alertCounts         = countBySeverity(alerts);
  const forecastAlertCounts = countBySeverity(forecastAlerts);

  return (
    <div className="chart-card h-full" style={{ display: 'flex', flexDirection: 'column', overflow: 'hidden' }}>

      {/* ── Active Alerts ─────────────────────────────────────── */}
      <div className="chart-card-header" style={{ flexShrink: 0 }}>
        <div className="flex items-center gap-2">
          <TriangleAlert size={13} color="var(--color-warning)" />
          <span className="chart-card-title">Active Alerts</span>
          {!loading && alerts.length > 0 && (
            <span className="badge badge-high" style={{ fontSize: 12.5, padding: '1px 6px' }}>
              {alerts.length}
            </span>
          )}
        </div>
        <button onClick={onRefresh} className="btn-icon" title="Refresh alerts" disabled={loading}>
          <RefreshCw size={12} className={loading ? 'animate-spin' : ''} />
        </button>
      </div>

      {!loading && alerts.length > 0 && (
        <SeverityFilterBar
          counts={alertCounts}
          active={activeFilter}
          onChange={setActiveFilter}
        />
      )}

      <div className="overflow-y-auto" style={{ flex: '0 0 auto', maxHeight: 220, borderBottom: '1px solid var(--border-color)' }}>
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="p-3 border-b" style={{ borderColor: 'var(--border-color)' }}>
              <div className="skeleton h-3 w-28 mb-2" />
              <div className="skeleton h-3 w-full mb-1" />
              <div className="skeleton h-3 w-3/4" />
            </div>
          ))
        ) : filteredAlerts.length === 0 ? (
          <div className="p-4 text-center hint-text">
            {alerts.length === 0
              ? 'No active alerts — all sites within normal parameters.'
              : `No ${activeFilter} alerts.`}
          </div>
        ) : (
          SEVERITY_ORDER.flatMap((sev) =>
            filteredAlerts
              .filter((a) => a.severity === sev)
              .map((alert) => <AlertItem key={alert.id} alert={alert} />),
          )
        )}
      </div>

      {/* ── Forecast Alerts ───────────────────────────────────── */}
      <div className="chart-card-header" style={{ flexShrink: 0, borderTop: '1px solid var(--border-color)' }}>
        <div className="flex items-center gap-2">
          <Clock size={13} color="var(--color-info)" />
          <span className="chart-card-title">7-Day Forecast Alerts</span>
          {!loading && forecastAlerts.length > 0 && (
            <span className="badge badge-medium" style={{ fontSize: 12.5, padding: '1px 6px' }}>
              {forecastAlerts.length}
            </span>
          )}
        </div>
      </div>

      {!loading && forecastAlerts.length > 0 && (
        <SeverityFilterBar
          counts={forecastAlertCounts}
          active={forecastActiveFilter}
          onChange={setForecastActiveFilter}
        />
      )}

      <div className="overflow-y-auto" style={{ flex: '0 0 auto', maxHeight: 220, borderBottom: '1px solid var(--border-color)' }}>
        {loading ? (
          Array.from({ length: 3 }).map((_, i) => (
            <div key={i} className="p-3 border-b" style={{ borderColor: 'var(--border-color)' }}>
              <div className="skeleton h-3 w-28 mb-2" />
              <div className="skeleton h-3 w-full mb-1" />
              <div className="skeleton h-3 w-3/4" />
            </div>
          ))
        ) : filteredForecast.length === 0 ? (
          <div className="p-4 text-center hint-text">
            {forecastAlerts.length === 0
              ? 'No forecast alerts — 7-day outlook clear.'
              : `No ${forecastActiveFilter} forecast alerts.`}
          </div>
        ) : (
          SEVERITY_ORDER.flatMap((sev) =>
            filteredForecast
              .filter((a) => a.severity === sev)
              .map((alert) => <AlertItem key={alert.id} alert={alert} />),
          )
        )}
      </div>

      {/* ── Forecast Summary ──────────────────────────────────── */}
      <div className="overflow-y-auto" style={{ flex: 1, minHeight: 0 }}>
        <ForecastSummary forecasts={forecasts} loading={loading} />
      </div>
    </div>
  );
}
