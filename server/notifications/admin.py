from django.contrib import admin, messages
from django.core.exceptions import PermissionDenied
from django.db.models import Count, Q
from django.shortcuts import redirect
from django.template.response import TemplateResponse
from django.urls import reverse
from unfold.admin import ModelAdmin
from unfold.decorators import display

from alerts.admin import ReadOnlyAdmin
from weather.regions import REGIONS

from . import push
from .forms import ManualForm
from .models import AutoSend, Device, Notification, Source
from .wording import RULES, TEMPLATES

Trigger = Notification.Trigger


def _region_name(region_id):
    region = REGIONS.get(region_id)
    if not region:
        return region_id
    return region.name if region.name == region.province else f"{region.province} {region.name}"


def _area_names(region_ids):
    """시군구를 모두 골랐으면 '서울특별시 전체'로 줄인다."""
    provinces = {}
    for region in REGIONS.values():
        provinces.setdefault(region.province, []).append(region.id)
    names = []
    for province, ids in provinces.items():
        if len(ids) > 1 and region_ids.issuperset(ids):
            names.append(f"{province} 전체")
        else:
            names += [_region_name(id) for id in ids if id in region_ids]
    return dict.fromkeys(names)


@admin.register(Notification)
class NotificationAdmin(ReadOnlyAdmin):
    list_display = ["created_at", "source", "title", "colored_trigger", "recipients", "status"]
    list_filter = ["source", "trigger", "created_at"]
    search_fields = ["title", "body"]
    search_help_text = "제목과 내용으로 찾기"
    fields = [
        "created_at",
        "source",
        "trigger",
        "created_by",
        "title",
        "body",
        "alarm",
        "area",
        "magnitude",
        "recipients",
        "status",
    ]
    readonly_fields = ["created_at", "area", "status"]
    list_select_related = ["created_by"]

    def get_queryset(self, request):
        waiting = Count("deliveries", filter=Q(deliveries__ticket=""))
        return super().get_queryset(request).annotate(waiting=waiting)

    def has_add_permission(self, request):
        return ModelAdmin.has_add_permission(self, request)

    @display(
        description="보낸 방법",
        ordering="trigger",
        label={Trigger.AUTO: "info", Trigger.MANUAL: "warning", Trigger.TEST: "success"},
    )
    def colored_trigger(self, notification):
        return notification.trigger, notification.get_trigger_display()

    @display(description="상태")
    def status(self, notification):
        parts = []
        if notification.waiting:
            parts.append(f"{notification.waiting}대 보내는 중")
        if notification.delivered:
            parts.append(f"{notification.delivered}대에 보냄")
        if notification.error:
            parts.append(f"보내지 못함: {notification.error}")
        empty = "기록만 남김" if notification.recipients else "받을 휴대폰 없음"
        return ", ".join(parts) or empty

    @display(description="지역")
    def area(self, notification):
        if notification.nationwide:
            return "전국"
        return ", ".join(_area_names(set(notification.regions)))

    def add_view(self, request, form_url="", extra_context=None):
        """수동 발송. 쓰기, 받을 휴대폰 수 확인, 보내기의 순서로 진행한다."""
        if not self.has_add_permission(request):
            raise PermissionDenied
        form = ManualForm(request.POST or None)
        step = request.POST.get("step")
        preview = None
        if request.method == "POST" and form.is_valid() and step != "edit":
            preview = form.build(Trigger.MANUAL, request.user)
            if step == "send":
                notification, created = Notification.issue(
                    **{
                        field.name: getattr(preview, field.name)
                        for field in Notification._meta.concrete_fields
                        if field.name not in ("id", "created_at")
                    },
                )
                if created:
                    self.log_addition(request, notification, "수동 발송")
                if not notification.recipients:
                    messages.warning(request, "받을 휴대폰이 없어 기록만 남겼습니다.")
                elif created:
                    text = f"{notification.recipients}대에 보내기 시작했습니다."
                    messages.success(request, f"{text} 새로고침하면 상태가 바뀝니다.")
                else:
                    messages.info(request, "이미 보낸 알림이라 다시 보내지 않았습니다.")
                return redirect(
                    reverse("admin:notifications_notification_change", args=[notification.pk])
                )
            if step == "test":
                test = form.build(Trigger.TEST, request.user)
                test.save()
                self.log_addition(request, test, "시험 발송")
                self._send_test(request, test)
        testers = Device.objects.filter(is_tester=True).count()
        context = {
            **self.admin_site.each_context(request),
            "title": "수동 발송",
            "form": form,
            "media": self.media + form.media,
            "preview": preview,
            "rules": RULES,
            "templates": [
                {
                    "source": Source(template.source).label if template.source else "모든 종류",
                    "label": template.label,
                    "title": template.title,
                    "body": " ".join(template.body),
                    "auto": template.auto,
                }
                for template in TEMPLATES.values()
            ],
            "template_texts": {
                key: {
                    "source": template.source,
                    "title": template.title,
                    "body": " ".join(template.body),
                    "alarm": template.alarm,
                }
                for key, template in TEMPLATES.items()
            },
            "preview_area": preview and self.area(preview),
            "testers": testers,
        }
        return TemplateResponse(request, "admin/send_notification.html", context)

    def _send_test(self, request, test):
        if not test.recipients:
            messages.warning(
                request,
                "시험용 휴대폰이 없습니다. 휴대폰 메뉴에서 내 휴대폰을 시험용으로 정하세요.",
            )
            return
        waiting = push.confirm(test, push.send(test))
        if test.error:
            messages.error(request, f"시험 알림을 보내지 못했습니다. {test.error}")
        if test.delivered:
            text = f"{test.delivered}대에 시험 알림을 보냈습니다."
            if waiting:
                text += " Apple이 받았는지는 아직 확인하지 못했습니다."
            messages.success(request, text)


@admin.register(AutoSend)
class AutoSendAdmin(ModelAdmin):
    list_display = ["source", "enabled"]
    list_display_links = None
    list_editable = ["enabled"]

    def has_add_permission(self, request):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


@admin.register(Device)
class DeviceAdmin(ModelAdmin):
    """휴대폰의 설정은 앱에서만 바꾼다. 여기서는 시험용으로 정하거나 지운다."""

    list_display = [
        "__str__",
        "region_name",
        "warnings",
        "earthquakes",
        "min_magnitude",
        "tsunamis",
        "is_tester",
    ]
    list_filter = ["is_tester", "warnings", "earthquakes", "tsunamis"]
    fields = [
        "is_tester",
        "region_name",
        "warnings",
        "earthquakes",
        "min_magnitude",
        "tsunamis",
        "created_at",
        "updated_at",
    ]
    readonly_fields = fields[1:]

    def has_add_permission(self, request):
        return False

    @display(description="지역")
    def region_name(self, device):
        return _region_name(device.region) or "고르지 않음"
