/**
 * Deterministic mock data for Weather Intelligence — APAC solar sites.
 *
 * Uses seeded pseudo-random values so the dashboard is consistent across
 * page loads while still looking realistic.
 */

import type {
  WeatherSite,
  SiteWeather,
  WeatherAlert,
  SiteForecast,
  ForecastPoint,
  WeatherKpiSummary,
  WindGridPoint,
  WeatherGridPoint,
  WeatherDashboardData,
} from './types';

// ── Seeded RNG (mulberry32) ───────────────────────────────────
function makeRng(seed: number) {
  let s = seed >>> 0;
  return () => {
    s = Math.imul(48271, s) | 0;
    return ((s >>> 0) / 4294967296);
  };
}
const rng = makeRng(20250322);

// ── APAC solar sites ──────────────────────────────────────────
export const MOCK_SITES: WeatherSite[] = [
  { site_id: 'JP-001', site_name: 'Fukushima Solar I',      country: 'Japan',       portfolio: 'APAC-North', latitude:  37.4, longitude: 140.5, capacity_mw: 28.5 },
  { site_id: 'JP-002', site_name: 'Osaka Solar Park',        country: 'Japan',       portfolio: 'APAC-North', latitude:  34.7, longitude: 135.5, capacity_mw: 18.0 },
  { site_id: 'JP-003', site_name: 'Kyushu Energy Farm',      country: 'Japan',       portfolio: 'APAC-North', latitude:  33.0, longitude: 131.0, capacity_mw: 45.0 },
  { site_id: 'KR-001', site_name: 'Seoul Solar Campus',      country: 'Korea',       portfolio: 'APAC-North', latitude:  37.5, longitude: 127.0, capacity_mw: 12.0 },
  { site_id: 'KR-002', site_name: 'Busan Coastal Solar',     country: 'Korea',       portfolio: 'APAC-North', latitude:  35.2, longitude: 129.1, capacity_mw: 22.0 },
  { site_id: 'TW-001', site_name: 'Taipei Metro Solar',      country: 'Taiwan',      portfolio: 'APAC-Mid',   latitude:  25.0, longitude: 121.5, capacity_mw:  8.5 },
  { site_id: 'TW-002', site_name: 'Tainan Solar Valley',     country: 'Taiwan',      portfolio: 'APAC-Mid',   latitude:  23.0, longitude: 120.2, capacity_mw: 35.0 },
  { site_id: 'SG-001', site_name: 'Singapore Rooftop Grid',  country: 'Singapore',   portfolio: 'APAC-South', latitude:   1.35,longitude: 103.82,capacity_mw:  4.2 },
  { site_id: 'MY-001', site_name: 'Johor Solar Hub',         country: 'Malaysia',    portfolio: 'APAC-South', latitude:   1.9, longitude: 103.5, capacity_mw: 50.0 },
  { site_id: 'MY-002', site_name: 'Penang Green Park',       country: 'Malaysia',    portfolio: 'APAC-South', latitude:   5.4, longitude: 100.3, capacity_mw: 30.0 },
  { site_id: 'TH-001', site_name: 'Bangkok Solar Complex',   country: 'Thailand',    portfolio: 'APAC-South', latitude:  13.75,longitude: 100.5, capacity_mw: 60.0 },
  { site_id: 'TH-002', site_name: 'Chiang Mai Solar Farm',   country: 'Thailand',    portfolio: 'APAC-South', latitude:  18.8, longitude:  98.9, capacity_mw: 25.0 },
  { site_id: 'PH-001', site_name: 'Manila Bay Solar',        country: 'Philippines', portfolio: 'APAC-Mid',   latitude:  14.6, longitude: 121.0, capacity_mw: 15.0 },
  { site_id: 'PH-002', site_name: 'Cebu Island Solar',       country: 'Philippines', portfolio: 'APAC-Mid',   latitude:  10.3, longitude: 123.9, capacity_mw: 20.0 },
  { site_id: 'VN-001', site_name: 'Ho Chi Minh Solar',       country: 'Vietnam',     portfolio: 'APAC-South', latitude:  10.8, longitude: 106.7, capacity_mw: 40.0 },
];

// ── Wind + scalar grid (3° resolution over APAC) ─────────────
// lat: 5→45, lng: 95→145  ⟹  15 rows × 18 cols = 270 points
export const GRID_LAT_MIN  = 5;
export const GRID_LNG_MIN  = 95;
export const GRID_LAT_STEP = 3;
export const GRID_LNG_STEP = 3;
export const GRID_COLS     = 18;   // (145-95)/3 + 1

export const MOCK_WIND_GRID: WindGridPoint[] = [];
export const MOCK_TEMP_GRID: WeatherGridPoint[] = [];
export const MOCK_CLOUD_GRID: WeatherGridPoint[] = [];

for (let latIdx = 0; latIdx < 15; latIdx++) {
  for (let lngIdx = 0; lngIdx < GRID_COLS; lngIdx++) {
    const lat = GRID_LAT_MIN + latIdx * GRID_LAT_STEP;
    const lng = GRID_LNG_MIN + lngIdx * GRID_LNG_STEP;

    // Monsoon-style wind: prevailing south-westerlies in tropics, easterlies at north
    const u = 3 + 2 * Math.sin((lat * Math.PI) / 30)  + 1.5 * Math.cos((lng * Math.PI) / 50)  + (rng() - 0.5) * 2;
    const v = -2 + 1.5 * Math.cos((lat * Math.PI) / 20) + Math.sin((lng * Math.PI) / 40)      + (rng() - 0.5) * 1.5;

    MOCK_WIND_GRID.push({ lat, lng, u, v });

    // Temperature: hot at tropics, cooler to north
    const temp = 38 - (lat - 5) * 0.55 + 3 * Math.sin((lng * Math.PI) / 50) + (rng() - 0.5) * 6;
    MOCK_TEMP_GRID.push({ lat, lng, value: Math.round(temp * 10) / 10 });

    // Cloud cover: patchy patterns
    const cloud = 40 + 28 * Math.sin((lat * Math.PI) / 25) + 18 * Math.cos((lng * Math.PI) / 30) + (rng() - 0.5) * 20;
    MOCK_CLOUD_GRID.push({ lat, lng, value: Math.min(100, Math.max(0, Math.round(cloud))) });
  }
}

// ── Site weather (current conditions) ────────────────────────
export const MOCK_SITE_WEATHER: SiteWeather[] = MOCK_SITES.map((site) => {
  const tempBase   = 38 - (site.latitude - 5) * 0.55;
  const temp       = tempBase + (rng() - 0.5) * 10;
  const windSpeed  = 2 + rng() * 14;
  const windDir    = rng() * 360;
  const cloudCover = Math.min(100, Math.max(0, 30 + rng() * 65));
  const irradiance = Math.max(0, (1000 - cloudCover * 7.5) * (0.75 + rng() * 0.25));

  return {
    site_id:       site.site_id,
    temperature:   Math.round(temp       * 10) / 10,
    wind_speed:    Math.round(windSpeed  * 10) / 10,
    wind_direction:Math.round(windDir),
    cloud_cover:   Math.round(cloudCover),
    irradiance:    Math.round(irradiance),
    humidity:      Math.round(50 + rng() * 40),
    timestamp:     new Date().toISOString(),
  };
});

// ── Alert engine ──────────────────────────────────────────────
function generateAlerts(sites: WeatherSite[], weather: SiteWeather[]): WeatherAlert[] {
  const alerts: WeatherAlert[] = [];
  const now = new Date();

  weather.forEach((w) => {
    const site = sites.find((s) => s.site_id === w.site_id)!;

    if (w.temperature > 45) {
      alerts.push({
        id:        `${w.site_id}-TEMP`,
        type:      'high_temperature',
        severity:  w.temperature > 50 ? 'critical' : 'high',
        site_id:   w.site_id,
        site_name: site.site_name,
        message:   `Panel temperature ${w.temperature}°C exceeds 45°C threshold. Efficiency loss ~${Math.round((w.temperature - 45) * 0.5)}%.`,
        value:     w.temperature,
        threshold: 45,
        unit:      '°C',
        timestamp: new Date(now.getTime() - rng() * 3_600_000).toISOString(),
      });
    }

    if (w.wind_speed > 15) {
      alerts.push({
        id:        `${w.site_id}-WIND`,
        type:      'high_wind',
        severity:  w.wind_speed > 20 ? 'critical' : 'high',
        site_id:   w.site_id,
        site_name: site.site_name,
        message:   `Wind speed ${w.wind_speed} m/s exceeds 15 m/s. Panel damage risk — review shutdown procedure.`,
        value:     w.wind_speed,
        threshold: 15,
        unit:      'm/s',
        timestamp: new Date(now.getTime() - rng() * 3_600_000).toISOString(),
      });
    }

    if (w.cloud_cover > 80) {
      alerts.push({
        id:        `${w.site_id}-CLOUD`,
        type:      'cloud_impact',
        severity:  w.cloud_cover > 92 ? 'high' : 'medium',
        site_id:   w.site_id,
        site_name: site.site_name,
        message:   `Cloud cover ${w.cloud_cover}%. Generation at ${Math.round((1 - w.cloud_cover / 100) * 100)}% of rated capacity.`,
        value:     w.cloud_cover,
        threshold: 80,
        unit:      '%',
        timestamp: new Date(now.getTime() - rng() * 3_600_000).toISOString(),
      });
    }

    if (w.irradiance < 200 && w.cloud_cover < 80) {
      alerts.push({
        id:        `${w.site_id}-IRR`,
        type:      'low_irradiance',
        severity:  'medium',
        site_id:   w.site_id,
        site_name: site.site_name,
        message:   `Low irradiance ${w.irradiance} W/m² despite partial cloud. Atmospheric dust or smoke likely.`,
        value:     w.irradiance,
        threshold: 200,
        unit:      'W/m²',
        timestamp: new Date(now.getTime() - rng() * 3_600_000).toISOString(),
      });
    }
  });

  const severityOrder: Record<string, number> = { critical: 0, high: 1, medium: 2, low: 3 };
  return alerts.sort((a, b) => severityOrder[a.severity] - severityOrder[b.severity]);
}

// ── 72-hour forecasts (top 6 sites) ──────────────────────────
function generateForecasts(sites: WeatherSite[], weather: SiteWeather[]): SiteForecast[] {
  const now = new Date();

  return sites.slice(0, 6).map((site) => {
    const cur     = weather.find((w) => w.site_id === site.site_id)!;
    const forecast: ForecastPoint[] = [];

    for (let h = 0; h < 168; h++) {
      const ts          = new Date(now.getTime() + h * 3_600_000);
      const hour        = ts.getHours();
      const solarFactor = Math.max(0, Math.sin(((hour - 6) / 12) * Math.PI));
      const cloud       = Math.min(100, Math.max(0, cur.cloud_cover + (rng() - 0.5) * 5 * (h / 24)));
      const irr         = Math.max(0, 920 * solarFactor * (1 - cloud / 100));
      const temp        = cur.temperature + 5 * solarFactor - 3 + (rng() - 0.5) * 2;
      const wind        = Math.max(0, cur.wind_speed + (rng() - 0.5) * 2);

      forecast.push({
        timestamp:   ts.toISOString(),
        temperature: Math.round(temp * 10) / 10,
        wind_speed:  Math.round(wind * 10) / 10,
        cloud_cover: Math.round(cloud),
        irradiance:  Math.round(irr),
      });
    }

    return { site_id: site.site_id, site_name: site.site_name, forecast };
  });
}

// ── KPIs ──────────────────────────────────────────────────────
function calculateKpis(_sites: WeatherSite[], weather: SiteWeather[], alerts: WeatherAlert[]): WeatherKpiSummary {
  const n = weather.length || 1;
  return {
    avg_irradiance:      Math.round(weather.reduce((s, w) => s + w.irradiance,  0) / n),
    avg_cloud_cover:     Math.round(weather.reduce((s, w) => s + w.cloud_cover, 0) / n * 10) / 10,
    avg_wind_speed:      Math.round(weather.reduce((s, w) => s + w.wind_speed,  0) / n * 100) / 100,
    active_alerts_count: alerts.length,
  };
}

// ── Main factory ──────────────────────────────────────────────
export function generateMockDashboardData(): WeatherDashboardData {
  const sites       = MOCK_SITES;
  const siteWeather = MOCK_SITE_WEATHER;
  const alerts      = generateAlerts(sites, siteWeather);
  const forecasts   = generateForecasts(sites, siteWeather);
  const kpis        = calculateKpis(sites, siteWeather, alerts);

  return {
    sites,
    siteWeather,
    alerts,
    forecastAlerts: [],
    forecasts,
    kpis,
    mapData: {
      sites,
      siteWeather,
      windGrid:         MOCK_WIND_GRID,
      temperatureGrid:  MOCK_TEMP_GRID,
      cloudGrid:        MOCK_CLOUD_GRID,
    },
    filterOptions: {
      countries:  [...new Set(sites.map((s) => s.country))].sort(),
      portfolios: [...new Set(sites.map((s) => s.portfolio))].sort(),
      sites:      sites.map((s) => ({ site_id: s.site_id, site_name: s.site_name, country: s.country, portfolio: s.portfolio })),
    },
  };
}
