"""관리자 첫 화면의 특보 지도. 구역의 모양인 map.json은 build_map.py로 만든다."""

import json
from collections import Counter, defaultdict
from datetime import timedelta
from pathlib import Path

from django.utils import timezone

from .models import WarningReport
from .zones import ZONES

SHAPES = json.loads(Path(__file__).with_name("map.json").read_text(encoding="utf-8"))
# 해제된 특보는 이만큼만 지도에 남긴다.
LIFTED_FOR = timedelta(hours=6)

# 한 구역에 여럿이면 앞의 것을 칠한다. 예보는 빗금 방향이 달라 다른 색과 겹쳐 칠한다.
STATES = {"warning": "경보", "advisory": "주의보", "upcoming": "예보", "lifted": "해제"}


def build(now, kind=None):
    """kind를 고르면 그 종류의 특보만 칠한다."""
    entries = [(report, _state(report, now)) for report in WarningReport.in_force(now)]
    entries += [
        (report, "lifted") for report in WarningReport.lifted_between(now - LIFTED_FOR, now)
    ]
    order = list(STATES)
    entries.sort(key=lambda entry: (order.index(entry[1]), -entry[0].level, entry[0].kind))
    kinds = {report.kind for report, _ in entries}

    by_zone = defaultdict(list)
    for report, state in entries:
        if kind is None or report.kind == kind:
            by_zone[report.zone].append((report, state))

    zones, counts = [], Counter()
    for code, shape in SHAPES["zones"].items():
        states = [state for _, state in by_zone[code]]
        counts.update(set(states))
        zones.append(
            {
                "code": code,
                "name": ZONES[code].name,
                "shape": shape,
                "fill": next((state for state in states if state != "upcoming"), None),
                "upcoming": "upcoming" in states,
                "lines": [_describe(report, state) for report, state in by_zone[code]],
            }
        )
    return {
        "width": SHAPES["width"],
        "height": SHAPES["height"],
        "borders": SHAPES["borders"],
        "zones": zones,
        "legend": [(state, label, counts[state]) for state, label in STATES.items()],
        "kinds": [(value, label) for value, label in WarningReport.Kind.choices if value in kinds],
        "kind": kind,
        "lifted_hours": int(LIFTED_FOR.total_seconds() // 3600),
    }


def _state(report, now):
    if report.starts_at and report.starts_at > now:
        return "upcoming"
    return "warning" if report.level >= WarningReport.Level.WARNING else "advisory"


def _describe(report, state):
    label = f"{report.get_kind_display()}{report.get_level_display()}"
    if state == "upcoming":
        return f"{label} · {_time(report.starts_at)} 발효 예정"
    if state == "lifted":
        return f"{label} · {_time(report.ends_at)} 해제됨"
    if report.ends_at:
        return f"{label} · {_time(report.ends_at)} 해제 예정"
    return f"{label} · 발효 중"


def _time(time):
    local = timezone.localtime(time)
    return f"{local.month}월 {local.day}일 {local:%H:%M}"
