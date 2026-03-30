"""
WSGI config for Weather Intelligence.

Run with gunicorn:
    gunicorn config.wsgi:application --bind 0.0.0.0:8000 --workers 1
"""

import os
from django.core.wsgi import get_wsgi_application

os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
application = get_wsgi_application()
