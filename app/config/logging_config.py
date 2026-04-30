"""
app/config/logging_config.py
────────────────────────────
Structured logging configuration.
Call `setup_logging()` once at application startup.
"""
import logging
import logging.config
from app.config.settings import get_settings

LOG_FORMAT = (
    "%(asctime)s | %(levelname)-8s | %(name)s:%(lineno)d | %(message)s"
)

LOGGING_CONFIG: dict = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "standard": {
            "format": LOG_FORMAT,
            "datefmt": "%Y-%m-%d %H:%M:%S",
        },
    },
    "handlers": {
        "console": {
            "class": "logging.StreamHandler",
            "formatter": "standard",
            "stream": "ext://sys.stdout",
        },
    },
    "root": {
        "handlers": ["console"],
        "level": "INFO",
    },
    "loggers": {
        "uvicorn": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "uvicorn.error": {"handlers": ["console"], "level": "INFO", "propagate": False},
        "uvicorn.access": {"handlers": ["console"], "level": "WARNING", "propagate": False},
        "sqlalchemy.engine": {"handlers": ["console"], "level": "WARNING", "propagate": False},
        "aio_pika": {"handlers": ["console"], "level": "WARNING", "propagate": False},
    },
}


def setup_logging() -> None:
    """Apply logging configuration."""
    settings = get_settings()
    LOGGING_CONFIG["root"]["level"] = settings.app_log_level.upper()
    logging.config.dictConfig(LOGGING_CONFIG)
    logging.getLogger(__name__).info(
        "Logging initialised at level %s", settings.app_log_level
    )
