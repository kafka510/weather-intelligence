"""
Weather Intelligence — Django REST Framework views.

Endpoints (all GET, all under /api/weather/):
  /dashboard   → full payload consumed by React WeatherIntelligencePage
  /current     → live SiteWeather list (optional ?site_id= filter)
  /forecast    → hourly forecasts (optional ?site_id= & ?range= params)
  /alerts      → active alerts sorted by severity
  /kpis        → portfolio KPI summary
  /layers      → grid data for Leaflet canvas overlays
  /status      → scheduler health check

React ↔ Django connection:
  • Vite proxy: /api → http://localhost:8000  (vite.config.ts)
  • Django serves: /api/weather/* via urls.py
  • Response keys are snake_case — matched by frontend api.ts adaptDashboard()
  • CORS: django-cors-headers allows localhost:5174 (configured in settings.py)
"""

from __future__ import annotations

import logging
import math
import traceback
from typing import Optional

from rest_framework.decorators import api_view
from rest_framework.request    import Request
from rest_framework.response   import Response

from .schemas import WeatherSite, WindGridPoint, WeatherGridPoint
from .site_config import REAL_SITES
from .services.alert_engine        import evaluate_alerts, evaluate_forecast_alerts
from .services.weather_service     import get_current_weather, get_forecast, get_all_hourly_cache
from .services.loss_calculator     import calculate_portfolio_kpis
from .services.grid_weather_service import get_wind_field, get_grid_meta
from . import scheduler as sched

logger = logging.getLogger(__name__)


# ── Helper: build grid data ───────────────────────────────────

def _build_wind_grid() -> list[dict]:
    """Physics-based wind grid for APAC (3° resolution, 15×18 = 270 points)."""
    grid = []
    for lat_i in range(15):
        for lng_i in range(18):
            lat = 5  + lat_i * 3
            lng = 95 + lng_i * 3
            u = 3 + 2 * math.sin(lat * math.pi / 30) + 1.5 * math.cos(lng * math.pi / 50)
            v = -2 + 1.5 * math.cos(lat * math.pi / 20) + math.sin(lng * math.pi / 40)
            grid.append({"lat": lat, "lng": lng, "u": round(u, 2), "v": round(v, 2)})
    return grid


def _build_scalar_grids(weather_list) -> tuple[list[dict], list[dict]]:
    """
    Temperature and cloud grids — blends real Open-Meteo measurements near sites
    with a physics model elsewhere (5° blend radius).
    """
    site_weather_map = {w.site_id: w for w in weather_list}
    site_map         = {s.site_id: s for s in REAL_SITES}

    temp_grid  = []
    cloud_grid = []

    for lat_i in range(15):
        for lng_i in range(18):
            lat = 5  + lat_i * 3
            lng = 95 + lng_i * 3

            nearest_w  = None
            best_dist  = 9999.0
            for site_id, site in site_map.items():
                d = math.sqrt((site.latitude - lat) ** 2 + (site.longitude - lng) ** 2)
                if d < best_dist and d < 5.0:
                    best_dist = d
                    nearest_w = site_weather_map.get(site_id)

            if nearest_w:
                blend      = max(0.0, 1 - best_dist / 5.0)
                base_temp  = 38 - (lat - 5) * 0.55
                base_cloud = 40 + 28 * math.sin(lat * math.pi / 25) + 18 * math.cos(lng * math.pi / 30)
                temp  = blend * nearest_w.temperature + (1 - blend) * base_temp
                cloud = blend * nearest_w.cloud_cover  + (1 - blend) * base_cloud
            else:
                temp  = 38 - (lat - 5) * 0.55 + 3 * math.sin(lng * math.pi / 50)
                cloud = 40 + 28 * math.sin(lat * math.pi / 25) + 18 * math.cos(lng * math.pi / 30)

            temp_grid.append({"lat": lat, "lng": lng, "value": round(temp, 1)})
            cloud_grid.append({"lat": lat, "lng": lng, "value": min(100, max(0, round(cloud)))})

    return temp_grid, cloud_grid


def _filter_options() -> dict:
    return {
        "countries":  sorted({s.country   for s in REAL_SITES}),
        "portfolios": sorted({s.portfolio for s in REAL_SITES}),
        "sites": [
            {"site_id": s.site_id, "site_name": s.site_name,
             "country": s.country, "portfolio": s.portfolio}
            for s in REAL_SITES
        ],
    }


def _sites_to_list() -> list[dict]:
    return [s.model_dump() for s in REAL_SITES]


# ── Views ─────────────────────────────────────────────────────

@api_view(["GET"])
def dashboard(request: Request) -> Response:
    """
    Full dashboard payload — called by React's fetchDashboardData().

    This is the primary endpoint: one call returns everything the
    WeatherIntelligencePage needs (sites, weather, alerts, forecasts,
    KPIs, map grid data, filter options).
    """
    try:
        weather         = get_current_weather()
        alerts          = evaluate_alerts(REAL_SITES, weather)
        hourly_cache    = get_all_hourly_cache()
        forecast_alerts = evaluate_forecast_alerts(REAL_SITES, weather, hourly_cache)
        forecasts       = get_forecast()
        kpis            = calculate_portfolio_kpis(weather, len(alerts))
        temp_g, cloud_g = _build_scalar_grids(weather)

        data = {
            "sites":            _sites_to_list(),
            "site_weather":     [w.model_dump() for w in weather],
            "alerts":           [a.model_dump() for a in alerts],
            "forecast_alerts":  [a.model_dump() for a in forecast_alerts],
            "forecasts":        [f.model_dump() for f in forecasts],
            "kpis":             kpis.model_dump(),
            "map_data": {
                "sites":             _sites_to_list(),
                "site_weather":      [w.model_dump() for w in weather],
                "wind_grid":         _build_wind_grid(),
                "temperature_grid":  temp_g,
                "cloud_grid":        cloud_g,
            },
            "filter_options": _filter_options(),
        }
        return Response(data)
    except Exception as exc:
        logger.exception("[dashboard] Unhandled error")
        return Response(
            {"error": str(exc), "detail": traceback.format_exc()},
            status=500,
        )


@api_view(["GET"])
def current(request: Request) -> Response:
    """Live weather for all sites or a single site (?site_id=KR_BW_02)."""
    try:
        site_id = request.query_params.get("site_id")
        weather = get_current_weather(site_id=site_id)
        return Response([w.model_dump() for w in weather])
    except Exception as exc:
        logger.exception("[current] Unhandled error")
        return Response({"error": str(exc)}, status=500)


@api_view(["GET"])
def forecast(request: Request) -> Response:
    """72-hour (default) forecasts. Query params: ?site_id= &range=48"""
    try:
        site_id = request.query_params.get("site_id")
        try:
            hours = int(request.query_params.get("range", 72))
            hours = max(1, min(hours, 168))
        except (ValueError, TypeError):
            hours = 72

        forecasts = get_forecast(site_id=site_id, hours=hours)
        return Response([f.model_dump() for f in forecasts])
    except Exception as exc:
        logger.exception("[forecast] Unhandled error")
        return Response({"error": str(exc)}, status=500)


@api_view(["GET"])
def alerts(request: Request) -> Response:
    """Active alerts sorted by severity (critical first)."""
    try:
        weather         = get_current_weather()
        active          = evaluate_alerts(REAL_SITES, weather)
        hourly_cache    = get_all_hourly_cache()
        forecast_alerts = evaluate_forecast_alerts(REAL_SITES, weather, hourly_cache)
        return Response({
            "current":  [a.model_dump() for a in active],
            "forecast": [a.model_dump() for a in forecast_alerts],
        })
    except Exception as exc:
        logger.exception("[alerts] Unhandled error")
        return Response({"error": str(exc)}, status=500)


@api_view(["GET"])
def kpis(request: Request) -> Response:
    """Portfolio KPI summary — temperature loss, irradiance loss, alert count."""
    try:
        weather = get_current_weather()
        active  = evaluate_alerts(REAL_SITES, weather)
        summary = calculate_portfolio_kpis(weather, len(active))
        return Response(summary.model_dump())
    except Exception as exc:
        logger.exception("[kpis] Unhandled error")
        return Response({"error": str(exc)}, status=500)


@api_view(["GET"])
def layers(request: Request) -> Response:
    """Grid data for Leaflet canvas overlays (wind, temperature, cloud)."""
    try:
        weather = get_current_weather()
        temp_g, cloud_g = _build_scalar_grids(weather)
        data = {
            "sites":             _sites_to_list(),
            "site_weather":      [w.model_dump() for w in weather],
            "wind_grid":         _build_wind_grid(),
            "temperature_grid":  temp_g,
            "cloud_grid":        cloud_g,
        }
        return Response(data)
    except Exception as exc:
        logger.exception("[layers] Unhandled error")
        return Response({"error": str(exc)}, status=500)


@api_view(["GET"])
def wind_field(request: Request) -> Response:
    """
    APAC 2.5° grid wind/cloud/irradiance data for Earth Nullschool-style
    particle visualization.  Points are in row-major order (lat outer, lng inner).
    Cache TTL: 30 minutes — callers should poll no more often than that.
    """
    try:
        points = get_wind_field()
        return Response({
            "meta":   get_grid_meta(),
            "points": [p.model_dump() for p in points],
        })
    except Exception as exc:
        logger.exception("[wind_field] Unhandled error")
        return Response({"error": str(exc)}, status=500)


@api_view(["GET"])
def status(request: Request) -> Response:
    """Scheduler health — last run time, alert count, cycle count."""
    return Response({
        "sites":         len(REAL_SITES),
        "last_run":      sched.state.last_run.isoformat() if sched.state.last_run else None,
        "run_count":     sched.state.run_count,
        "active_alerts": len(sched.state.last_alerts),
        "interval_min":  sched.INTERVAL_MIN,
        "framework":     "Django REST Framework",
    })
