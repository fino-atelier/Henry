# /// script
# requires-python = ">=3.12"
# dependencies = ["contourpy", "numpy", "pillow", "shapely>=2.1"]
# ///
"""관리자 화면의 특보 지도(map.json)를 만든다. 서버는 이 파일을 실행하지 않는다.

특보구역이나 행정구역이 바뀌었을 때만 저장소 맨 위 폴더에서 다시 실행한다.
docker run --rm -v "$PWD/server/alerts:/w" -w /w \
    ghcr.io/astral-sh/uv:0.14.0-python3.14-trixie-slim uv run --script build_map.py

- 구역을 나누는 기준: 날씨누리의 특보구역 표 (2026년 12월)
- 행정동 경계: 통계청 SGIS(공공누리 제1유형), 가공 vuski/admdongkor(CC BY 4.0)
- 고도: Terrain Tiles (registry.opendata.aws/terrain-tiles), 이 지역은 SRTM
"""

import io
import json
import math
import sys
import urllib.request
from collections import defaultdict
from pathlib import Path

import contourpy
import numpy as np
import shapely
from PIL import Image
from shapely.geometry import Point, Polygon, box

BOUNDARIES = (
    "https://raw.githubusercontent.com/vuski/admdongkor/master/"
    "ver20261001/HangJeongDong_ver20261001.geojson"
)
TERRAIN = "https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png"
ZOOM = 10

# 한 시군구가 여러 구역으로 나뉠 때 구역에 속한 읍면동. 적지 않은 읍면동은 남은 한 구역에 넣는다.
DONGS = {
    "L1013710": "문산읍 법원읍 파주읍 적성면 파평면",
    "L1013720": "장단면 군내면 진서면 진동면",
    "L1013830": "이동읍 남사읍 원삼면 백암면",
    "L1013920": "산북면 금사면 흥천면 대신면 세종대왕면",
    "L1014200": "백령면 대청면",
    "L1014300": "연평면",
    "L1014410": "단월면 청운면 양동면 지평면 용문면",
    "L1021920": "삼화동",
    "L1022020": "도계읍 미로면 하장면 노곡면 가곡면 신기면",
    "L1022120": "대포동 노학동",
    "L1022220": "간성읍 수동면",
    "L1022320": "강현면 서면 현북면",
    "L1022420": "진부면 대관령면",
    "L1022520": "연곡면 성산면 왕산면",
    "L1022620": "여량면 임계면 북평면 화암면 사북읍 고한읍",
    "L1022720": "내면",
    "L1022820": "해안면",
    "L1022920": "서화면 북면 기린면 상남면",
    "L1032020": "은하면 결성면 서부면 갈산면 구항면",
    "L1041410": "낭성면 미원면 가덕면 남일면 문의면",
    "L1061520": "위도면",
    "L1061620": "옥도면",
    "L1072620": "조마면 구성면 지례면 부항면 대덕면 증산면",
    "L1072710": "도산면 예안면 녹전면 와룡면 북후면",
    "L1072720": "임동면 길안면 임하면 남선면",
    "L1072820": "수비면 일월면",
    "L1072920": "석포면 소천면 재산면",
    "L1073020": "금강송면",
    "L1073120": "감포읍 문무대왕면 양남면",
    "L1073130": "외동읍 내남면",
    "L1073140": "건천읍 산내면 서면",
    "L1083010": "화개면 청암면 악양면",
    "L1083120": "삼장면 시천면",
    "L1083130": "단성면 신안면 생비량면 신등면",
    "L1083220": "서상면 서하면",
    "L1083310": "주상면 웅양면 고제면 북상면 위천면 가북면",
    "L1083410": "가야면 야로면 묘산면 봉산면 대병면",
    "L1083430": "쌍백면 삼가면 가회면",
    "L1091000": "추자면",
    "L1091310": "한림읍 한경면",
    "L1091330": "구좌읍 우도면",
    "L1091410": "대정읍",
    "L1091430": "성산읍 표선면",
    "L1140210": "다사읍 하빈면",
    "L1170110": "소정면 전의면 전동면 조치원읍",
    "L1181600": "삼산면",
    "L1181720": "낙월면",
    "L1181810": "세지면 봉황면 다도면",
    "L1181920": "석곡면 목사동면 죽곡면",
    "L1182110": "고흥읍 두원면 점암면 과역면 남양면 동강면 대서면",
    "L1182220": "화산면 현산면 송지면 북평면 북일면",
    "L1182420": "일로읍 삼향읍 몽탄면",
    "L1182500": "흑산면",
}
# 읍면동보다 잘게 나뉘어 아래 split_*에서 따로 잘라 내는 구역
CARVED = {
    "L1031920",
    "L1061630",
    "L1090500",
    "L1091340",
    "L1091440",
    "L1182020",
    "L1182320",
}

WIDTH = 1000
# 위도 36도에서 가로와 세로의 비율이 맞게 한다.
ASPECT = math.cos(math.radians(36))
# 화면에서 보이지 않을 만큼 작은 섬이나 구역은 이 반지름의 원으로 키운다.
MIN_RADIUS = 4


def main():
    here = Path(__file__).parent
    zones = json.loads((here / "zones.json").read_text(encoding="utf-8"))
    # 이미 받은 파일이 있으면 그 경로를 넘긴다.
    source = Path(sys.argv[1]).read_bytes() if len(sys.argv) > 1 else download(BOUNDARIES)
    shapes, provinces = assign(zones, json.loads(source)["features"])
    split_islands(shapes)
    split_by_height(shapes)
    missing = [zone["name"] for zone in zones if shapes.get(zone["code"], Point()).is_empty]
    if missing:
        sys.exit(f"모양이 없는 구역: {missing}")
    result = draw(shapes, provinces)
    text = json.dumps(result, ensure_ascii=False, indent=0, separators=(",", ":"))
    (here / "map.json").write_text(text + "\n", encoding="utf-8")
    print(f"구역 {len(shapes)}개, {len(text) // 1024}KB")


def download(url):
    with urllib.request.urlopen(url, timeout=120) as response:  # noqa: S310
        return response.read()


def assign(zones, features):
    """행정동을 구역별로 모아 합친다."""
    by_region = defaultdict(list)
    for zone in zones:
        for region in zone["regions"]:
            by_region[region].append(zone["code"])

    dongs, provinces, used = defaultdict(list), {}, set()
    for feature in features:
        info = feature["properties"]
        # 옆 동네와 맞닿은 점이 정확히 겹치도록 좌표를 같은 격자에 맞춘다.
        shape = shapely.set_precision(shapely.geometry.shape(feature["geometry"]), 1e-6)
        name = info["adm_nm"].split()[-1]
        codes = [c for c in by_region[f"KR-{info['sgg']}00000"] if c not in CARVED]
        named = [code for code in codes if name in DONGS.get(code, "").split()]
        rest = [code for code in codes if code not in DONGS]
        chosen = named or rest
        if len(chosen) != 1:
            sys.exit(f"구역을 정할 수 없는 읍면동: {info['adm_nm']} {info['sgg']} {chosen}")
        dongs[chosen[0]].append(shape)
        provinces[chosen[0]] = info["sidonm"]
        used.add((chosen[0], name))
    for code, names in DONGS.items():
        for name in names.split():
            if (code, name) not in used:
                print(f"경계 자료에 없는 읍면동: {code} {name}")
    return {code: shapely.union_all(parts) for code, parts in dongs.items()}, provinces


def split_islands(shapes):
    """읍면의 일부 섬만 다른 구역인 곳. 위치로 고른다."""

    def move(source, target, area):
        parts = shapely.get_parts(shapes[source])
        inside = [part for part in parts if area.contains(part.representative_point())]
        if not inside:
            print(f"경계 자료에 없는 섬: {target}")
            return
        shapes[source] = shapely.union_all([part for part in parts if part not in inside])
        shapes[target] = shapely.union_all([shapes.get(target, Polygon()), *inside])

    # 보령시 오천면의 원산도, 삽시도, 외연도 등
    move("L1031910", "L1031920", box(125.9, 36.15, 126.449, 36.42))
    # 군산시 옥도면 어청도
    move("L1061620", "L1061630", box(125.9, 36.0, 126.05, 36.2))
    # 완도군 청산면 여서도
    move("L1182310", "L1182320", box(126.8, 33.9, 127.0, 34.05))
    # 강화군 서도면 우도
    move("L1010900", "L1014300", box(125.9, 37.5, 126.1, 37.7))


def split_by_height(shapes):
    jeju = shapely.box(126.1, 33.1, 127.0, 33.62)
    middle, high = above(jeju, 200), above(jeju, 600)
    north, south = ("L1091310", "L1091320", "L1091330"), ("L1091410", "L1091420", "L1091430")
    # 우도에는 200m를 넘는 곳이 없다.
    shapes["L1090500"] = shapely.union_all([shapes[c] for c in north + south]) & high
    for codes, target in ((north, "L1091340"), (south, "L1091440")):
        shapes[target] = (shapely.union_all([shapes[c] for c in codes]) & middle) - high
        for code in codes:
            shapes[code] = shapes[code] - middle

    # 구례는 북쪽 지리산 자락의 300m 이상. 섬진강 남쪽인 문척면과 간전면은 모두 평지에 든다.
    gurye = shapes["L1182010"]
    highland = above(shapely.box(*gurye.bounds), 300)
    river = shapely.LineString([(127.3, 35.19), (127.5, 35.185), (127.7, 35.17)])
    south_side = Polygon([*river.coords, (127.7, 35.0), (127.3, 35.0)])
    shapes["L1182020"] = (gurye & highland) - south_side
    shapes["L1182010"] = gurye - shapes["L1182020"]


def above(area, height):
    """area에서 해발고도가 height 이상인 곳."""
    size = 256 * 2**ZOOM

    def pixel(lon, lat):
        y = (1 - math.asinh(math.tan(math.radians(lat))) / math.pi) / 2
        return (lon + 180) / 360 * size, y * size

    west, south, east, north = area.bounds
    (left, top), (right, bottom) = pixel(west, north), pixel(east, south)
    columns = range(int(left // 256), int(right // 256) + 1)
    rows = range(int(top // 256), int(bottom // 256) + 1)
    grid = np.vstack([np.hstack([heights(x, y) for x in columns]) for y in rows])
    # 산비탈의 자잘한 굴곡은 지도에서 보이지 않으므로 고르게 편다.
    kernel = np.ones(7) / 7
    for axis in (0, 1):
        grid = np.apply_along_axis(np.convolve, axis, grid, kernel, mode="same")

    x = (np.arange(grid.shape[1]) + 0.5 + columns[0] * 256) / size * 360 - 180
    y = np.arange(grid.shape[0]) + 0.5 + rows[0] * 256
    y = np.degrees(np.arctan(np.sinh(math.pi * (1 - 2 * y / size))))
    contours = contourpy.contour_generator(x, y, grid, fill_type="OuterOffset")
    polygons = []
    for points, offsets in zip(*contours.filled(height, 9999), strict=True):
        rings = [points[a:b] for a, b in zip(offsets[:-1], offsets[1:], strict=True)]
        polygon = shapely.make_valid(Polygon(rings[0], rings[1:]))
        # 외딴 봉우리 하나하나는 빼고 큰 덩어리만 남긴다.
        if polygon.area > 1e-4:
            polygons.append(polygon)
    return shapely.set_precision(shapely.union_all(polygons), 1e-6)


def heights(x, y):
    image = Image.open(io.BytesIO(download(TERRAIN.format(z=ZOOM, x=x, y=y)))).convert("RGB")
    red, green, blue = np.moveaxis(np.asarray(image, dtype=float), 2, 0)
    return red * 256 + green + blue / 256 - 32768


def draw(shapes, provinces):
    west, south, east, north = shapely.union_all(list(shapes.values())).bounds
    margin = MIN_RADIUS * 2
    scale = (WIDTH - margin * 2) / ((east - west) * ASPECT)
    height = (north - south) * scale + margin * 2

    def project(points):
        x = (points[:, 0] - west) * ASPECT * scale + margin
        y = (north - points[:, 1]) * scale + margin
        return np.column_stack([x, y])

    codes = sorted(shapes)
    projected = [polygonal(shapely.transform(shapes[code], project)) for code in codes]
    # 맞닿은 구역의 경계를 똑같이 줄여, 사이에 틈이 생기지 않게 한다.
    simple = shapely.coverage_simplify(projected, 1.2)
    paths = {}
    outlines = defaultdict(list)
    for code, original, shape in zip(codes, projected, simple, strict=True):
        parts = [part for part in shapely.get_parts(shape) if part.area > 3]
        # 잘라 낸 구역은 같은 시군의 첫 구역과 도가 같다.
        neighbor = "L1091310" if code == "L1090500" else code[:6] + "10"
        outlines[provinces.get(code) or provinces[neighbor]].extend(parts)
        if sum(part.area for part in parts) < math.pi * MIN_RADIUS**2:
            parts.append(original.representative_point().buffer(MIN_RADIUS, 4))
        if code == "L1072100":
            # 독도는 작아서 줄이면 사라지므로 반드시 그린다.
            dokdo = max(shapely.get_parts(original), key=lambda part: part.centroid.x)
            parts.append(dokdo.centroid.buffer(MIN_RADIUS, 4))
        paths[code] = path(parts)
    borders = [path(shapely.get_parts(shapely.union_all(parts))) for parts in outlines.values()]
    return {"width": WIDTH, "height": round(height), "borders": borders, "zones": paths}


def polygonal(shape):
    """높이로 자를 때 생긴 선이나 점을 버린다."""
    parts = shapely.get_parts(shapely.make_valid(shape))
    parts = [part for part in shapely.get_parts(parts) if part.geom_type == "Polygon"]
    return shapely.MultiPolygon(parts)


def path(polygons):
    rings = [ring for p in polygons for ring in (p.exterior, *p.interiors)]
    return "".join(
        "M" + "L".join(f"{x:.1f} {y:.1f}".replace(".0", "") for x, y in ring.coords[:-1]) + "Z"
        for ring in rings
    )


if __name__ == "__main__":
    main()
