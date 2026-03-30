"""
Django settings — Weather Intelligence API.

Environment variables (copy .env.example → .env to configure):
  SECRET_KEY, DEBUG, CORS origins, monitor interval, notifications
"""

import os
from pathlib import Path
from dotenv import load_dotenv

load_dotenv()

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.getenv(
    "SECRET_KEY",
    "django-insecure-weather-intelligence-dev-key-change-in-prod",
)

DEBUG = os.getenv("DEBUG", "True") == "True"

ALLOWED_HOSTS = os.getenv("ALLOWED_HOSTS", "*").split(",")

# ── Applications ──────────────────────────────────────────────
INSTALLED_APPS = [
    # Django core (no admin/auth/sessions — API-only service)
    "django.contrib.contenttypes",
    "django.contrib.staticfiles",
    # Third-party
    "rest_framework",
    "corsheaders",
    # Our app (AppConfig.ready() starts the scheduler)
    "weather_intelligence.apps.WeatherIntelligenceConfig",
]

MIDDLEWARE = [
    "corsheaders.middleware.CorsMiddleware",       # must be first
    "django.middleware.common.CommonMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

ROOT_URLCONF = "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

# ── Database (SQLite — only needed if you add Django admin/auth) ──
DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.sqlite3",
        "NAME": BASE_DIR / "db.sqlite3",
    }
}

# ── CORS ─────────────────────────────────────────────────────
# For production, set CORS_ALLOWED_ORIGINS to your frontend domain.
CORS_ALLOW_ALL_ORIGINS = os.getenv("CORS_ALLOW_ALL", "True") == "True"
CORS_ALLOWED_ORIGINS = [
    "http://localhost:5174",   # Vite dev server
    "http://localhost:3000",
    "http://127.0.0.1:5174",
]
CORS_ALLOW_CREDENTIALS = True

# ── Django REST Framework ─────────────────────────────────────
REST_FRAMEWORK = {
    "DEFAULT_RENDERER_CLASSES": [
        "rest_framework.renderers.JSONRenderer",
        "rest_framework.renderers.BrowsableAPIRenderer",
    ],
    "DEFAULT_PERMISSION_CLASSES": [],
    "DEFAULT_AUTHENTICATION_CLASSES": [],
    # Prevents DRF from importing django.contrib.auth (not in INSTALLED_APPS)
    "UNAUTHENTICATED_USER": None,
}

# ── Static files — serve React build ─────────────────────────
# FRONTEND_STATIC: where Vite outputs the build.
#   npm run build with outDir='../backend/static/frontend' → BASE_DIR/static/
#   Fallback: build went to weather-intelligence/static/ (one level up)
STATIC_URL = "/static/"
_frontend_in_backend = BASE_DIR / "static"
_frontend_beside_backend = BASE_DIR.parent / "static"
STATICFILES_DIRS = [d for d in [_frontend_in_backend, _frontend_beside_backend] if d.exists()]

# ── Internationalisation ──────────────────────────────────────
LANGUAGE_CODE = "en-us"
TIME_ZONE = "UTC"
USE_TZ = True
DEFAULT_AUTO_FIELD = "django.db.models.BigAutoField"

# Prevent Django from issuing 301 redirects for URLs without trailing slashes
APPEND_SLASH = False

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        # Check both locations: backend/static/frontend/ and ../static/frontend/
        "DIRS": [
            d for d in [
                BASE_DIR / "static" / "frontend",
                BASE_DIR.parent / "static" / "frontend",
            ] if d.exists()
        ],
        "APP_DIRS": True,
        "OPTIONS": {"context_processors": []},
    }
]

# ── Weather monitor settings (read by scheduler & services) ───
MONITOR_INTERVAL_MINUTES = int(os.getenv("MONITOR_INTERVAL_MINUTES", "10"))
ALERT_COOLDOWN_MINUTES   = int(os.getenv("ALERT_COOLDOWN_MINUTES",   "60"))

# ── Notification settings ─────────────────────────────────────
EMAIL_NOTIFICATIONS_ENABLED = os.getenv("EMAIL_ENABLED",    "false").lower() == "true"
SLACK_ENABLED               = os.getenv("SLACK_ENABLED",    "false").lower() == "true"
WHATSAPP_ENABLED            = os.getenv("WHATSAPP_ENABLED", "false").lower() == "true"

EMAIL_FROM         = os.getenv("EMAIL_FROM",         "alerts@weather-intel.local")
EMAIL_TO           = os.getenv("EMAIL_TO",           "")
EMAIL_SMTP_HOST    = os.getenv("EMAIL_SMTP_HOST",    "smtp.gmail.com")
EMAIL_SMTP_PORT    = int(os.getenv("EMAIL_SMTP_PORT", "587"))
EMAIL_SMTP_USER    = os.getenv("EMAIL_SMTP_USER",    "")
EMAIL_SMTP_PASS    = os.getenv("EMAIL_SMTP_PASS",    "")

SLACK_WEBHOOK_URL  = os.getenv("SLACK_WEBHOOK_URL",  "")

WHATSAPP_ACCOUNT_SID = os.getenv("WHATSAPP_ACCOUNT_SID", "")
WHATSAPP_AUTH_TOKEN  = os.getenv("WHATSAPP_AUTH_TOKEN",  "")
WHATSAPP_FROM        = os.getenv("WHATSAPP_FROM",        "")
WHATSAPP_TO          = os.getenv("WHATSAPP_TO",          "")
