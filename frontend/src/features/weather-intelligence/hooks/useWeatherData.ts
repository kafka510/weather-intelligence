import { useState, useEffect, useCallback, useRef } from 'react';
import type { WeatherDashboardData } from '../types';
import { fetchDashboardData } from '../api';

const AUTO_REFRESH_MS = 5 * 60 * 1000;  // 5 minutes — matches backend monitor interval

interface UseWeatherDataResult {
  data:        WeatherDashboardData | null;
  loading:     boolean;
  error:       string | null;
  lastUpdated: Date | null;
  refetch:     () => void;
}

export function useWeatherData(): UseWeatherDataResult {
  const [data,        setData]        = useState<WeatherDashboardData | null>(null);
  const [loading,     setLoading]     = useState(true);
  const [error,       setError]       = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const [tick,        setTick]        = useState(0);
  const timerRef = useRef<ReturnType<typeof setInterval> | null>(null);

  const refetch = useCallback(() => setTick((t) => t + 1), []);

  // Auto-refresh on interval
  useEffect(() => {
    timerRef.current = setInterval(() => {
      setTick((t) => t + 1);
    }, AUTO_REFRESH_MS);
    return () => {
      if (timerRef.current) clearInterval(timerRef.current);
    };
  }, []);

  // Fetch on tick
  useEffect(() => {
    let cancelled = false;

    setLoading(true);
    setError(null);

    fetchDashboardData()
      .then((d) => {
        if (!cancelled) {
          setData(d);
          setLastUpdated(new Date());
          setLoading(false);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setError(err instanceof Error ? err.message : 'Failed to load weather data');
          setLoading(false);
        }
      });

    return () => { cancelled = true; };
  }, [tick]);

  return { data, loading, error, lastUpdated, refetch };
}
