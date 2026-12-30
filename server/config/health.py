"""서버 상태 확인. Kubernetes가 이 주소로 재시작할지, 요청을 보낼지 판단한다."""

import logging

from django.db import DatabaseError, connection
from django.http import JsonResponse
from django.views.decorators.cache import never_cache
from django.views.decorators.http import require_safe

logger = logging.getLogger(__name__)


@never_cache
@require_safe
def live(request):
    """서버가 켜져 있는지. DB 장애로 서버까지 재시작되지 않도록 DB는 보지 않는다."""
    return JsonResponse({"status": "ok"})


@never_cache
@require_safe
def ready(request):
    """요청을 처리할 수 있는지. DB에 연결되어야 한다."""
    try:
        with connection.cursor() as cursor:
            cursor.execute("SELECT 1")
    except DatabaseError:
        # 자세한 원인은 로그에만 남기고 응답에는 넣지 않는다.
        logger.exception("데이터베이스에 연결할 수 없음")
        return JsonResponse({"status": "unavailable"}, status=503)
    return JsonResponse({"status": "ok"})
