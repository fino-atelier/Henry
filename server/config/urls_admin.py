"""관리자 화면까지 있는 서버의 주소. settings.py의 DJANGO_ADMIN으로 켠다."""

from django.contrib import admin
from django.urls import path

from .urls import urlpatterns as public

urlpatterns = [path("admin/", admin.site.urls), *public]
