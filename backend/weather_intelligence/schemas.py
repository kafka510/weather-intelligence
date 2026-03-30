"""
Pydantic v2 domain schemas — Weather Intelligence.

These are the internal data models used by services.
Django views call .model_dump() to produce JSON-serializable dicts for DRF Response.

Kept as Pydantic (not Django models) because:
  - Data is ephemeral (live from Open-Meteo, not persisted to DB)
  - .model_dump() gives exact snake_case keys the React frontend expects
  - Services already return typed Pydantic instances; no migration needed
"""

from __future__ import annotations
from typing import Literal
from pydantic import BaseModel


class WeatherSite(BaseModel):
    site_id:     str
    site_name:   str
    country:     str
    portfolio:   str
    latitude:    float
    longitude:   float
    capacity_mw: float


class SiteWeather(BaseModel):
    site_id:        str
    temperature:    float   # °C
    wind_speed:     float   # m/s
    wind_direction: float   # degrees
    cloud_cover:    float   # 0-100 %
    irradiance:     float   # W/m²
    humidity:       float   # %
    timestamp:      str     # ISO 8601
    weather_code:   int   = 0    # WMO weather interpretation code
    precipitation:  float = 0.0  # mm/h
    snowfall:       float = 0.0  # cm/h


class WeatherAlert(BaseModel):
    id:                  str
    type:                Literal[
                             "high_temperature", "high_wind", "cloud_impact", "low_irradiance",
                             "typhoon", "windstorm", "thunderstorm", "snowstorm", "heavy_rain",
                         ]
    severity:            Literal["critical", "high", "medium", "low"]
    site_id:             str
    site_name:           str
    message:             str
    value:               float
    threshold:           float
    unit:                str
    timestamp:           str
    is_forecast:         bool = False
    forecast_eta_hours:  int  = 0


class ForecastPoint(BaseModel):
    timestamp:   str
    temperature: float
    wind_speed:  float
    cloud_cover: float
    irradiance:  float


class SiteForecast(BaseModel):
    site_id:  str
    site_name: str
    forecast:  list[ForecastPoint]


class WeatherKpiSummary(BaseModel):
    avg_irradiance:      float   # W/m² mean across all sites
    avg_cloud_cover:     float   # % mean across all sites
    avg_wind_speed:      float   # m/s mean across all sites
    active_alerts_count: int


class WindGridPoint(BaseModel):
    lat: float
    lng: float
    u:   float   # east-west m/s
    v:   float   # north-south m/s


class WeatherGridPoint(BaseModel):
    lat:   float
    lng:   float
    value: float


class GridWeatherPoint(BaseModel):
    """Full grid point for Earth Nullschool-style wind field visualization."""
    lat:   float   # degrees N
    lng:   float   # degrees E
    u:     float   # east wind component (m/s); negative = westward
    v:     float   # north wind component (m/s); negative = southward
    cloud: float   # cloud cover %
    irr:   float   # shortwave irradiance W/m²
