/**
 * Weather Intelligence — TypeScript type definitions
 */

export type WeatherLayer = 'wind' | 'temperature' | 'cloud';
export type AlertSeverity = 'critical' | 'high' | 'medium' | 'low';
export type AlertType =
  | 'high_temperature'
  | 'high_wind'
  | 'cloud_impact'
  | 'low_irradiance'
  | 'typhoon'
  | 'windstorm'
  | 'thunderstorm'
  | 'snowstorm'
  | 'heavy_rain';

// ── Site ─────────────────────────────────────────────────────

export interface WeatherSite {
  site_id: string;
  site_name: string;
  country: string;
  portfolio: string;
  latitude: number;
  longitude: number;
  capacity_mw: number;
}

// ── Current weather per site ──────────────────────────────────

export interface SiteWeather {
  site_id: string;
  temperature: number;      // °C
  wind_speed: number;       // m/s
  wind_direction: number;   // degrees: 0=N, 90=E, 180=S, 270=W
  cloud_cover: number;      // 0–100 %
  irradiance: number;       // W/m²
  humidity: number;         // %
  timestamp: string;        // ISO
}

// ── Alerts ───────────────────────────────────────────────────

export interface WeatherAlert {
  id: string;
  type: AlertType;
  severity: AlertSeverity;
  site_id: string;
  site_name: string;
  message: string;
  value: number;
  threshold: number;
  unit: string;
  timestamp: string;
  is_forecast?: boolean;
  forecast_eta_hours?: number;
}

// ── Forecast ─────────────────────────────────────────────────

export interface ForecastPoint {
  timestamp:   string;
  temperature: number;   // °C
  wind_speed:  number;   // m/s
  cloud_cover: number;   // %
  irradiance:  number;   // W/m²
}

export interface SiteForecast {
  site_id:   string;
  site_name: string;
  forecast:  ForecastPoint[];   // up to 168 hourly points (7 days)
}

// ── KPI summary ───────────────────────────────────────────────

export interface WeatherKpiSummary {
  avg_irradiance:      number;   // W/m² mean across all sites
  avg_cloud_cover:     number;   // % mean across all sites
  avg_wind_speed:      number;   // m/s mean across all sites
  active_alerts_count: number;
}

// ── Grid data (for canvas layers) ─────────────────────────────

/** One point in the wind vector grid (u = east-west m/s, v = north-south m/s) */
export interface WindGridPoint {
  lat: number;
  lng: number;
  u: number;
  v: number;
}

/** One point in a scalar grid (temperature °C, cloud %, irradiance W/m²) */
export interface WeatherGridPoint {
  lat: number;
  lng: number;
  value: number;
}

/** One point in the 2.5° APAC grid — used by Earth Nullschool particle system */
export interface GridWeatherPoint {
  lat:   number;   // degrees N
  lng:   number;   // degrees E
  u:     number;   // east wind component (m/s)
  v:     number;   // north wind component (m/s)
  cloud: number;   // %
  irr:   number;   // W/m²
}

export interface WindFieldMeta {
  lat_min: number; lat_max: number; lat_step: number; n_lats: number;
  lng_min: number; lng_max: number; lng_step: number; n_lngs: number;
  n_points: number;
}

export interface WindFieldResponse {
  meta:   WindFieldMeta;
  points: GridWeatherPoint[];
}

// ── Aggregated map data ────────────────────────────────────────

export interface WeatherMapData {
  sites: WeatherSite[];
  siteWeather: SiteWeather[];
  windGrid: WindGridPoint[];
  temperatureGrid: WeatherGridPoint[];
  cloudGrid: WeatherGridPoint[];
}

// ── Filter state ──────────────────────────────────────────────

export interface WeatherFilterState {
  countries: string[];
  portfolios: string[];
  sites: string[];
  dateRange: { start: string; end: string };
  layers: WeatherLayer[];
}

export interface FilterOptions {
  countries: string[];
  portfolios: string[];
  sites: Array<{ site_id: string; site_name: string; country: string; portfolio: string }>;
}

// ── Full dashboard payload ────────────────────────────────────

export interface WeatherDashboardData {
  sites: WeatherSite[];
  siteWeather: SiteWeather[];
  alerts: WeatherAlert[];
  forecastAlerts: WeatherAlert[];
  forecasts: SiteForecast[];
  kpis: WeatherKpiSummary;
  mapData: WeatherMapData;
  filterOptions: FilterOptions;
}
