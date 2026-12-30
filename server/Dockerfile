FROM python:3.14-slim-trixie AS base
COPY --from=ghcr.io/astral-sh/uv:0.14.0 /uv /usr/local/bin/uv
ENV PYTHONUNBUFFERED=1 \
    PYTHONDONTWRITEBYTECODE=1 \
    UV_LINK_MODE=copy \
    UV_PYTHON_DOWNLOADS=never \
    UV_PROJECT_ENVIRONMENT=/opt/venv \
    PATH="/opt/venv/bin:$PATH"
WORKDIR /app
RUN useradd --create-home --uid 1000 henry
# 코드보다 먼저 복사해, 패키지가 그대로면 설치를 다시 하지 않는다.
COPY pyproject.toml uv.lock ./

# 개발용: 검사 도구를 포함하고, 코드는 compose.yaml에서 연결한다.
FROM base AS dev
RUN uv sync --locked
USER henry
CMD ["python", "manage.py", "runserver", "0.0.0.0:8000"]

# 배포용: 실행에 필요한 것만 담는다.
FROM base AS prod
RUN uv sync --locked --no-dev
COPY . .
# settings.py가 요구하는 값을 이 명령에만 임시로 넣는다. 실제 값은 실행할 때 받는다.
RUN DJANGO_SECRET_KEY=build DATA_GO_KR_KEY=build POSTGRES_HOST=build POSTGRES_PASSWORD=build \
    python manage.py collectstatic --noinput
USER henry
# 기상청의 응답을 기다리는 동안에도 다른 요청을 처리하도록 스레드를 여러 개 둔다.
CMD ["gunicorn", "config.wsgi", "--bind", "0.0.0.0:8000", "--workers", "2", "--threads", "4", "--no-control-socket"]
