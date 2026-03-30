"""
Portfolio KPI calculator.

Computes live averages across all sites from current Open-Meteo data:
  avg_irradiance   — mean W/m² (solar potential indicator)
  avg_cloud_cover  — mean % (weather impact indicator)
  avg_wind_speed   — mean m/s (structural risk indicator)
  active_alerts_count — passed in from alert engine
"""

from __future__ import annotations
from ..schemas import SiteWeather, WeatherKpiSummary


def calculate_portfolio_kpis(
    weather_list: list[SiteWeather],
    alerts_count: int,
) -> WeatherKpiSummary:
    if not weather_list:
        return WeatherKpiSummary(
            avg_irradiance=0.0,
            avg_cloud_cover=0.0,
            avg_wind_speed=0.0,
            active_alerts_count=alerts_count,
        )

    n = len(weather_list)
    return WeatherKpiSummary(
        avg_irradiance=      round(sum(w.irradiance  for w in weather_list) / n, 1),
        avg_cloud_cover=     round(sum(w.cloud_cover for w in weather_list) / n, 1),
        avg_wind_speed=      round(sum(w.wind_speed  for w in weather_list) / n, 2),
        active_alerts_count= alerts_count,
    )
