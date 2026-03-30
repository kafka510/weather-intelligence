import { useState, useCallback, useMemo } from 'react';
import type { WeatherFilterState, WeatherLayer, WeatherDashboardData } from '../types';
import { format, subDays } from 'date-fns';

const today     = format(new Date(), 'yyyy-MM-dd');
const yesterday = format(subDays(new Date(), 1), 'yyyy-MM-dd');

const DEFAULT_FILTERS: WeatherFilterState = {
  countries:  [],
  portfolios: [],
  sites:      [],
  dateRange:  { start: yesterday, end: today },
  layers:     ['wind', 'temperature'],
};

export function useWeatherFilters() {
  const [filters, setFilters] = useState<WeatherFilterState>(DEFAULT_FILTERS);

  const setCountries = useCallback((v: string[]) => {
    setFilters((f) => ({ ...f, countries: v, portfolios: [], sites: [] }));
  }, []);

  const setPortfolios = useCallback((v: string[]) => {
    setFilters((f) => ({ ...f, portfolios: v, sites: [] }));
  }, []);

  const setSites = useCallback((v: string[]) => {
    setFilters((f) => ({ ...f, sites: v }));
  }, []);

  const setDateRange = useCallback((start: string, end: string) => {
    setFilters((f) => ({ ...f, dateRange: { start, end } }));
  }, []);

  const toggleLayer = useCallback((layer: WeatherLayer) => {
    setFilters((f) => ({
      ...f,
      layers: f.layers.includes(layer)
        ? f.layers.filter((l) => l !== layer)
        : [...f.layers, layer],
    }));
  }, []);

  const resetFilters = useCallback(() => setFilters(DEFAULT_FILTERS), []);

  return {
    filters,
    setCountries,
    setPortfolios,
    setSites,
    setDateRange,
    toggleLayer,
    resetFilters,
  };
}

/**
 * Apply active filters to the full dashboard data — returns a derived view
 * without mutating the source data.
 */
export function useFilteredData(data: WeatherDashboardData | null, filters: WeatherFilterState) {
  return useMemo(() => {
    if (!data) return null;

    let sites = data.sites;
    if (filters.countries.length)  sites = sites.filter((s) => filters.countries.includes(s.country));
    if (filters.portfolios.length) sites = sites.filter((s) => filters.portfolios.includes(s.portfolio));
    if (filters.sites.length)      sites = sites.filter((s) => filters.sites.includes(s.site_id));

    const siteIds        = new Set(sites.map((s) => s.site_id));
    const siteWeather    = data.siteWeather.filter((w) => siteIds.has(w.site_id));
    const alerts         = data.alerts.filter((a) => siteIds.has(a.site_id));
    const forecastAlerts = data.forecastAlerts.filter((a) => siteIds.has(a.site_id));
    const forecasts      = data.forecasts.filter((f) => siteIds.has(f.site_id));

    return { sites, siteWeather, alerts, forecastAlerts, forecasts };
  }, [data, filters]);
}
