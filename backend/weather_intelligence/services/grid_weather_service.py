"""
Grid weather service — fetches a 5° global wind/cloud/irradiance grid
from Open-Meteo (GFS/NCEP source) in parallel batch requests for
Earth Nullschool-style globe visualization.

Grid coverage (global):
  Lat: -75° to 75°N  (5° step → 31 rows)
  Lng: -180° to 175°E (5° step → 72 cols)
  Total: 2 232 grid points  →  45 chunks of ≤50 points each

Open-Meteo uses the GFS (NOAA/NCEP) model as its primary global source,
blended with ECMWF where available.  Free, no API key required.

Cache TTL: 30 minutes (wind fields change slowly vs. site weather).
"""
from __future__ import annotations

import logging
import math
import threading
import time
from concurrent.futures import ThreadPoolExecutor, as_completed

import httpx

from ..schemas import GridWeatherPoint

logger = logging.getLogger(__name__)

# ── Grid definition (global 5° grid) ───────────────────────────────────────
LAT_MIN, LAT_MAX, LAT_STEP = -75.0,  75.0, 5.0
LNG_MIN, LNG_MAX, LNG_STEP = -180.0, 175.0, 5.0

N_LATS = round((LAT_MAX - LAT_MIN) / LAT_STEP) + 1   # 31
N_LNGS = round((LNG_MAX - LNG_MIN) / LNG_STEP) + 1   # 72

_LAT_VALUES = [round(LAT_MIN + i * LAT_STEP, 1) for i in range(N_LATS)]
_LNG_VALUES = [round(LNG_MIN + i * LNG_STEP, 1) for i in range(N_LNGS)]

# Flat list of (lat, lng) in row-major order (lat outer, lng inner)
_GRID_POINTS: list[tuple[float, float]] = [
    (lat, lng)
    for lat in _LAT_VALUES
    for lng in _LNG_VALUES
]

TOTAL_POINTS = len(_GRID_POINTS)   # 2 232
CHUNK_SIZE   = 50                  # max points per Open-Meteo request (avoids 414)

# ── Cache ──────────────────────────────────────────────────────────────────
_cache: list[GridWeatherPoint] = []
_cache_time: float = 0.0
_CACHE_TTL = 30 * 60  # 30 minutes
_lock = threading.Lock()

OPEN_METEO_URL = "https://api.open-meteo.com/v1/forecast"

# ── Fetch ──────────────────────────────────────────────────────────────────

def _deg_to_uv(speed: float, direction: float) -> tuple[float, float]:
    """
    Convert meteorological wind (FROM direction, degrees) to u/v components.
    Meteorological 0° = wind FROM North (blowing South), so:
      u (east) = -speed * sin(dir_rad)
      v (north) = -speed * cos(dir_rad)
    """
    rad = math.radians(direction)
    u = round(-speed * math.sin(rad), 3)
    v = round(-speed * math.cos(rad), 3)
    return u, v


def _fetch_chunk(chunk: list[tuple[float, float]]) -> list[GridWeatherPoint]:
    """Fetch one chunk of up to CHUNK_SIZE grid points from Open-Meteo."""
    lats_str = ",".join(str(lat) for lat, _ in chunk)
    lngs_str = ",".join(str(lng) for _, lng in chunk)

    params = {
        "latitude":        lats_str,
        "longitude":       lngs_str,
        "current":         "wind_speed_10m,wind_direction_10m,cloud_cover,shortwave_radiation",
        "wind_speed_unit": "ms",
        "forecast_days":   1,
    }

    time.sleep(0.05)  # small stagger to avoid 429 across concurrent chunks
    with httpx.Client(timeout=30) as client:
        resp = client.get(OPEN_METEO_URL, params=params)
    resp.raise_for_status()
    raw = resp.json()

    if isinstance(raw, dict):
        raw = [raw]

    results: list[GridWeatherPoint] = []
    for i, item in enumerate(raw):
        if i >= len(chunk):
            break
        lat, lng = chunk[i]
        cur = item.get("current", {}) if isinstance(item, dict) else {}
        speed     = float(cur.get("wind_speed_10m",     0) or 0)
        direction = float(cur.get("wind_direction_10m",  0) or 0)
        cloud     = float(cur.get("cloud_cover",         0) or 0)
        irr       = float(cur.get("shortwave_radiation", 0) or 0)
        u, v = _deg_to_uv(speed, direction)
        results.append(GridWeatherPoint(
            lat=lat, lng=lng, u=u, v=v,
            cloud=round(cloud, 1), irr=round(irr, 1),
        ))
    return results


def _fetch_all() -> list[GridWeatherPoint]:
    """
    Fetch all global grid points in parallel chunks of CHUNK_SIZE.
    45 chunks × ≤50 points each with 5 concurrent workers.
    Chunking avoids the 414 Request-URI-Too-Large error.
    """
    chunks = [
        _GRID_POINTS[i : i + CHUNK_SIZE]
        for i in range(0, TOTAL_POINTS, CHUNK_SIZE)
    ]

    results_map: dict[int, list[GridWeatherPoint]] = {}
    errors = 0

    with ThreadPoolExecutor(max_workers=5) as pool:
        future_to_idx = {pool.submit(_fetch_chunk, chunk): idx
                         for idx, chunk in enumerate(chunks)}
        for fut in as_completed(future_to_idx):
            idx = future_to_idx[fut]
            try:
                results_map[idx] = fut.result()
            except Exception as exc:
                logger.warning("Grid chunk %d failed: %s — using physics fallback for chunk", idx, exc)
                fallback = _physics_fallback()
                start = idx * CHUNK_SIZE
                results_map[idx] = fallback[start : start + len(chunks[idx])]
                errors += 1

    # Reassemble in original order
    results: list[GridWeatherPoint] = []
    for idx in range(len(chunks)):
        results.extend(results_map.get(idx, []))

    if errors:
        logger.warning("Grid weather: %d/%d chunks used physics fallback", errors, len(chunks))

    # Pad to full count if needed
    if len(results) < TOTAL_POINTS:
        fallback = _physics_fallback()
        results.extend(fallback[len(results):])

    logger.info("Grid weather fetched: %d/%d points (%d chunks)", len(results), TOTAL_POINTS, len(chunks))
    return results


def _physics_fallback() -> list[GridWeatherPoint]:
    """
    Global physics fallback used when Open-Meteo is unavailable.
    Implements Hadley / Ferrel / Polar atmospheric circulation cells:
      - Trade winds  (|lat| < 20°): easterly u ≈ −5 m/s
      - Westerlies   (20–60°):       u ≈ +6 m/s
      - Polar        (|lat| > 60°):  easterly u ≈ −3 m/s
    Cloud follows ITCZ / subtropical high / mid-lat frontal pattern.
    Irradiance uses a simple solar-elevation approximation.
    """
    import datetime

    now        = datetime.datetime.utcnow()
    utc_h      = now.hour + now.minute / 60.0
    day_of_year = now.timetuple().tm_yday
    declination = 23.45 * math.sin(math.radians((360 / 365) * (day_of_year - 81)))
    decl_rad    = math.radians(declination)

    results: list[GridWeatherPoint] = []
    for lat, lng in _GRID_POINTS:
        abs_lat = abs(lat)
        lat_rad = math.radians(lat)
        lng_rad = math.radians(lng)

        # Wind
        if abs_lat < 20:
            u = -4.5 - 1.5 * math.cos(lng_rad)
        elif abs_lat < 60:
            u = 6.0 + 3.0 * math.sin(lat_rad * 2.5)
        else:
            u = -3.0
        v = 2.5 * math.sin(lat_rad * 3.0 + lng_rad * 1.5)

        # Cloud (Hadley cell climatology)
        if abs_lat < 8:
            base_cloud = 70.0
        elif abs_lat < 20:
            base_cloud = 18.0
        elif abs_lat < 35:
            base_cloud = 30.0
        elif abs_lat < 55:
            base_cloud = 62.0
        elif abs_lat < 68:
            base_cloud = 55.0
        else:
            base_cloud = 65.0
        cloud = max(0.0, min(100.0,
            base_cloud + 16.0 * math.sin(lng_rad * 1.6 + lat_rad * 2.4)))

        # Irradiance (solar elevation)
        solar_h = ((utc_h + lng / 15.0) + 24) % 24
        ha_rad  = (solar_h - 12) * 15 * math.pi / 180
        sin_el  = (math.sin(lat_rad) * math.sin(decl_rad) +
                   math.cos(lat_rad) * math.cos(decl_rad) * math.cos(ha_rad))
        irr = max(0.0, 920.0 * sin_el)

        results.append(GridWeatherPoint(
            lat=lat, lng=lng,
            u=round(u, 3), v=round(v, 3),
            cloud=round(cloud, 1), irr=round(irr, 1),
        ))
    return results


# ── Public API ─────────────────────────────────────────────────────────────

def get_wind_field() -> list[GridWeatherPoint]:
    """Return cached grid weather, refreshing if TTL has expired."""
    global _cache, _cache_time

    with _lock:
        if _cache and (time.time() - _cache_time) < _CACHE_TTL:
            return list(_cache)

    fresh = _fetch_all()

    with _lock:
        _cache = fresh
        _cache_time = time.time()
    return fresh


def get_grid_meta() -> dict:
    """Return grid metadata consumed by the frontend particle system."""
    return {
        "lat_min":  LAT_MIN,
        "lat_max":  LAT_MAX,
        "lat_step": LAT_STEP,
        "n_lats":   N_LATS,
        "lng_min":  LNG_MIN,
        "lng_max":  LNG_MAX,
        "lng_step": LNG_STEP,
        "n_lngs":   N_LNGS,
        "n_points": TOTAL_POINTS,
    }
