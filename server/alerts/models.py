import re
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


class EarthquakeReport(models.Model):
    """기상청의 지진 통보문. 한 지진에 속보, 조기경보, 정보가 차례로 나온다."""

    class Type(models.IntegerChoices):
        OVERSEAS = 2, "국외 지진정보"
        DOMESTIC = 3, "국내 지진정보"
        DOMESTIC_UPDATE = 5, "국내 지진정보(재통보)"
        ON_SITE = 10, "지진현장경보"
        DOMESTIC_EARLY = 11, "국내 지진조기경보"
        OVERSEAS_EARLY = 12, "국외 지진조기경보"
        FLASH = 14, "지진속보"

    OVERSEAS_TYPES = (Type.OVERSEAS, Type.OVERSEAS_EARLY)
    # 분석을 마친 통보문. 나머지는 자동으로 계산해 빨리 낸 것이라 값이 바뀔 수 있다.
    ANALYZED_TYPES = (Type.OVERSEAS, Type.DOMESTIC, Type.DOMESTIC_UPDATE)

    type = models.PositiveSmallIntegerField("통보 종류", choices=Type)
    issued_at = models.DateTimeField("발표 시각")
    # 기상청이 달마다 1부터 붙이는 발표 번호
    number = models.PositiveIntegerField("발표 번호")
    occurred_at = models.DateTimeField("발생 시각", db_index=True)
    latitude = models.FloatField("위도")
    longitude = models.FloatField("경도")
    place = models.CharField("위치", max_length=200)
    magnitude = models.FloatField("규모", null=True, blank=True)
    depth = models.FloatField("깊이(km)", null=True, blank=True)
    intensity = models.CharField("진도", max_length=1000, blank=True)
    remarks = models.CharField("참고사항", max_length=2000, blank=True)
    correction = models.CharField("수정사항", max_length=1000, blank=True)
    received_at = models.DateTimeField("받은 시각", auto_now_add=True)

    class Meta:
        verbose_name = "지진"
        verbose_name_plural = "지진"
        ordering = ["-issued_at", "-number"]
        constraints = [
            models.UniqueConstraint(
                fields=["type", "issued_at", "number"], name="unique_earthquake_report"
            )
        ]

    def __str__(self):
        return f"{self.place} 규모 {self.magnitude}"

    @classmethod
    def recent_domestic(cls, since):
        """since 뒤에 일어난 국내 지진. 지진마다 마지막 통보문 하나씩, 최근 지진부터 돌려준다."""
        latest = []
        reports = cls.objects.filter(occurred_at__gte=since).exclude(type__in=cls.OVERSEAS_TYPES)
        # 마지막 통보문부터 보면서, 이미 있는 지진의 이전 통보문은 건너뛴다.
        for report in reports.order_by("-issued_at", "-number"):
            if not any(report.is_same_quake(other) for other in latest):
                latest.append(report)
        return sorted(latest, key=lambda report: report.occurred_at, reverse=True)

    def is_same_quake(self, other):
        """통보문에는 지진의 번호가 없다. 다시 분석하면 시각과 위치가 조금 바뀐다."""
        return (
            abs(self.occurred_at - other.occurred_at) <= timedelta(seconds=20)
            and abs(self.latitude - other.latitude) <= 0.5
            and abs(self.longitude - other.longitude) <= 0.5
        )


class TsunamiReport(models.Model):
    """기상청의 지진해일 통보문."""

    class Type(models.IntegerChoices):
        ADVISORY = 1, "주의보"
        WARNING = 2, "경보"
        LIFTED = 3, "해제"

    # 기상청이 3일 치만 주므로, 이보다 오래되면 해제됐는지 확인할 수 없다.
    MAX_AGE = timedelta(days=3)

    type = models.PositiveSmallIntegerField("종류", choices=Type)
    issued_at = models.DateTimeField("발표 시각")
    number = models.PositiveIntegerField("참조 번호")
    area = models.CharField("해당 지역", max_length=2000, blank=True)
    starts_at = models.DateTimeField("발효 시각")
    occurred_at = models.DateTimeField("지진 발생 시각")
    place = models.CharField("지진 위치", max_length=200, blank=True)
    magnitude = models.FloatField("지진 규모", null=True, blank=True)
    content = models.CharField("내용", max_length=2000, blank=True)
    remarks = models.CharField("당부사항", max_length=2000, blank=True)
    received_at = models.DateTimeField("받은 시각", auto_now_add=True)

    class Meta:
        verbose_name = "지진해일"
        verbose_name_plural = "지진해일"
        ordering = ["-issued_at", "-number"]

    def __str__(self):
        return f"지진해일 {self.get_type_display()} {self.area}"

    @classmethod
    def in_force(cls, now):
        """발효 중인 통보문과 그 지역. 해제된 지역만 빼므로, 확실하지 않으면 계속 보여준다."""
        current = {}
        for report in cls.objects.filter(issued_at__gt=now - cls.MAX_AGE).order_by(
            "issued_at", "number", "pk"
        ):
            areas = report.areas()
            if report.type == cls.Type.LIFTED:
                for area in areas or list(current):
                    current.pop(area, None)
            else:
                current.update(dict.fromkeys(areas or ["해안"], report))
        result = {}
        for area, report in current.items():
            result.setdefault(report.pk, (report, []))[1].append(area)
        return sorted(
            result.values(), key=lambda pair: (pair[0].type, pair[0].issued_at), reverse=True
        )

    def areas(self):
        """'남해안, 강원(속초, 고성)'을 괄호 밖의 쉼표에서 나눈다."""
        parts = re.split(r",(?![^()]*\))", self.area)
        return [part.strip() for part in parts if part.strip()]


class SourceCheck(models.Model):
    """자료를 마지막으로 제대로 확인한 시각. 특보가 없는 것과 확인하지 못한 것을 구분한다."""

    class Source(models.TextChoices):
        WARNINGS = "kma_warnings", "기상특보"
        EARTHQUAKES = "kma_earthquakes", "지진"
        TSUNAMIS = "kma_tsunamis", "지진해일"

    source = models.CharField("자료", max_length=20, primary_key=True, choices=Source)
    checked_at = models.DateTimeField("확인한 시각", null=True, blank=True)
    # watch_alerts가 켜질 때 적는다. 0이면 이 서버에서는 확인하지 않는다.
    interval = models.PositiveIntegerField("확인 주기(초)", default=60)

    class Meta:
        verbose_name = "자료 확인"
        verbose_name_plural = "자료 확인"

    def __str__(self):
        return self.get_source_display()

    @classmethod
    def mark(cls, source, now):
        cls.objects.update_or_create(source=source, defaults={"checked_at": now})

    @classmethod
    def late_sources(cls, sources, now):
        """믿을 수 없을 만큼 오래 확인하지 못한 자료. 확인을 꺼 둔 자료도 들어간다."""
        checks = cls.objects.in_bulk(sources)
        return [source for source in sources if source not in checks or checks[source].is_late(now)]

    def is_late(self, now):
        # 여러 번 이어서 실패했을 때만 늦은 것으로 본다.
        limit = timedelta(seconds=max(self.interval * 5, 120))
        return not self.interval or not self.checked_at or now - self.checked_at > limit
