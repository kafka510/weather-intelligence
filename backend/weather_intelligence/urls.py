"""
Weather Intelligence URL patterns.

Mounted at /api/weather/ by config/urls.py.
React frontend connects via Vite proxy: /api → http://localhost:8000
"""

from django.urls import path
from . import views

urlpatterns = [
    # Primary endpoint — React WeatherIntelligencePage fetches this
    path("dashboard", views.dashboard, name="weather-dashboard"),

    # Individual endpoints (used by specific hooks / debug)
    path("current",  views.current,  name="weather-current"),
    path("forecast", views.forecast, name="weather-forecast"),
    path("alerts",   views.alerts,   name="weather-alerts"),
    path("kpis",     views.kpis,     name="weather-kpis"),
    path("layers",     views.layers,      name="weather-layers"),
    path("wind-field", views.wind_field,  name="weather-wind-field"),
    path("status",     views.status,      name="weather-status"),
]
