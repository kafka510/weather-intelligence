"""
APScheduler background monitor — Django version.

Replaces FastAPI's asyncio.create_task(monitoring_loop()).

Architecture:
  • BackgroundScheduler runs in a daemon thread — does not block Django.
  • start_scheduler() is called from WeatherIntelligenceConfig.ready().
  • next_run_time=datetime.now() triggers the first cycle immediately on boot
    so the dashboard has live data before the first browser request.
  • Module-level `state` object is read by views.py for the /status endpoint.

Configure interval via MONITOR_INTERVAL_MINUTES env variable (default: 10).
"""

from __future__ import annotations

import logging
import os
from datetime import datetime, timezone

from apscheduler.schedulers.background import BackgroundScheduler

from .services.weather_service      import refresh_all_sites, get_all_hourly_cache
from .services.alert_engine         import evaluate_alerts, evaluate_forecast_alerts
from .services.notification_service import dispatch_alerts
from .services.loss_calculator      import calculate_portfolio_kpis
from .site_config                   import REAL_SITES

logger = logging.getLogger(__name__)

INTERVAL_MIN = int(os.getenv("MONITOR_INTERVAL_MINUTES", "10"))

# ── Shared state (read by views without re-fetching) ──────────

class MonitorState:
    last_run:    datetime | None = None
    last_alerts: list           = []
    last_kpis:   object | None  = None
    run_count:   int            = 0


state = MonitorState()


# ── One monitoring cycle ───────────────────────────────────────

def run_monitoring_cycle() -> None:
    """Fetch → evaluate → compute KPIs → notify → log."""
    run_start = datetime.now(timezone.utc)
    logger.info(
        "═══ Monitor cycle #%d started at %s ═══",
        state.run_count + 1,
        run_start.strftime("%H:%M:%S UTC"),
    )

    try:
        weather_list = refresh_all_sites()
    except Exception as exc:
        logger.error("[scheduler] Weather fetch failed: %s", exc)
        return

    alerts          = evaluate_alerts(REAL_SITES, weather_list)
    hourly_cache    = get_all_hourly_cache()
    forecast_alerts = evaluate_forecast_alerts(REAL_SITES, weather_list, hourly_cache)
    all_alerts      = alerts + forecast_alerts
    kpis            = calculate_portfolio_kpis(weather_list, len(alerts))

    state.last_run    = run_start
    state.last_alerts = all_alerts
    state.last_kpis   = kpis
    state.run_count  += 1

    elapsed = (datetime.now(timezone.utc) - run_start).total_seconds()
    logger.info(
        "[scheduler] Done in %.1fs | sites=%d alerts=%d "
        "irr=%.0f W/m² cloud=%.0f%% wind=%.1f m/s",
        elapsed, len(weather_list), len(alerts),
        kpis.avg_irradiance, kpis.avg_cloud_cover, kpis.avg_wind_speed,
    )

    if all_alerts:
        by_sev = {}
        for a in all_alerts:
            by_sev.setdefault(a.severity, []).append(a.site_name)
        for sev, site_names in by_sev.items():
            logger.warning("[scheduler] %s: %s", sev.upper(), ", ".join(site_names))
        dispatch_alerts(all_alerts)


# ── Scheduler startup ─────────────────────────────────────────

def start_scheduler() -> BackgroundScheduler:
    """
    Create and start the APScheduler BackgroundScheduler.
    Called once from WeatherIntelligenceConfig.ready().
    """
    scheduler = BackgroundScheduler(daemon=True)
    scheduler.add_job(
        run_monitoring_cycle,
        trigger="interval",
        minutes=INTERVAL_MIN,
        id="weather_monitor",
        replace_existing=True,
        next_run_time=datetime.now(),   # run immediately on startup
    )
    scheduler.start()
    logger.info(
        "[scheduler] APScheduler started — interval=%d min | sites=%d",
        INTERVAL_MIN, len(REAL_SITES),
    )
    return scheduler
