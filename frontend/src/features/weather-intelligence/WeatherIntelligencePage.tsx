/**
 * Weather Intelligence Workspace — Globe Layout.
 *
 * ┌──────────────────────────────────────────────────────────────────┐
 * │  Header (compact ~40px)                                          │
 * ├──────────┬───────────────────────────────────────────────────────┤
 * │          │                                                        │
 * │ Filters  │   WEATHER GLOBE  (35vh — dark CARTO tiles,           │
 * │ (180px)  │   animated wind particles, temp heatmap, cloud layer) │
 * │          │                                                        │
 * │          ├───────────────────────────────────────────────────────┤
 * │          │  KPI strip (compact 4-card inline)                    │
 * │          ├───────────────────────────────────────────────────────┤
 * │          │  Alerts + Forecast panel                              │
 * └──────────┴───────────────────────────────────────────────────────┘
 */

import { useState, useCallback } from 'react';
import { RefreshCw, Moon, Sun, Wifi, WifiOff, Globe } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import '../../styles/ui-theme.css';

import { useWeatherData }                     from './hooks/useWeatherData';
import { useWeatherFilters, useFilteredData } from './hooks/useWeatherFilters';
import { WeatherKpiCards }                    from './components/WeatherKpiCards';
import { WeatherFilters }                     from './components/WeatherFilters';
import { WeatherLayerControl }                from './components/WeatherLayerControl';
import { WeatherGlobeGL }                     from './components/WeatherGlobeGL';
import { WeatherAlertsPanel }                 from './components/WeatherAlertsPanel';

interface Props {
  theme:         'light' | 'dark';
  onThemeToggle: () => void;
}

export function WeatherIntelligencePage({ theme, onThemeToggle }: Props) {
  const { data, loading, error, lastUpdated, refetch } = useWeatherData();

  const {
    filters, setCountries, setPortfolios, setSites,
    setDateRange, toggleLayer, resetFilters,
  } = useWeatherFilters();

  const filtered = useFilteredData(data, filters);
  const [selectedSiteId, setSelectedSiteId] = useState<string | null>(null);

  const handleSiteClick = useCallback((siteId: string) => {
    setSelectedSiteId((prev) => (prev === siteId ? null : siteId));
  }, []);

  // ── Error state ──────────────────────────────────────────────
  if (error) {
    return (
      <div
        className="page-container"
        style={{ alignItems: 'center', justifyContent: 'center', minHeight: '100vh' }}
      >
        <div className="section-card" style={{ padding: 32, textAlign: 'center', maxWidth: 500 }}>
          <WifiOff size={40} color="var(--color-danger)" style={{ margin: '0 auto 12px' }} />
          <p className="page-title" style={{ marginBottom: 8 }}>Cannot reach weather service</p>
          <p className="body-text" style={{ marginBottom: 6 }}>{error}</p>
          <p className="hint-text" style={{ marginBottom: 20 }}>
            Make sure the Django backend is running:
            <br />
            <code
              style={{
                display:      'inline-block',
                marginTop:    6,
                padding:      '4px 10px',
                background:   'var(--bg-tertiary)',
                borderRadius: 4,
                fontSize:     15,
                fontFamily:   'monospace',
              }}
            >
              python manage.py runserver 8000
            </code>
          </p>
          <button className="btn-primary" onClick={refetch}>
            <RefreshCw size={13} /> Retry
          </button>
        </div>
      </div>
    );
  }

  const alertsToShow         = filtered?.alerts         ?? data?.alerts         ?? [];
  const forecastAlertsToShow = filtered?.forecastAlerts ?? data?.forecastAlerts ?? [];
  const forecastToShow       = filtered?.forecasts      ?? data?.forecasts      ?? [];
  const siteCount      = filtered?.sites.length ?? data?.sites.length ?? 0;

  return (
    <div
      className="page-container"
      style={{ minHeight: '100vh', flexDirection: 'column', overflow: 'visible' }}
    >

      {/* ── Header (ultra-compact) ───────────────────────── */}
      <header
        className="page-header"
        style={{ padding: '0 10px', height: 32, flexShrink: 0 }}
      >
        <div className="page-header-left" style={{ gap: 6 }}>
          <Globe size={13} color="var(--accent-primary)" />
          <span className="page-title" style={{ fontSize: 15 }}>Weather Intelligence</span>
          <span className="badge badge-neutral" style={{ fontSize: 11, padding: '1px 5px' }}>
            APAC · Live
          </span>
          <span className="badge badge-neutral" style={{ fontSize: 11, padding: '1px 5px' }}>
            Django · DRF
          </span>
          {lastUpdated && !loading && (
            <span className="hint-text" style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 12.5 }}>
              <Wifi size={9} color="var(--color-success)" />
              {formatDistanceToNow(lastUpdated, { addSuffix: true })}
            </span>
          )}
          {loading && (
            <span className="hint-text" style={{ display: 'flex', alignItems: 'center', gap: 3, fontSize: 12.5 }}>
              <RefreshCw size={9} className="animate-spin" color="var(--accent-primary)" />
              Fetching…
            </span>
          )}
        </div>
        <div className="page-header-right" style={{ gap: 3 }}>
          <button className="btn-icon" onClick={refetch} title="Refresh" disabled={loading}>
            <RefreshCw size={11} className={loading ? 'animate-spin' : ''} />
          </button>
          <button className="btn-icon" onClick={onThemeToggle}>
            {theme === 'light' ? <Moon size={11} /> : <Sun size={11} />}
          </button>
        </div>
      </header>

      {/* ── Body: Filters left | Globe+KPI+Alerts right ─── */}
      <div
        style={{
          flex:    1,
          display: 'flex',
          gap:     6,
          padding: '0 6px 12px',
          alignItems: 'flex-start',
        }}
      >

        {/* Left: sticky filter panel — scrolls with page but stays in view */}
        <div style={{ width: 128, flexShrink: 0, position: 'sticky', top: 6 }}>
          <WeatherFilters
            options={data?.filterOptions ?? null}
            filters={filters}
            onCountry={setCountries}
            onPortfolio={setPortfolios}
            onSite={setSites}
            onDateRange={setDateRange}
            onReset={resetFilters}
          />
        </div>

        {/* Right column: Globe → KPI → Alerts stacked — all visible, page scrolls */}
        <div
          style={{
            flex:          1,
            display:       'flex',
            flexDirection: 'column',
            gap:           6,
            minWidth:      0,
          }}
        >

          {/* ── WEATHER GLOBE — 55% of viewport height ─── */}
          <div
            style={{
              height:       '55vh',
              flexShrink:   0,
              position:     'relative',
              borderRadius: 10,
              overflow:     'hidden',
              background:   '#060c18',
              boxShadow:    [
                '0 0 0 1px rgba(0,114,206,0.35)',
                '0 0 40px rgba(0,114,206,0.10)',
                '0 6px 28px rgba(0,0,0,0.5)',
              ].join(', '),
            }}
          >
            {/* Top-left label overlay */}
            <div
              style={{
                position:      'absolute',
                top:           8,
                left:          10,
                zIndex:        600,
                display:       'flex',
                alignItems:    'center',
                gap:           5,
                pointerEvents: 'none',
              }}
            >
              <Globe size={11} color="rgba(56,178,255,0.85)" />
              <span
                style={{
                  fontSize:      12.5,
                  fontWeight:    700,
                  color:         'rgba(200,214,232,0.85)',
                  letterSpacing: '0.07em',
                  textTransform: 'uppercase',
                  textShadow:    '0 1px 6px rgba(0,0,0,0.9)',
                }}
              >
                APAC Weather Globe
              </span>
              {siteCount > 0 && (
                <span
                  style={{
                    fontSize:   12.5,
                    color:      'rgba(56,178,255,0.65)',
                    fontWeight: 600,
                    textShadow: '0 1px 4px rgba(0,0,0,0.8)',
                  }}
                >
                  · {siteCount} sites · Open-Meteo
                </span>
              )}
            </div>

            {/* Layer controls — top-right overlay inside globe */}
            <div
              style={{
                position:   'absolute',
                top:        8,
                right:      8,
                zIndex:     600,
                display:    'flex',
                gap:        4,
              }}
            >
              <WeatherLayerControl activeLayers={filters.layers} onToggle={toggleLayer} />
            </div>

            {/* Map or loading state */}
            {loading && !data ? (
              <div
                style={{
                  display:        'flex',
                  alignItems:     'center',
                  justifyContent: 'center',
                  height:         '100%',
                  flexDirection:  'column',
                  gap:            12,
                }}
              >
                <svg className="animate-spin" width="36" height="36" viewBox="0 0 100 100">
                  <circle
                    cx="50" cy="50" r="36"
                    stroke="rgba(0,114,206,0.75)" strokeWidth="6"
                    fill="none" strokeLinecap="round"
                    strokeDasharray="180" strokeDashoffset="30"
                  />
                </svg>
                <span style={{ fontSize: 14, color: 'rgba(56,178,255,0.65)' }}>
                  Fetching live weather…
                </span>
              </div>
            ) : (
              <WeatherGlobeGL
                mapData={data?.mapData ?? null}
                activeLayers={filters.layers}
                selectedSiteId={selectedSiteId}
                onSiteClick={handleSiteClick}
                theme={theme}
              />
            )}
          </div>

          {/* ── KPI strip — compact inline ──────────────── */}
          <div style={{ flexShrink: 0 }}>
            <WeatherKpiCards
              compact
              kpis={
                filtered
                  ? {
                      avg_irradiance:      data?.kpis.avg_irradiance  ?? 0,
                      avg_cloud_cover:     data?.kpis.avg_cloud_cover ?? 0,
                      avg_wind_speed:      data?.kpis.avg_wind_speed  ?? 0,
                      active_alerts_count: alertsToShow.length,
                    }
                  : (data?.kpis ?? null)
              }
              loading={loading}
            />
          </div>

          {/* ── Alerts + Forecast — natural height, page scrolls ── */}
          <div>
            <WeatherAlertsPanel
              alerts={alertsToShow}
              forecastAlerts={forecastAlertsToShow}
              forecasts={forecastToShow}
              loading={loading && !data}
              onRefresh={refetch}
            />
          </div>

        </div>
      </div>
    </div>
  );
}
