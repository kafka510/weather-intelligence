/**
 * useWindData — React hook that fetches the wind field from the API,
 * converts it into a WindGrid, and exposes loading / error state.
 *
 * Usage:
 *   const { grid, loading, error } = useWindData(active);
 *
 * When `active` transitions from false → true the fetch fires.
 * When `active` is false the grid is set to null immediately.
 */

import { useState, useEffect } from 'react';
import { fetchWindField } from '../api';
import { buildWindGrid } from './windUtils';
import type { WindGrid } from './windUtils';

interface UseWindDataResult {
  grid:    WindGrid | null;
  loading: boolean;
  error:   string | null;
}

export function useWindData(active: boolean): UseWindDataResult {
  const [grid,    setGrid]    = useState<WindGrid | null>(null);
  const [loading, setLoading] = useState(false);
  const [error,   setError]   = useState<string | null>(null);

  useEffect(() => {
    // When the layer is disabled, tear down immediately.
    if (!active) {
      setGrid(null);
      setLoading(false);
      setError(null);
      return;
    }

    // Guard against setting state after the component has unmounted or the
    // effect has been re-run (e.g. active toggled rapidly).
    let cancelled = false;

    setLoading(true);
    setError(null);

    fetchWindField()
      .then((resp) => {
        if (cancelled) return;
        setGrid(buildWindGrid(resp));
        setLoading(false);
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const message =
          err instanceof Error ? err.message : 'Failed to load wind field';
        setError(message);
        setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [active]);

  return { grid, loading, error };
}
