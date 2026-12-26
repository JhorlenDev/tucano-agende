from .base import *  # noqa: F401,F403
from .base import env_bool

DEBUG = env_bool("DJANGO_DEBUG", True)

# Em dev a API chega pelo rewrite do Next (Host = backend:8000); o Next envia X-Forwarded-Host
# com o host real (ex.: 127.0.0.1:3010), usado nas URLs absolutas de mídia.
USE_X_FORWARDED_HOST = True
