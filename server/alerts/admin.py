from django.contrib import admin
from django.utils import timezone
from unfold.admin import ModelAdmin
from unfold.decorators import display

from .models import SourceCheck, WarningReport


class ReadOnlyAdmin(ModelAdmin):
    """기상청에서 받은 기록이라 사람이 고치거나 지우지 않는다."""

    def has_add_permission(self, request):
        return False

    def has_change_permission(self, request, obj=None):
        return False

    def has_delete_permission(self, request, obj=None):
        return False


class InForceFilter(admin.SimpleListFilter):
    title = "상태"
    parameter_name = "state"

    def lookups(self, request, model_admin):
        return [("in_force", "지금 발효 중"), ("upcoming", "곧 발효")]

    def queryset(self, request, queryset):
        now = timezone.now()
        in_force = queryset.filter(pk__in=WarningReport.in_force(now).values("pk"))
        if self.value() == "in_force":
            # 해제를 예고한 기록에는 발효 시각이 없다.
            return in_force.exclude(starts_at__gt=now)
        if self.value() == "upcoming":
            return in_force.filter(starts_at__gt=now)
        return queryset


@admin.register(WarningReport)
class WarningReportAdmin(ReadOnlyAdmin):
    list_display = [
        "issued_at",
        "zone_name",
        "kind",
        "colored_level",
        "action",
        "starts_at",
        "ends_at",
        "cancelled_label",
    ]
    list_filter = [InForceFilter, "kind", "level", "action", "issued_at"]
    search_fields = ["zone_name"]
    search_help_text = "구역 이름으로 찾기"

    @display(
        description="강도",
        ordering="level",
        label={
            WarningReport.Level.ADVISORY: "warning",
            WarningReport.Level.WARNING: "danger",
            WarningReport.Level.SEVERE: "danger",
        },
    )
    def colored_level(self, report):
        return report.level, report.get_level_display()

    @display(description="취소", label={"취소됨": "danger"})
    def cancelled_label(self, report):
        return "취소됨" if report.cancelled else ""


@admin.register(SourceCheck)
class SourceCheckAdmin(ReadOnlyAdmin):
    list_display = ["source", "checked_at"]
