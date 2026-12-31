"""고를 수 있는 지역. 기상청 활용가이드(2026년 10월)의 격자표에서 시군구만 옮겼다."""

import json
from dataclasses import dataclass
from pathlib import Path


@dataclass(frozen=True)
class Region:
    # 나라 코드 뒤에 행정구역 코드를 붙인다. 앱에 저장되는 값이라 형식을 바꾸지 않는다.
    id: str
    province: str
    name: str
    # 기상청이 전국을 5km 간격으로 나눈 격자의 번호
    nx: int
    ny: int
    # 기상청 자료에 두 번 나오는 곳은 하나를 목록에서 숨긴다. 이미 고른 앱이 있어 지우지는 않는다.
    listed: bool = True


REGIONS = {
    item["id"]: Region(**item)
    for item in json.loads(Path(__file__).with_name("regions.json").read_text(encoding="utf-8"))
}
