"""
Weather service — fetches REAL-TIME data from Open-Meteo (free, no API key).

Django version: fully synchronous using httpx.Client + ThreadPoolExecutor.

Concurrency model:
  • MAX_CONCURRENT=5 threads fetch simultaneously (same limit as the old asyncio Semaphore).
  • Each thread uses its own short-lived httpx.Client — thread-safe, no shared state.
  • The module-level _weather_cache dict is protected by _cache_lock for writes.
  • Cache TTL = 10 minutes; scheduler refreshes all sites every 10 minutes.
"""

from __future__ import annotations

import logging
import math
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed
from datetime import datetime, timezone, timedelta

import httpx

from ..schemas import WeatherSite, SiteWeather, SiteForecast, ForecastPoint
from ..site_config import REAL_SITES

logger = logging.getLogger(__name__)

OPEN_METEO_URL  = "https://api.open-meteo.com/v1/forecast"
CACHE_TTL_SEC   = 600          # 10 minutes
REQUEST_TIMEOUT = 20           # seconds per site
MAX_CONCURRENT  = 2            # parallel threads — keep low to avoid 429s on free tier
REQUEST_DELAY   = 0.08         # seconds between requests per thread

# ── In-memory cache ─────────────────────────────────────────────
_weather_cache: dict[str, dict] = {}
_cache_lock = threading.Lock()


# ── Open-Meteo fetch (one site, one thread) ────────────────────

def _fetch_open_meteo(site: WeatherSite) -> SiteWeather:
    """Sync fetch from Open-Meteo for a single site."""
    params = {
        "latitude":        site.latitude,
        "longitude":       site.longitude,
        "current":         "temperature_2m,wind_speed_10m,wind_direction_10m,"
                           "cloud_cover,shortwave_radiation,relative_humidity_2m,"
                           "weather_code,precipitation,snowfall",
        "hourly":          "temperature_2m,wind_speed_10m,wind_direction_10m,"
                           "cloud_cover,shortwave_radiation,"
                           "weather_code,precipitation,snowfall",
        "wind_speed_unit": "ms",
        "forecast_days":   7,
        "timezone":        "auto",
    }

    time.sleep(REQUEST_DELAY)   # stagger requests — avoid Open-Meteo 429
    with httpx.Client(timeout=REQUEST_TIMEOUT) as client:
        resp = client.get(OPEN_METEO_URL, params=params)
    resp.raise_for_status()
    data = resp.json()

    cur = data["current"]
    weather = SiteWeather(
        site_id=        site.site_id,
        temperature=    round(cur.get("temperature_2m",       25.0), 1),
        wind_speed=     round(cur.get("wind_speed_10m",        3.0), 1),
        wind_direction= round(cur.get("wind_direction_10m",    0.0)),
        cloud_cover=    round(cur.get("cloud_cover",          30.0)),
        irradiance=     round(cur.get("shortwave_radiation", 500.0)),
        humidity=       round(cur.get("relative_humidity_2m", 60.0)),
        timestamp=      datetime.now(timezone.utc).isoformat(),
        weather_code=   int(cur.get("weather_code",   0) or 0),
        precipitation=  round(float(cur.get("precipitation", 0.0) or 0.0), 2),
        snowfall=       round(float(cur.get("snowfall",       0.0) or 0.0), 2),
    )

    with _cache_lock:
        _weather_cache[site.site_id] = {
            "weather":    weather,
            "hourly":     data.get("hourly", {}),
            "fetched_at": datetime.now(timezone.utc),
        }

    logger.info(
        "[weather] %s | %.1f°C  %.1f m/s  %d%%  %.0f W/m²",
        site.site_name, weather.temperature, weather.wind_speed,
        weather.cloud_cover, weather.irradiance,
    )
    return weather


def _fetch_cached(site: WeatherSite, force_refresh: bool = False) -> SiteWeather:
    """Return cached weather if fresh, otherwise fetch from Open-Meteo."""
    with _cache_lock:
        cached = _weather_cache.get(site.site_id)

    if cached and not force_refresh:
        age = (datetime.now(timezone.utc) - cached["fetched_at"]).total_seconds()
        if age < CACHE_TTL_SEC:
            return cached["weather"]

    try:
        return _fetch_open_meteo(site)
    except Exception as exc:
        logger.warning("[weather] Failed %s: %s", site.site_id, exc)
        if cached:
            return cached["weather"]
        return SiteWeather(
            site_id=site.site_id,
            temperature=25.0, wind_speed=0.0, wind_direction=0.0,
            cloud_cover=0.0, irradiance=500.0, humidity=60.0,
            timestamp=datetime.now(timezone.utc).isoformat(),
        )


# ── Public interface ───────────────────────────────────────────

def get_current_weather(
    site_id: str | None = None,
    force_refresh: bool = False,
) -> list[SiteWeather]:
    """Return live weather for all (or one) site(s). Thread-pool concurrency."""
    sites = (
        REAL_SITES if not site_id
        else [s for s in REAL_SITES if s.site_id == site_id]
    )

    with ThreadPoolExecutor(max_workers=MAX_CONCURRENT) as pool:
        futures = {pool.submit(_fetch_cached, s, force_refresh): s for s in sites}
        results: list[SiteWeather] = []
        for fut in as_completed(futures):
            results.append(fut.result())

    # Restore original site order
    order = {s.site_id: i for i, s in enumerate(sites)}
    results.sort(key=lambda w: order.get(w.site_id, 999))
    return results


def get_forecast(
    site_id: str | None = None,
    hours: int = 72,
) -> list[SiteForecast]:
    """Return hour-by-hour forecast using Open-Meteo cached hourly data."""
    sites = (
        REAL_SITES if not site_id
        else [s for s in REAL_SITES if s.site_id == site_id]
    )
    # Ensure cache is warm (only fetch if cache is empty)
    with _cache_lock:
        any_cached = any(s.site_id in _weather_cache for s in sites[:1])
    if not any_cached:
        get_current_weather(site_id)

    forecasts: list[SiteForecast] = []
    now = datetime.now(timezone.utc)

    for site in sites:
        with _cache_lock:
            cached = _weather_cache.get(site.site_id)
        hourly = cached.get("hourly", {}) if cached else {}

        times       = hourly.get("time", [])
        temps       = hourly.get("temperature_2m", [])
        winds       = hourly.get("wind_speed_10m", [])
        clouds      = hourly.get("cloud_cover", [])
        irradiances = hourly.get("shortwave_radiation", [])

        points: list[ForecastPoint] = []
        for h in range(min(hours, len(times))):
            irr = irradiances[h] if h < len(irradiances) else 500.0
            points.append(ForecastPoint(
                timestamp=   times[h],
                temperature= round(temps[h],  1) if h < len(temps)  else 25.0,
                wind_speed=  round(winds[h],  1) if h < len(winds)  else 3.0,
                cloud_cover= round(clouds[h])    if h < len(clouds) else 30.0,
                irradiance=  round(irr),
            ))

        # Fallback physics model when Open-Meteo data is unavailable
        if not points:
            cur_w = cached["weather"] if cached else None
            for h in range(hours):
                hour  = (now + timedelta(hours=h)).hour
                solar = max(0.0, math.sin(((hour - 6) / 12) * math.pi))
                cloud = 30.0 if not cur_w else cur_w.cloud_cover
                irr   = max(0.0, 920 * solar * (1 - cloud / 100))
                temp  = 30.0 if not cur_w else cur_w.temperature + 5 * solar - 3
                points.append(ForecastPoint(
                    timestamp=   (now + timedelta(hours=h)).isoformat(),
                    temperature= round(temp, 1),
                    wind_speed=  3.0,
                    cloud_cover= round(cloud),
                    irradiance=  round(irr),
                ))

        forecasts.append(SiteForecast(
            site_id=site.site_id,
            site_name=site.site_name,
            forecast=points,
        ))

    return forecasts


def refresh_all_sites() -> list[SiteWeather]:
    """Force-refresh all sites — called by the scheduler every 10 min."""
    return get_current_weather(force_refresh=True)


def get_all_hourly_cache() -> dict[str, dict]:
    """Return a snapshot of the hourly cache for forecast alert scanning."""
    with _cache_lock:
        return {sid: dict(entry) for sid, entry in _weather_cache.items()}
