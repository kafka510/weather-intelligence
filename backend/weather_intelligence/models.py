"""
No Django ORM models — all weather data is fetched live from Open-Meteo
and stored in the in-memory cache in services/weather_service.py.

If you want to persist historical weather readings to a database,
add models here and use Django migrations.
"""
