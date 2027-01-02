from django.urls import path

from alerts import views as alerts
from notifications import views as notifications
from weather import views as weather

from . import health

urlpatterns = [
    path("healthz", health.live),
    path("readyz", health.ready),
    path("v1/regions", weather.regions),
    path("v1/weather/<str:region_id>", weather.weather),
    path("v1/earthquakes", alerts.earthquakes),
    path("v1/device", notifications.device),
    path("v1/warnings/<str:region_id>", alerts.warnings),
]
