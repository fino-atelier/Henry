from django.contrib import admin
from django.urls import path

from . import health

urlpatterns = [
    path("admin/", admin.site.urls),
    path("healthz", health.live),
    path("readyz", health.ready),
]
