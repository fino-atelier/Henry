"""비밀번호처럼 환경마다 다른 값은 환경 변수로 받는다. 빠지면 서버가 켜지지 않는다."""

import os
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
# 공공데이터포털 인증키. 기상청 API에 쓴다.
DATA_GO_KR_KEY = os.environ["DATA_GO_KR_KEY"]
# 오류 화면에 내부 정보가 보이므로 개발할 때만 켠다.
DEBUG = os.environ.get("DJANGO_DEBUG") == "1"
ALLOWED_HOSTS = [host for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "").split(",") if host]

INSTALLED_APPS = [
    "accounts",
    "alerts",
    "weather",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
]

MIDDLEWARE = [
    "config.metrics.MetricsMiddleware",
    "config.logs.RequestLogMiddleware",
    "django.middleware.security.SecurityMiddleware",
    # 배포용 서버에서 관리자 화면의 CSS와 이미지를 보낸다.
    "whitenoise.middleware.WhiteNoiseMiddleware",
    "django.contrib.sessions.middleware.SessionMiddleware",
    "django.middleware.common.CommonMiddleware",
    "django.middleware.csrf.CsrfViewMiddleware",
    "django.contrib.auth.middleware.AuthenticationMiddleware",
    "django.contrib.messages.middleware.MessageMiddleware",
    "django.middleware.clickjacking.XFrameOptionsMiddleware",
]

# 관리자 화면은 켠 서버에만 있다. 인터넷이나 Wi-Fi에 여는 서버에서는 켜지 않는다.
ROOT_URLCONF = "config.urls_admin" if os.environ.get("DJANGO_ADMIN") == "1" else "config.urls"
WSGI_APPLICATION = "config.wsgi.application"

TEMPLATES = [
    {
        "BACKEND": "django.template.backends.django.DjangoTemplates",
        "APP_DIRS": True,
        "OPTIONS": {
            "context_processors": [
                "django.template.context_processors.request",
                "django.contrib.auth.context_processors.auth",
                "django.contrib.messages.context_processors.messages",
            ],
        },
    },
]

DATABASES = {
    "default": {
        "ENGINE": "django.db.backends.postgresql",
        "HOST": os.environ["POSTGRES_HOST"],
        "NAME": "henry",
        "USER": "henry",
        "PASSWORD": os.environ["POSTGRES_PASSWORD"],
        # DB가 응답하지 않을 때 요청이 오래 매달리지 않게 한다.
        "OPTIONS": {"connect_timeout": 3},
    }
}

# 서버를 여러 개 띄워도 받아 둔 날씨를 함께 쓰도록 DB에 저장한다.
CACHES = {
    "default": {
        "BACKEND": "django.core.cache.backends.db.DatabaseCache",
        "LOCATION": "cache",
        "OPTIONS": {"MAX_ENTRIES": 20_000},
    }
}

AUTH_USER_MODEL = "accounts.User"
AUTH_PASSWORD_VALIDATORS = [
    {"NAME": f"django.contrib.auth.password_validation.{name}"}
    for name in (
        "UserAttributeSimilarityValidator",
        "MinimumLengthValidator",
        "CommonPasswordValidator",
        "NumericPasswordValidator",
    )
]

LOGGING = {
    "version": 1,
    "disable_existing_loggers": False,
    "formatters": {
        "json": {"()": "config.logs.JsonFormatter"},
        "text": {"format": "%(levelname)s %(name)s: %(message)s"},
    },
    "handlers": {
        # 개발할 때는 사람이 읽기 쉬운 글로 남긴다.
        "console": {"class": "logging.StreamHandler", "formatter": "text" if DEBUG else "json"},
        "null": {"class": "logging.NullHandler"},
    },
    "root": {"handlers": ["console"], "level": "INFO"},
    "loggers": {
        # Django의 기본 설정 대신 위의 console로 모은다.
        "django": {"handlers": [], "level": "INFO", "propagate": True},
        # 요청은 config/logs.py가 남기므로, 여기서는 서버 오류의 원인만 남긴다.
        "django.request": {"level": "ERROR"},
        "django.server": {"handlers": ["null"], "propagate": False},
        # 엉뚱한 주소로 찔러 보는 요청이 많아 원인까지 남기면 로그가 넘친다. 400으로는 남는다.
        "django.security.DisallowedHost": {"handlers": ["null"], "propagate": False},
    },
}

LANGUAGE_CODE = "ko-kr"
# 화면에 보이는 시간대. DB에는 UTC로 저장된다.
TIME_ZONE = "Asia/Seoul"
USE_TZ = True

STATIC_URL = "static/"
# 배포용 이미지를 만들 때 collectstatic이 여기에 모은다.
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}
