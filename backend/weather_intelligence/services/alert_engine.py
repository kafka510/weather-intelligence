"""
Alert engine — evaluates site weather against thresholds and emits alerts.

Standard thresholds:
  • Temperature  > 45 °C            → high / critical (>50°C)
  • Wind speed   15-25 m/s          → high_wind (high / critical >20)
  • Cloud cover  > 80 %             → cloud_impact (medium / high >92%)
  • Irradiance   < 200 W/m²         → low_irradiance (medium)

Extreme weather (WMO weather_code + wind speed bands):
  • Typhoon      wind > 33 m/s      → critical
  • Windstorm    wind 25–33 m/s     → critical
  • Thunderstorm WMO 95/96/99       → critical
  • Snowstorm    WMO 73/75/77/85/86 or snowfall > 2 cm/h → high / critical (>5)
  • Heavy Rain   WMO 63/65/67/82 or precipitation > 10 mm/h → high / critical (>25)
"""

from __future__ import annotations
from datetime import datetime, timezone
from ..schemas import SiteWeather, WeatherSite, WeatherAlert

# ── Standard thresholds ───────────────────────────────────────
TEMP_THRESHOLD      = 45.0    # °C
WIND_THRESHOLD      = 15.0    # m/s  (high_wind lower bound)
WIND_WINDSTORM      = 25.0    # m/s  (windstorm lower bound; exclusive with high_wind)
WIND_TYPHOON        = 33.0    # m/s  (typhoon lower bound; exclusive with windstorm)
CLOUD_THRESHOLD     = 80.0    # %
IRR_THRESHOLD       = 200.0   # W/m²

# ── Extreme weather WMO codes ─────────────────────────────────
THUNDERSTORM_CODES  = {95, 96, 99}
HEAVY_SNOW_CODES    = {73, 75, 77, 85, 86}
HEAVY_RAIN_CODES    = {63, 65, 67, 82}
SNOW_THRESHOLD_CM   = 2.0     # cm/h — triggers snowstorm even without WMO code
RAIN_THRESHOLD_MM   = 10.0    # mm/h — triggers heavy_rain even without WMO code

_SEVERITY_ORDER = {"critical": 0, "high": 1, "medium": 2, "low": 3}


def evaluate_alerts(
    sites: list[WeatherSite],
    weather_list: list[SiteWeather],
) -> list[WeatherAlert]:
    """Return alerts sorted by severity (critical first)."""
    site_map = {s.site_id: s for s in sites}
    alerts: list[WeatherAlert] = []
    now = datetime.now(timezone.utc).isoformat()

    for w in weather_list:
        site = site_map.get(w.site_id)
        if not site:
            continue

        # ── Temperature ───────────────────────────────────────
        if w.temperature > TEMP_THRESHOLD:
            severity = "critical" if w.temperature > 50 else "high"
            eff_loss = round((w.temperature - TEMP_THRESHOLD) * 0.5, 1)
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-TEMP",
                type="high_temperature",
                severity=severity,
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Panel temperature {w.temperature}°C exceeds {TEMP_THRESHOLD}°C. "
                    f"Estimated efficiency loss: {eff_loss}%."
                ),
                value=w.temperature,
                threshold=TEMP_THRESHOLD,
                unit="°C",
                timestamp=now,
            ))

        # ── Wind (exclusive bands) ────────────────────────────
        if w.wind_speed >= WIND_TYPHOON:
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-TYPHOON",
                type="typhoon",
                severity="critical",
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Typhoon-force winds {w.wind_speed} m/s detected. "
                    "Immediate panel shutdown and emergency procedure required."
                ),
                value=w.wind_speed,
                threshold=WIND_TYPHOON,
                unit="m/s",
                timestamp=now,
            ))
        elif w.wind_speed >= WIND_WINDSTORM:
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-WINDSTORM",
                type="windstorm",
                severity="critical",
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Severe windstorm {w.wind_speed} m/s (Beaufort 10–11). "
                    "Structural damage risk — activate emergency shutdown."
                ),
                value=w.wind_speed,
                threshold=WIND_WINDSTORM,
                unit="m/s",
                timestamp=now,
            ))
        elif w.wind_speed > WIND_THRESHOLD:
            severity = "critical" if w.wind_speed > 20 else "high"
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-WIND",
                type="high_wind",
                severity=severity,
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Wind speed {w.wind_speed} m/s exceeds {WIND_THRESHOLD} m/s. "
                    "Panel damage risk — review emergency shutdown procedure."
                ),
                value=w.wind_speed,
                threshold=WIND_THRESHOLD,
                unit="m/s",
                timestamp=now,
            ))

        # ── Cloud cover ───────────────────────────────────────
        if w.cloud_cover > CLOUD_THRESHOLD:
            severity = "high" if w.cloud_cover > 92 else "medium"
            gen_pct  = round((1 - w.cloud_cover / 100) * 100)
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-CLOUD",
                type="cloud_impact",
                severity=severity,
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Cloud cover {w.cloud_cover}%. "
                    f"Generation at ~{gen_pct}% of rated capacity."
                ),
                value=w.cloud_cover,
                threshold=CLOUD_THRESHOLD,
                unit="%",
                timestamp=now,
            ))

        # ── Low irradiance ────────────────────────────────────
        if w.irradiance < IRR_THRESHOLD and w.cloud_cover < CLOUD_THRESHOLD:
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-IRR",
                type="low_irradiance",
                severity="medium",
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Low irradiance {w.irradiance} W/m² despite partial cloud. "
                    "Atmospheric dust or aerosol interference likely."
                ),
                value=w.irradiance,
                threshold=IRR_THRESHOLD,
                unit="W/m²",
                timestamp=now,
            ))

        # ── Thunderstorm ──────────────────────────────────────
        if w.weather_code in THUNDERSTORM_CODES:
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-THUNDER",
                type="thunderstorm",
                severity="critical",
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Thunderstorm detected (WMO code {w.weather_code}). "
                    "Lightning strike risk — suspend outdoor operations immediately."
                ),
                value=float(w.weather_code),
                threshold=95.0,
                unit="WMO",
                timestamp=now,
            ))

        # ── Snowstorm ─────────────────────────────────────────
        is_heavy_snow_code = w.weather_code in HEAVY_SNOW_CODES
        if is_heavy_snow_code or w.snowfall > SNOW_THRESHOLD_CM:
            trigger_val = w.snowfall if w.snowfall > SNOW_THRESHOLD_CM else float(w.weather_code)
            severity = "critical" if w.snowfall > 5.0 else "high"
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-SNOW",
                type="snowstorm",
                severity=severity,
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Heavy snowfall {w.snowfall} cm/h detected. "
                    "Panel accumulation risk — initiate snow load monitoring."
                ),
                value=round(trigger_val, 2),
                threshold=SNOW_THRESHOLD_CM,
                unit="cm/h",
                timestamp=now,
            ))

        # ── Heavy rain ────────────────────────────────────────
        is_heavy_rain_code = w.weather_code in HEAVY_RAIN_CODES
        if is_heavy_rain_code or w.precipitation > RAIN_THRESHOLD_MM:
            trigger_val = w.precipitation if w.precipitation > RAIN_THRESHOLD_MM else float(w.weather_code)
            severity = "critical" if w.precipitation > 25.0 else "high"
            alerts.append(WeatherAlert(
                id=f"{w.site_id}-RAIN",
                type="heavy_rain",
                severity=severity,
                site_id=w.site_id,
                site_name=site.site_name,
                message=(
                    f"Heavy rain {w.precipitation} mm/h detected. "
                    "Flooding and soiling risk — check drainage systems."
                ),
                value=round(trigger_val, 2),
                threshold=RAIN_THRESHOLD_MM,
                unit="mm/h",
                timestamp=now,
            ))

    alerts.sort(key=lambda a: _SEVERITY_ORDER.get(a.severity, 99))
    return alerts


def evaluate_forecast_alerts(
    sites: list[WeatherSite],
    current_weather: list[SiteWeather],
    hourly_cache: dict[str, dict],
    lookahead_hours: int = 168,
) -> list[WeatherAlert]:
    """
    Scan cached 7-day hourly forecast data for future threshold crossings.
    Returns one alert per (site, type) for the EARLIEST predicted crossing.
    Skips conditions that are already active in current weather.
    """
    site_map = {s.site_id: s for s in sites}

    # Track which alert types are already active so we don't double-alert
    active_keys: set[str] = set()
    for w in current_weather:
        if w.temperature > TEMP_THRESHOLD:
            active_keys.add(f"{w.site_id}-TEMP")
        if w.wind_speed >= WIND_TYPHOON:
            active_keys.add(f"{w.site_id}-TYPHOON")
        elif w.wind_speed >= WIND_WINDSTORM:
            active_keys.add(f"{w.site_id}-WINDSTORM")
        elif w.wind_speed > WIND_THRESHOLD:
            active_keys.add(f"{w.site_id}-WIND")
        if w.cloud_cover > CLOUD_THRESHOLD:
            active_keys.add(f"{w.site_id}-CLOUD")
        if w.irradiance < IRR_THRESHOLD and w.cloud_cover < CLOUD_THRESHOLD:
            active_keys.add(f"{w.site_id}-IRR")
        if w.weather_code in THUNDERSTORM_CODES:
            active_keys.add(f"{w.site_id}-THUNDER")
        if w.weather_code in HEAVY_SNOW_CODES or w.snowfall > SNOW_THRESHOLD_CM:
            active_keys.add(f"{w.site_id}-SNOW")
        if w.weather_code in HEAVY_RAIN_CODES or w.precipitation > RAIN_THRESHOLD_MM:
            active_keys.add(f"{w.site_id}-RAIN")

    alerts: list[WeatherAlert] = []

    for site_id, cached in hourly_cache.items():
        site = site_map.get(site_id)
        if not site:
            continue

        hourly  = cached.get("hourly", {})
        times   = hourly.get("time", [])
        temps   = hourly.get("temperature_2m", [])
        winds   = hourly.get("wind_speed_10m", [])
        clouds  = hourly.get("cloud_cover", [])
        irrs    = hourly.get("shortwave_radiation", [])
        wcodes  = hourly.get("weather_code", [])
        snows   = hourly.get("snowfall", [])
        precips = hourly.get("precipitation", [])

        found: set[str] = set()  # alert keys already emitted for this site

        for h in range(1, min(lookahead_hours, len(times))):
            temp   = temps[h]   if h < len(temps)   else None
            wind   = winds[h]   if h < len(winds)   else None
            cloud  = clouds[h]  if h < len(clouds)  else None
            irr    = irrs[h]    if h < len(irrs)    else None
            wcode  = int(wcodes[h])  if h < len(wcodes) and wcodes[h] is not None else 0
            snow   = float(snows[h]) if h < len(snows) and snows[h] is not None else 0.0
            precip = float(precips[h]) if h < len(precips) and precips[h] is not None else 0.0
            ts     = times[h]   if h < len(times)   else datetime.now(timezone.utc).isoformat()

            # ── Temperature ───────────────────────────────────
            key = f"{site_id}-TEMP"
            if temp is not None and temp > TEMP_THRESHOLD and key not in active_keys and key not in found:
                found.add(key)
                severity = "critical" if temp > 50 else "high"
                eff_loss = round((temp - TEMP_THRESHOLD) * 0.5, 1)
                alerts.append(WeatherAlert(
                    id=f"{site_id}-TEMP-FCST",
                    type="high_temperature",
                    severity=severity,
                    site_id=site_id,
                    site_name=site.site_name,
                    message=(
                        f"Forecast: Temperature expected to reach {round(temp, 1)}°C "
                        f"in ~{h}h. Estimated efficiency loss: {eff_loss}%."
                    ),
                    value=round(temp, 1),
                    threshold=TEMP_THRESHOLD,
                    unit="°C",
                    timestamp=ts,
                    is_forecast=True,
                    forecast_eta_hours=h,
                ))

            # ── Wind (exclusive bands) ────────────────────────
            if wind is not None:
                if wind >= WIND_TYPHOON:
                    key = f"{site_id}-TYPHOON"
                    if key not in active_keys and key not in found:
                        found.add(key)
                        alerts.append(WeatherAlert(
                            id=f"{site_id}-TYPHOON-FCST",
                            type="typhoon",
                            severity="critical",
                            site_id=site_id,
                            site_name=site.site_name,
                            message=(
                                f"Forecast: Typhoon-force winds {round(wind, 1)} m/s "
                                f"expected in ~{h}h. Prepare emergency shutdown."
                            ),
                            value=round(wind, 1),
                            threshold=WIND_TYPHOON,
                            unit="m/s",
                            timestamp=ts,
                            is_forecast=True,
                            forecast_eta_hours=h,
                        ))
                elif wind >= WIND_WINDSTORM:
                    key = f"{site_id}-WINDSTORM"
                    if key not in active_keys and key not in found:
                        found.add(key)
                        alerts.append(WeatherAlert(
                            id=f"{site_id}-WINDSTORM-FCST",
                            type="windstorm",
                            severity="critical",
                            site_id=site_id,
                            site_name=site.site_name,
                            message=(
                                f"Forecast: Severe windstorm {round(wind, 1)} m/s "
                                f"expected in ~{h}h. Activate emergency protocols."
                            ),
                            value=round(wind, 1),
                            threshold=WIND_WINDSTORM,
                            unit="m/s",
                            timestamp=ts,
                            is_forecast=True,
                            forecast_eta_hours=h,
                        ))
                elif wind > WIND_THRESHOLD:
                    key = f"{site_id}-WIND"
                    if key not in active_keys and key not in found:
                        found.add(key)
                        severity = "critical" if wind > 20 else "high"
                        alerts.append(WeatherAlert(
                            id=f"{site_id}-WIND-FCST",
                            type="high_wind",
                            severity=severity,
                            site_id=site_id,
                            site_name=site.site_name,
                            message=(
                                f"Forecast: Wind speed expected to reach {round(wind, 1)} m/s "
                                f"in ~{h}h. Prepare panel shutdown procedure."
                            ),
                            value=round(wind, 1),
                            threshold=WIND_THRESHOLD,
                            unit="m/s",
                            timestamp=ts,
                            is_forecast=True,
                            forecast_eta_hours=h,
                        ))

            # ── Cloud cover ───────────────────────────────────
            key = f"{site_id}-CLOUD"
            if cloud is not None and cloud > CLOUD_THRESHOLD and key not in active_keys and key not in found:
                found.add(key)
                severity = "high" if cloud > 92 else "medium"
                gen_pct = round((1 - cloud / 100) * 100)
                alerts.append(WeatherAlert(
                    id=f"{site_id}-CLOUD-FCST",
                    type="cloud_impact",
                    severity=severity,
                    site_id=site_id,
                    site_name=site.site_name,
                    message=(
                        f"Forecast: Cloud cover expected to reach {round(cloud)}% "
                        f"in ~{h}h. Generation may drop to ~{gen_pct}% of capacity."
                    ),
                    value=round(cloud),
                    threshold=CLOUD_THRESHOLD,
                    unit="%",
                    timestamp=ts,
                    is_forecast=True,
                    forecast_eta_hours=h,
                ))

            # ── Low irradiance ────────────────────────────────
            key = f"{site_id}-IRR"
            if (irr is not None and irr < IRR_THRESHOLD
                    and (cloud is None or cloud < CLOUD_THRESHOLD)
                    and key not in active_keys and key not in found):
                found.add(key)
                alerts.append(WeatherAlert(
                    id=f"{site_id}-IRR-FCST",
                    type="low_irradiance",
                    severity="medium",
                    site_id=site_id,
                    site_name=site.site_name,
                    message=(
                        f"Forecast: Low irradiance {round(irr)} W/m² expected "
                        f"in ~{h}h. Atmospheric interference likely."
                    ),
                    value=round(irr),
                    threshold=IRR_THRESHOLD,
                    unit="W/m²",
                    timestamp=ts,
                    is_forecast=True,
                    forecast_eta_hours=h,
                ))

            # ── Thunderstorm ──────────────────────────────────
            key = f"{site_id}-THUNDER"
            if wcode in THUNDERSTORM_CODES and key not in active_keys and key not in found:
                found.add(key)
                alerts.append(WeatherAlert(
                    id=f"{site_id}-THUNDER-FCST",
                    type="thunderstorm",
                    severity="critical",
                    site_id=site_id,
                    site_name=site.site_name,
                    message=(
                        f"Forecast: Thunderstorm expected in ~{h}h (WMO {wcode}). "
                        "Lightning risk — plan outdoor operations accordingly."
                    ),
                    value=float(wcode),
                    threshold=95.0,
                    unit="WMO",
                    timestamp=ts,
                    is_forecast=True,
                    forecast_eta_hours=h,
                ))

            # ── Snowstorm ─────────────────────────────────────
            key = f"{site_id}-SNOW"
            if (wcode in HEAVY_SNOW_CODES or snow > SNOW_THRESHOLD_CM) and key not in active_keys and key not in found:
                found.add(key)
                severity = "critical" if snow > 5.0 else "high"
                alerts.append(WeatherAlert(
                    id=f"{site_id}-SNOW-FCST",
                    type="snowstorm",
                    severity=severity,
                    site_id=site_id,
                    site_name=site.site_name,
                    message=(
                        f"Forecast: Heavy snowfall {round(snow, 1)} cm/h expected "
                        f"in ~{h}h. Panel accumulation risk."
                    ),
                    value=round(snow, 2),
                    threshold=SNOW_THRESHOLD_CM,
                    unit="cm/h",
                    timestamp=ts,
                    is_forecast=True,
                    forecast_eta_hours=h,
                ))

            # ── Heavy rain ────────────────────────────────────
            key = f"{site_id}-RAIN"
            if (wcode in HEAVY_RAIN_CODES or precip > RAIN_THRESHOLD_MM) and key not in active_keys and key not in found:
                found.add(key)
                severity = "critical" if precip > 25.0 else "high"
                alerts.append(WeatherAlert(
                    id=f"{site_id}-RAIN-FCST",
                    type="heavy_rain",
                    severity=severity,
                    site_id=site_id,
                    site_name=site.site_name,
                    message=(
                        f"Forecast: Heavy rain {round(precip, 1)} mm/h expected "
                        f"in ~{h}h. Flooding and soiling risk."
                    ),
                    value=round(precip, 2),
                    threshold=RAIN_THRESHOLD_MM,
                    unit="mm/h",
                    timestamp=ts,
                    is_forecast=True,
                    forecast_eta_hours=h,
                ))

    alerts.sort(key=lambda a: (_SEVERITY_ORDER.get(a.severity, 99), a.forecast_eta_hours))
    return alerts
