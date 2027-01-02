from django.conf import settings
from django.db import models, transaction
from django.utils import timezone

from alerts.models import EarthquakeReport, SourceCheck

Source = SourceCheck.Source
# 앱에서 고를 수 있는 지진 규모(mobile/src/earthquakes/earthquakes.ts)
MAGNITUDES = (2, 3, 4, 5)


class Device(models.Model):
    """알림을 받을 휴대폰. 이용자를 알 수 있는 이름이나 연락처는 저장하지 않는다."""

    token = models.CharField("알림용 주소", max_length=200, unique=True)
    # weather/regions.json의 id. 고르지 않았으면 비어 있고, 기상특보를 받지 않는다.
    region = models.CharField("지역", max_length=20, blank=True)
    warnings = models.BooleanField("기상특보", default=True)
    earthquakes = models.BooleanField("지진", default=True)
    tsunamis = models.BooleanField("지진해일", default=True)
    min_magnitude = models.PositiveSmallIntegerField("지진 규모", default=3)
    is_tester = models.BooleanField(
        "시험용", default=False, help_text="시험 발송은 시험용으로 정한 휴대폰에만 보냅니다."
    )
    created_at = models.DateTimeField("등록한 시각", auto_now_add=True)
    updated_at = models.DateTimeField("바뀐 시각", auto_now=True)

    class Meta:
        verbose_name = "휴대폰"
        verbose_name_plural = "휴대폰"
        ordering = ["-created_at"]

    def __str__(self):
        # 주소를 알면 알림을 보낼 수 있어 끝부분만 보여준다.
        return f"휴대폰 …{self.token[-6:]}"


class AutoSend(models.Model):
    """새 통보문이 오면 저절로 알릴지. 종류마다 하나씩, 마이그레이션이 만든다."""

    source = models.CharField("종류", max_length=20, primary_key=True, choices=Source)
    enabled = models.BooleanField("자동 발송", default=True)

    class Meta:
        verbose_name = "자동 발송"
        verbose_name_plural = "자동 발송"

    def __str__(self):
        return self.get_source_display()


class Notification(models.Model):
    """보내기로 한 알림과 받을 사람의 조건."""

    class Trigger(models.TextChoices):
        AUTO = "auto", "자동"
        MANUAL = "manual", "수동"
        TEST = "test", "시험"

    source = models.CharField("종류", max_length=20, choices=Source)
    trigger = models.CharField("보낸 방법", max_length=10, choices=Trigger)
    title = models.CharField("제목", max_length=50)
    body = models.CharField("내용", max_length=300)
    alarm = models.BooleanField("경보음", default=True)

    nationwide = models.BooleanField("전국", default=False)
    # weather/regions.json의 id. 비어 있다고 전국은 아니다.
    regions = models.JSONField("지역", default=list, blank=True)
    # 고른 규모가 above보다 크고 magnitude 이하인 휴대폰에 보낸다. 규모를 모르면 모두에게 보낸다.
    magnitude = models.FloatField("규모", null=True, blank=True)
    above = models.FloatField("이미 알린 규모", default=0)

    # 같은 일을 두 번 알리지 않게 하는 이름
    event = models.CharField(max_length=150, unique=True, editable=False)
    earthquake = models.ForeignKey(
        EarthquakeReport, models.SET_NULL, null=True, blank=True, editable=False
    )
    recipients = models.PositiveIntegerField("받을 휴대폰 수", default=0)
    created_by = models.ForeignKey(
        settings.AUTH_USER_MODEL,
        models.SET_NULL,
        null=True,
        blank=True,
        verbose_name="보낸 사람",
    )
    created_at = models.DateTimeField("만든 시각", auto_now_add=True)
    # 처음으로 한 대에라도 보낸 시각
    sent_at = models.DateTimeField("보낸 시각", null=True, blank=True)
    delivered = models.PositiveIntegerField("보낸 휴대폰 수", default=0)
    error = models.CharField("보내지 못한 이유", max_length=200, blank=True)
    # 이유마다 몇 대인지. 여러 번에 나눠 보내므로 더해 가며 error를 쓴다.
    failures = models.JSONField(default=dict, blank=True, editable=False)

    class Meta:
        verbose_name = "발송 기록"
        verbose_name_plural = "발송 기록"
        ordering = ["-created_at", "-pk"]

    def __str__(self):
        return self.title

    @classmethod
    def issue(cls, event, **fields):
        """알림을 만들고 받을 휴대폰을 대기 목록에 넣는다. 같은 event는 다시 만들지 않는다."""
        with transaction.atomic():
            notification, created = cls.objects.get_or_create(event=event, defaults=fields)
            if created:
                # 넣는 동안 휴대폰이 지워지지 않게 잠근다.
                devices = notification.devices().order_by("pk").select_for_update(no_key=True)
                rows = [
                    Delivery(notification=notification, device_id=id)
                    for id in devices.values_list("pk", flat=True)
                ]
                Delivery.objects.bulk_create(rows, batch_size=1000)
                notification.recipients = len(rows)
                notification.save(update_fields=["recipients"])
        return notification, created

    @property
    def breaks_focus(self):
        """방해 금지 모드에서도 보여줄지. 바로 행동해야 하는 알림만 그렇게 한다."""
        return self.alarm and self.source in (Source.EARTHQUAKES, Source.TSUNAMIS)

    def devices(self):
        if self.trigger == self.Trigger.TEST:
            return Device.objects.filter(is_tester=True)
        field = {
            Source.WARNINGS: "warnings",
            Source.EARTHQUAKES: "earthquakes",
            Source.TSUNAMIS: "tsunamis",
        }[self.source]
        devices = Device.objects.filter(**{field: True})
        if not self.nationwide:
            devices = devices.filter(region__in=self.regions)
        if self.source == Source.EARTHQUAKES and self.magnitude is not None:
            devices = devices.filter(
                min_magnitude__gt=self.above, min_magnitude__lte=self.magnitude
            )
        return devices


class Delivery(models.Model):
    """알림 하나를 받을 휴대폰 한 대. 결과가 정해지면 지우고, 발송 기록에는 수만 남긴다."""

    notification = models.ForeignKey(Notification, models.CASCADE, related_name="deliveries")
    device = models.ForeignKey(Device, models.CASCADE)
    # Expo가 준 접수 번호. 비어 있으면 아직 보내지 않았다.
    ticket = models.CharField(max_length=100, blank=True)
    attempts = models.PositiveIntegerField(default=0)
    # 이때가 되면 보내거나, 보낸 것은 결과를 확인한다.
    next_at = models.DateTimeField(default=timezone.now, db_index=True)

    class Meta:
        constraints = [
            models.UniqueConstraint(fields=["notification", "device"], name="one_delivery_each")
        ]

    def __str__(self):
        return f"{self.notification} → {self.device}"
