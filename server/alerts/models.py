from datetime import timedelta

from django.db import models
from django.db.models import F, Q


class WarningReport(models.Model):
    """기상청이 한 구역에 특보를 발표하거나 해제한 기록. 받은 그대로 쌓고 지우지 않는다."""

    class Kind(models.TextChoices):
        STRONG_WIND = "strong_wind", "강풍"
        HEAVY_RAIN = "heavy_rain", "호우"
        COLD_WAVE = "cold_wave", "한파"
        DRY = "dry", "건조"
        STORM_SURGE = "storm_surge", "폭풍해일"
        HIGH_SEAS = "high_seas", "풍랑"
        TYPHOON = "typhoon", "태풍"
        HEAVY_SNOW = "heavy_snow", "대설"
        YELLOW_DUST = "yellow_dust", "황사"
        HEAT_WAVE = "heat_wave", "폭염"
        TROPICAL_NIGHT = "tropical_night", "열대야"

    class Level(models.IntegerChoices):
        ADVISORY = 1, "주의보"
        WARNING = 2, "경보"
        SEVERE = 3, "중대경보"

    class Action(models.TextChoices):
        ISSUED = "issued", "발표"
        LIFTED = "lifted", "해제"
        EXTENDED = "extended", "연장"
        CORRECTED = "corrected", "정정"
        CHANGED = "changed", "변경 발표"
        CHANGE_LIFTED = "change_lifted", "변경 해제"

    zone = models.CharField("구역 코드", max_length=10)
    zone_name = models.CharField("구역", max_length=50)
    kind = models.CharField("종류", max_length=20, choices=Kind)
    level = models.PositiveSmallIntegerField("강도", choices=Level)
    action = models.CharField("내용", max_length=20, choices=Action)
    issued_at = models.DateTimeField("발표 시각")
    # 기상청이 달마다 1부터 붙이는 발표 번호
    number = models.PositiveIntegerField("발표 번호")
    # 발표하면 starts_at, 해제하면 ends_at만 있다. 둘 다 아직 오지 않은 시각일 수 있다.
    starts_at = models.DateTimeField("발효 시각", null=True, blank=True)
    ends_at = models.DateTimeField("해제 시각", null=True, blank=True)
    cancelled = models.BooleanField("취소됨", default=False)
    received_at = models.DateTimeField("받은 시각", auto_now_add=True)

    class Meta:
        verbose_name = "기상특보"
        verbose_name_plural = "기상특보"
        ordering = ["-issued_at", "-number", "zone"]
        constraints = [
            models.UniqueConstraint(
                fields=["zone", "kind", "issued_at", "number", "action"],
                name="unique_warning_report",
            )
        ]

    def __str__(self):
        return (
            f"{self.zone_name} {self.get_kind_display()}{self.get_level_display()} "
            f"{self.get_action_display()}"
        )

    @classmethod
    def in_force(cls, now):
        """발효 중이거나 발효될 특보. 주의보가 곧 경보로 바뀌면 둘 다 돌려준다."""
        valid = cls.objects.filter(cancelled=False)
        latest = _latest(valid)
        # 이미 발효된 것 가운데 마지막. 해제한 기록도 넣어야 끝난 특보를 다시 보여주지 않는다.
        started = _latest(valid.exclude(starts_at__gt=now))
        return cls.objects.filter(
            # 해제를 미리 발표했으면 그 시각까지는 발효 중이다.
            Q(pk__in=started) & (Q(ends_at=None) | Q(ends_at__gt=now))
            | Q(pk__in=latest, starts_at__gt=now)
        )

    @classmethod
    def lifted_between(cls, start, now):
        """start부터 지금까지 끝난 특보. 단계가 바뀌어 이어지는 특보는 넣지 않는다."""
        started = cls.objects.filter(cancelled=False).exclude(starts_at__gt=now)
        return cls.objects.filter(pk__in=_latest(started), ends_at__gt=start, ends_at__lte=now)


def _latest(reports):
    """구역과 종류마다 마지막 발표 하나씩."""
    return (
        reports
        # 같은 발표에 해제와 발표가 함께 있으면 해제 시각이 없는 발표를 따른다.
        .order_by("zone", "kind", "-issued_at", "-number", F("ends_at").desc(nulls_first=True))
        .distinct("zone", "kind")
        .values("pk")
    )


class SourceCheck(models.Model):
    """자료를 마지막으로 제대로 확인한 시각. 특보가 없는 것과 확인하지 못한 것을 구분한다."""

    source = models.CharField("자료", max_length=20, primary_key=True)
    checked_at = models.DateTimeField("확인한 시각")

    # 1분마다 확인하므로, 이만큼 지났으면 여러 번 이어서 실패한 것이다.
    LATE = timedelta(minutes=5)

    class Meta:
        verbose_name = "자료 확인"
        verbose_name_plural = "자료 확인"

    def __str__(self):
        return self.source

    def is_late(self, now):
        return now - self.checked_at > self.LATE
