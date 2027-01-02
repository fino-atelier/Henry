"""알림에 넣는 행동요령. 정부가 안내한 내용을 줄여 쓴 것이라, 원문을 확인하고 고친다.

2027-01-03에 대조한 원문
- 국민안전24(행정안전부, 옛 국민재난안전포털)의 행동요령: 아래에 없는 모든 종류
  safekorea.go.kr/safekorea-kor/acts/nacts/action-guide.do?category=<종류>&menuSn=4
  종류: strongWind, heavyRain, coldWave, heavySnow, typhoon, yellowDust, heatWave,
  forestFires(건조), earthQuake, tsunami(지진해일), tidalWave(폭풍해일)
- 풍랑: 기상청 weather.go.kr/w/hazard/safety-guide/wind-wave.do
- 폭염중대경보: 기상청 weather.go.kr/w/hazard/heatwave/safety-guide.do
- 열대야: 기상청 안내서 testweather.kma.go.kr/w/resources/pdf/heat_wave_night_brochure.pdf
- 건조의 담배: 산림청의 산불방지 국민행동요령 korea.kr, newsId=148975969 (2026-12-31 확인)
"""

from alerts.models import WarningReport

Kind, Level = WarningReport.Kind, WarningReport.Level

WARNING_ACTIONS = {
    Kind.STRONG_WIND: "야외활동을 줄이고, 나무와 전신주, 유리창 근처를 피하세요.",
    Kind.HEAVY_RAIN: "외출을 줄이고 하천변과 지하차도에 가지 마세요. "
    "건물에 물이 조금이라도 차오르면 바로 높은 곳으로 이동하세요.",
    Kind.COLD_WAVE: "야외활동을 줄이고, 나갈 때는 모자, 목도리, 장갑으로 따뜻하게 입으세요.",
    Kind.DRY: "산과 그 근처에서 담배를 피우거나 불을 피우지 말고, "
    "쓰레기나 영농부산물도 태우지 마세요.",
    Kind.STORM_SURGE: "바닷가와 방파제에 가지 마세요. "
    "바닷가 저지대에 있으면 높은 곳으로 대피하세요.",
    Kind.HIGH_SEAS: "바닷가와 방파제에 가지 마세요.",
    Kind.TYPHOON: "외출을 줄이고 창문을 닫은 뒤 유리창에서 떨어져 있으세요. "
    "하천변과 바닷가에 가지 마세요.",
    Kind.HEAVY_SNOW: "외출을 줄이고, 꼭 나가야 하면 대중교통을 이용하세요.",
    Kind.YELLOW_DUST: "창문을 닫고 외출을 줄이세요. 나갈 때는 보호안경과 마스크를 쓰세요.",
    Kind.HEAT_WAVE: "야외활동을 줄이고, 시원한 곳에서 쉬며 물을 자주 마시세요.",
    Kind.TROPICAL_NIGHT: "에어컨이나 선풍기로 실내를 시원하게 하고, "
    "자기 전에 물을 충분히 마시세요. 술과 카페인이 든 음료는 피하세요.",
}
SEVERE_ACTIONS = {
    Kind.HEAT_WAVE: "지금 바로 야외활동을 멈추고, 시원한 곳으로 가서 물을 마시며 쉬세요. "
    "가족과 이웃의 안부도 확인하세요.",
}
# 전국에 보내므로 흔들림을 느끼지 못한 사람도 받는다.
EARTHQUAKE_ACTION = (
    "흔들리면 탁자 아래로 들어가 몸을 보호하고, 멈추면 계단으로 나가 넓은 곳으로 대피하세요."
)
TSUNAMI_ACTION = (
    "바닷가에 있으면 바로 지진해일 대피장소나 높은 곳으로 대피하세요. "
    "파도가 반복되니 특보가 해제될 때까지 돌아가지 마세요."
)


def for_warning(kind, level):
    if level == Level.SEVERE and kind in SEVERE_ACTIONS:
        return SEVERE_ACTIONS[kind]
    return WARNING_ACTIONS[kind]


def choices():
    """수동 발송에서 고르는 특보별 행동요령."""
    result = [(text, Kind(kind).label) for kind, text in WARNING_ACTIONS.items()]
    result += [
        (text, Kind(kind).label + Level.SEVERE.label) for kind, text in SEVERE_ACTIONS.items()
    ]
    return result
