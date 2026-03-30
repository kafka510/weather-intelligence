"""
Django AppConfig — starts APScheduler background monitor on server boot.

Double-start guard (Django dev server):
  Django runserver forks two processes — a stat-watcher and a worker.
  AppConfig.ready() fires in BOTH. Without a guard the scheduler starts
  twice, doubling Open-Meteo API calls and sending duplicate notifications.

  Fix: check os.environ["RUN_MAIN"] == "true", which Django sets only in
  the worker process (the one that actually handles HTTP requests).

  --noreload bypass: single-process mode skips the fork, so RUN_MAIN
  is never set. We detect this via sys.argv and start normally.

Production (gunicorn -w 1):
  RUN_MAIN is not set → falls into the --noreload branch → scheduler starts.
  For gunicorn -w N (multi-worker), each worker gets its own scheduler.
  Use --workers 1 or an external task queue (Celery/RQ) for multi-worker setups.
"""

import logging
import os
import sys

from django.apps import AppConfig

logger = logging.getLogger(__name__)


class WeatherIntelligenceConfig(AppConfig):
    name         = "weather_intelligence"
    verbose_name = "Weather Intelligence"
    default_auto_field = "django.db.models.BigAutoField"

    def ready(self) -> None:
        # In Django runserver: only start in the worker process, not the watcher
        run_main  = os.environ.get("RUN_MAIN") == "true"
        no_reload = "--noreload" in sys.argv
        # Also allow gunicorn / manage.py shell
        is_gunicorn = "gunicorn" in sys.argv[0] if sys.argv else False

        if not (run_main or no_reload or is_gunicorn):
            return

        try:
            from .scheduler import start_scheduler
            start_scheduler()
            logger.info("[WeatherIntelligence] Scheduler started (pid=%s)", os.getpid())
        except Exception:
            logger.exception("[WeatherIntelligence] Scheduler failed to start")
