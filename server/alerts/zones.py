"""기상특보를 발표하는 구역. 앱에서 고르는 시군구와 나뉘는 방식이 다르다.

구역 코드는 기상청 활용가이드(2026년 11월), 구역에 속한 시군구는 날씨누리의 특보구역 표에서 옮겼다.
한 시군구가 여러 구역으로 나뉘면(파주시 등) 그 구역 모두에 넣었다.
바다의 구역은 넣지 않았다.
"""

import json
from collections import defaultdict
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Zone:
    code: str
    name: str
    # weather/regions.json의 id
    regions: tuple[str, ...]


ZONES = {
    item["code"]: Zone(item["code"], item["name"], tuple(item["regions"]))
    for item in json.loads(Path(__file__).with_name("zones.json").read_text(encoding="utf-8"))
}

ZONES_BY_REGION = defaultdict(list)
for _zone in ZONES.values():
    for _region_id in _zone.regions:
        ZONES_BY_REGION[_region_id].append(_zone)
