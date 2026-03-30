#!/usr/bin/env python
"""Django entry point — manage.py

Run:
    python manage.py runserver 8000
    python manage.py runserver 8000 --noreload   # single process (no double-scheduler)
"""
import os
import sys


def main():
    os.environ.setdefault("DJANGO_SETTINGS_MODULE", "config.settings")
    try:
        from django.core.management import execute_from_command_line
    except ImportError as exc:
        raise ImportError(
            "Couldn't import Django. Activate the virtual environment:\n"
            "  .venv\\Scripts\\activate  (Windows)\n"
            "  source .venv/bin/activate  (Linux/Mac)\n"
            "Then: pip install -r requirements.txt"
        ) from exc
    execute_from_command_line(sys.argv)


if __name__ == "__main__":
    main()
