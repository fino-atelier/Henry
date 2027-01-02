"""비밀번호처럼 환경마다 다른 값은 환경 변수로 받는다. 빠지면 서버가 켜지지 않는다."""

import os
from pathlib import Path

from django.templatetags.static import static
from django.urls import reverse_lazy

BASE_DIR = Path(__file__).resolve().parent.parent

SECRET_KEY = os.environ["DJANGO_SECRET_KEY"]
# 공공데이터포털 인증키. 기상청 API에 쓴다.
DATA_GO_KR_KEY = os.environ["DATA_GO_KR_KEY"]
# 지진을 몇 초마다 확인할지. 하루 한도를 모든 서버가 나눠 쓰므로 한 곳에서만 켠다. 0이면 끈다.
EARTHQUAKE_CHECK_SECONDS = int(os.environ.get("EARTHQUAKE_CHECK_SECONDS") or 0)
# 오류 화면에 내부 정보가 보이므로 개발할 때만 켠다.
DEBUG = os.environ.get("DJANGO_DEBUG") == "1"
ALLOWED_HOSTS = [host for host in os.environ.get("DJANGO_ALLOWED_HOSTS", "").split(",") if host]
# 서버 앞의 중계 서버가 주소를 바꿀 때, 로그인 요청을 믿을 수 있는 주소. Codespaces에서 쓴다.
CSRF_TRUSTED_ORIGINS = [
    origin for origin in os.environ.get("DJANGO_CSRF_TRUSTED_ORIGINS", "").split(",") if origin
]

INSTALLED_APPS = [
    "accounts",
    "alerts",
    "notifications",
    "weather",
    # 관리자 화면의 디자인. django.contrib.admin보다 먼저 와야 그 화면을 대신한다.
    "unfold",
    "django.contrib.admin",
    "django.contrib.auth",
    "django.contrib.contenttypes",
    "django.contrib.sessions",
    "django.contrib.messages",
    "django.contrib.staticfiles",
    "django.contrib.humanize",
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
        "DIRS": [BASE_DIR / "templates"],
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
# unfold에는 한국어가 없어 따로 번역한다.
LOCALE_PATHS = [BASE_DIR / "locale"]
FORMAT_MODULE_PATH = "config.formats"

STATIC_URL = "static/"
STATICFILES_DIRS = [BASE_DIR / "static"]
# 배포용 이미지를 만들 때 collectstatic이 여기에 모은다.
STATIC_ROOT = BASE_DIR / "staticfiles"
STORAGES = {
    "default": {"BACKEND": "django.core.files.storage.FileSystemStorage"},
    "staticfiles": {"BACKEND": "whitenoise.storage.CompressedStaticFilesStorage"},
}


def _menu(title, icon, model):
    """볼 권한이 있는 관리자에게만 보이는 메뉴."""
    app, name = model.split(".")
    return {
        "title": title,
        "icon": icon,
        "link": reverse_lazy(f"admin:{app}_{name}_changelist"),
        "permission": lambda request: request.user.has_perm(f"{app}.view_{name}"),
    }


# 관리자 화면의 디자인. 아이콘 이름은 fonts.google.com/icons에서 찾는다.
UNFOLD = {
    "SITE_TITLE": "Henry Django 관리",
    "SITE_HEADER": "Henry Django",
    "SITE_SUBHEADER": "관리 화면",
    "SITE_URL": None,
    "SITE_ICON": lambda request: static("henry/icon.svg"),
    "SITE_FAVICONS": [
        {
            "rel": "icon",
            "type": "image/svg+xml",
            "href": lambda request: static("henry/icon.svg"),
        }
    ],
    "LOGIN": {"image": lambda request: static("henry/login.svg")},
    # 개발용과 배포 연습용은 자료와 계정이 달라, 어느 쪽인지 화면 위에 보여준다.
    "ENVIRONMENT": [os.environ.get("HENRY_ENVIRONMENT"), "info" if DEBUG else "warning"]
    if os.environ.get("HENRY_ENVIRONMENT")
    else None,
    "DASHBOARD_CALLBACK": "alerts.dashboard.add_summary",
    "THEME_BASE": "stone",
    "COLORS": {
        # 500은 로고의 테라코타, 600은 앱의 강조색(mobile/src/colors.ts)이다.
        "primary": {
            "50": "#fdf5f1",
            "100": "#fae8e0",
            "200": "#f4d0c1",
            "300": "#ebb19a",
            "400": "#e2927a",
            "500": "#d97757",
            "600": "#b9512f",
            "700": "#9a4126",
            "800": "#7c3521",
            "900": "#652e1f",
            "950": "#35170d",
        },
    },
    "SIDEBAR": {
        "navigation": [
            {
                "items": [
                    {"title": "홈", "icon": "home", "link": reverse_lazy("admin:index")},
                ],
            },
            {
                "title": "경보",
                "items": [
                    _menu("기상특보", "thunderstorm", "alerts.warningreport"),
                    _menu("지진", "earthquake", "alerts.earthquakereport"),
                    _menu("지진해일", "tsunami", "alerts.tsunamireport"),
                    _menu("자료 확인", "sync", "alerts.sourcecheck"),
                ],
            },
            {
                "title": "알림",
                "items": [
                    {
                        "title": "수동 발송",
                        "icon": "send",
                        "link": reverse_lazy("admin:notifications_notification_add"),
                        "permission": lambda request: request.user.has_perm(
                            "notifications.add_notification"
                        ),
                    },
                    {
                        **_menu("발송 기록", "history", "notifications.notification"),
                        # 수동 발송의 주소가 이 주소로 시작해, 그대로 두면 둘 다 고른 것처럼 보인다.
                        "active": lambda request: (
                            "/notifications/notification/" in request.path
                            and not request.path.endswith("/add/")
                        ),
                    },
                    _menu("자동 발송", "autorenew", "notifications.autosend"),
                    _menu("휴대폰", "smartphone", "notifications.device"),
                ],
            },
            {
                "title": "관리자",
                "items": [
                    _menu("계정", "person", "accounts.user"),
                    _menu("권한 그룹", "group", "auth.group"),
                ],
            },
        ],
    },
}
