"""
Root URL configuration — Weather Intelligence Django API + React SPA.

Routing:
  /api/weather/*  → Django REST Framework views
  /health         → health check JSON
  /static/*       → Django staticfiles (JS, CSS, images from Vite build)
  /*              → React SPA (index.html) — catch-all, lets React Router handle routing
"""

from pathlib import Path

from django.conf import settings
from django.http import JsonResponse, HttpResponse
from django.urls import path, include, re_path


def health(request):
    return JsonResponse(
        {"status": "ok", "service": "weather-intelligence", "version": "3.0.0-django"},
    )


def react_app(request, *args, **kwargs):
    """Serve the React SPA index.html for all non-API routes."""
    # Check backend/static/frontend/ first, then ../static/frontend/ (fallback build location)
    candidates = [
        settings.BASE_DIR / "static" / "frontend" / "index.html",
        settings.BASE_DIR.parent / "static" / "frontend" / "index.html",
    ]
    index_path = next((p for p in candidates if p.exists()), None)
    if not index_path:
        return HttpResponse(
            """<!DOCTYPE html>
<html><head><title>Build required</title>
<style>body{font-family:monospace;max-width:600px;margin:80px auto;padding:20px;background:#0d1117;color:#c9d1d9}
h2{color:#f78166}code{background:#161b22;padding:4px 10px;border-radius:4px;display:block;margin:8px 0;color:#79c0ff}</style>
</head><body>
<h2>⚠ Frontend build not found</h2>
<p>Run this once to build the React app into Django's static directory:</p>
<code>cd weather-intelligence/frontend</code>
<code>npm run build</code>
<p>Then reload this page. Django will serve the full app.</p>
<p>API is running: <a href="/api/weather/dashboard" style="color:#58a6ff">/api/weather/dashboard</a></p>
</body></html>""",
            content_type="text/html",
            status=503,
        )
    with open(index_path, "rb") as f:
        return HttpResponse(f.read(), content_type="text/html")


urlpatterns = [
    # API endpoints
    path("api/weather/", include("weather_intelligence.urls")),
    path("health", health, name="health"),

    # Everything else → React SPA
    # The static/ prefix is handled automatically by Django's staticfiles middleware,
    # so we only need to catch routes that are NOT /static/
    re_path(r"^(?!static/).*$", react_app, name="react-app"),
]
