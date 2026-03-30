/**
 * Weather Intelligence — API service layer.
 *
 * USE_MOCK = true  → instant mock data (no backend needed, good for UI dev)
 * USE_MOCK = false → calls real Django backend (localhost:8000 via Vite proxy)
 *
 * Switch to false once your backend is running:
 *   cd backend && python manage.py runserver 8000
 */

import type {
  WeatherDashboardData,
  WeatherAlert,
  SiteForecast,
  WeatherKpiSummary,
  WindFieldResponse,
} from './types';
import { generateMockDashboardData } from './mockData';

// ── Toggle here ───────────────────────────────────────────────
const USE_MOCK = false;          // ← set to false for real Open-Meteo data
const API_BASE = '/api/weather'; // proxied to http://localhost:8000 via vite.config.ts

// ── HTTP helper ───────────────────────────────────────────────
async function fetchJson<T>(url: string): Promise<T> {
  const res = await fetch(url, {
    headers:     { 'Content-Type': 'application/json' },
    credentials: 'include',
  });
  if (!res.ok) {
    const text = await res.text();
    // Try to extract a clean message from JSON error responses
    try {
      const json = JSON.parse(text);
      const msg = json.error || json.detail || json.message || JSON.stringify(json);
      throw new Error(`API ${res.status}: ${msg}`);
    } catch (parseErr) {
      if (parseErr instanceof SyntaxError) {
        // Not JSON (e.g. Django HTML error page) — give a generic message
        throw new Error(`API ${res.status}: Server error. Check the Django terminal for the traceback.`);
      }
      throw parseErr;
    }
  }
  return res.json() as Promise<T>;
}

// ── API response → frontend type adapter ──────────────────────
// Backend uses snake_case keys that exactly match our TypeScript types
// (siteWeather, windGrid, etc. come from the backend's WeatherDashboardResponse)
// eslint-disable-next-line @typescript-eslint/no-explicit-any
function adaptDashboard(raw: any): WeatherDashboardData {
  return {
    sites:          raw.sites,
    siteWeather:    raw.site_weather,    // snake_case → camelCase
    alerts:         raw.alerts,
    forecastAlerts: raw.forecast_alerts ?? [],
    forecasts:      raw.forecasts,
    kpis:          raw.kpis,
    mapData: {
      sites:            raw.map_data.sites,
      siteWeather:      raw.map_data.site_weather,
      windGrid:         raw.map_data.wind_grid,
      temperatureGrid:  raw.map_data.temperature_grid,
      cloudGrid:        raw.map_data.cloud_grid,
    },
    filterOptions: {
      countries:  raw.filter_options.countries,
      portfolios: raw.filter_options.portfolios,
      sites:      raw.filter_options.sites,
    },
  };
}

// ── Public API functions ──────────────────────────────────────

export async function fetchDashboardData(): Promise<WeatherDashboardData> {
  if (USE_MOCK) {
    await delay(400);
    return generateMockDashboardData();
  }
  const raw = await fetchJson<unknown>(`${API_BASE}/dashboard`);
  return adaptDashboard(raw);
}

export async function fetchCurrentWeather(siteId?: string) {
  if (USE_MOCK) {
    await delay(200);
    return siteId
      ? generateMockDashboardData().siteWeather.filter((w) => w.site_id === siteId)
      : generateMockDashboardData().siteWeather;
  }
  const url = siteId
    ? `${API_BASE}/current?site_id=${siteId}`
    : `${API_BASE}/current`;
  return fetchJson(url);
}

export async function fetchForecast(siteId?: string, range = 72): Promise<SiteForecast[]> {
  if (USE_MOCK) {
    await delay(300);
    const d = generateMockDashboardData();
    return siteId ? d.forecasts.filter((f) => f.site_id === siteId) : d.forecasts;
  }
  const params = new URLSearchParams({ range: String(range) });
  if (siteId) params.set('site_id', siteId);
  return fetchJson<SiteForecast[]>(`${API_BASE}/forecast?${params}`);
}

export async function fetchAlerts(): Promise<WeatherAlert[]> {
  if (USE_MOCK) {
    await delay(200);
    return generateMockDashboardData().alerts;
  }
  return fetchJson<WeatherAlert[]>(`${API_BASE}/alerts`);
}

export async function fetchKpis(): Promise<WeatherKpiSummary> {
  if (USE_MOCK) {
    await delay(150);
    return generateMockDashboardData().kpis;
  }
  return fetchJson<WeatherKpiSummary>(`${API_BASE}/kpis`);
}

export async function fetchWindField(): Promise<WindFieldResponse> {
  if (USE_MOCK) {
    return { meta: { lat_min: -5, lat_max: 50, lat_step: 2.5, n_lats: 23, lng_min: 92, lng_max: 149.5, lng_step: 2.5, n_lngs: 24, n_points: 552 }, points: [] };
  }
  return fetchJson<WindFieldResponse>(`${API_BASE}/wind-field`);
}

export async function fetchBackendStatus() {
  if (USE_MOCK) return null;
  return fetchJson<{
    sites: number;
    last_run: string | null;
    run_count: number;
    active_alerts: number;
    interval_min: number;
  }>(`${API_BASE}/status`);
}

// helper
function delay(ms: number) {
  return new Promise((r) => setTimeout(r, ms));
}
