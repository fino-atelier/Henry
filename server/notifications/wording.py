"""알림 문구의 템플릿. 자동 발송과 수동 발송이 함께 쓰므로, 문구는 여기서만 고친다.

[위치] 같은 빈칸을 자동 발송은 통보문의 값으로, 수동 발송은 관리자가 채운다.
"""

import re
from dataclasses import dataclass

from .actions import EARTHQUAKE_ACTION, TSUNAMI_ACTION
from .models import Notification, Source

RULES = (
    "제목에는 무슨 일인지만 짧게 씁니다. 예: 한파경보, 규모 3.4 지진",
    "내용은 언제, 어디서, 무슨 일인지를 먼저 쓰고, 바로 뒤에 행동요령을 씁니다.",
    "행동요령은 정해 둔 문구를 그대로 씁니다. 정부가 안내하지 않은 행동을 권하지 않습니다.",
    "'~해요'로 쓰고, 느낌표와 이모지는 쓰지 않습니다.",
    "기상청이 발표한 것만 씁니다. 짐작이나 피해를 예상하는 말은 쓰지 않습니다.",
    "바뀔 수 있는 값이면 바뀔 수 있다고 씁니다.",
    "잘못 보냈으면 '정정'이나 '취소' 템플릿으로 바로 알립니다.",
)


@dataclass(frozen=True)
class Template:
    label: str
    title: str
    # 문장마다 나눈다. 채울 값이 없는 문장은 뺀다.
    body: tuple[str, ...]
    # 비어 있으면 어느 종류에나 쓴다.
    source: str = ""
    auto: bool = True
    # 해제나 정정처럼 급하지 않은 알림은 일반 알림 소리로 보낸다.
    alarm: bool = True


TEMPLATES = {
    "warning": Template(
        "특보 발효 중",
        "[특보]",
        ("고른 지역에 [특보]가 내려져 지금 발효 중이에요.", "[행동요령]"),
        Source.WARNINGS,
    ),
    "warning_upcoming": Template(
        "특보 발효 예정",
        "[특보]",
        ("고른 지역에 [특보]가 내려졌어요.", "[발효 시각]부터 발효돼요.", "[행동요령]"),
        Source.WARNINGS,
    ),
    "warning_lifted": Template(
        "특보 해제",
        "[특보] 해제",
        ("고른 지역의 [특보]가 해제됐어요.",),
        Source.WARNINGS,
        auto=False,
        alarm=False,
    ),
    "earthquake": Template(
        "지진",
        "규모 [규모] 지진",
        ("[발생 시각] [위치]에서 지진이 났어요.", EARTHQUAKE_ACTION, "[진도]"),
        Source.EARTHQUAKES,
    ),
    "earthquake_flash": Template(
        "지진 속보",
        "규모 [규모] 지진",
        (
            "[발생 시각] [위치]에서 지진이 났어요.",
            EARTHQUAKE_ACTION,
            "자동으로 분석한 속보라 바뀔 수 있어요.",
            "[진도]",
        ),
        Source.EARTHQUAKES,
    ),
    "earthquake_unknown": Template(
        "지진 (규모 분석 중)",
        "지진 발생",
        (
            "[발생 시각] [위치]에서 지진이 났어요.",
            EARTHQUAKE_ACTION,
            "규모는 아직 분석하고 있어요.",
            "[진도]",
        ),
        Source.EARTHQUAKES,
    ),
    "tsunami": Template(
        "지진해일 특보",
        "지진해일[단계]",
        ("[해당 지역]에 지진해일[단계]가 내려졌어요.", TSUNAMI_ACTION, "[당부사항]"),
        Source.TSUNAMIS,
    ),
    "tsunami_lifted": Template(
        "지진해일 해제",
        "지진해일 해제",
        ("[해당 지역]의 지진해일 특보가 해제됐어요.", "[당부사항]"),
        Source.TSUNAMIS,
        alarm=False,
    ),
    "correction": Template(
        "정정",
        "정정 안내",
        ("앞서 보낸 '[알림 제목]' 알림을 바로잡아요.", "[바른 내용]"),
        auto=False,
        alarm=False,
    ),
    "cancel": Template(
        "취소",
        "알림 취소 안내",
        ("앞서 보낸 '[알림 제목]' 알림은 잘못 보낸 것이에요.", "불편을 드려 죄송해요."),
        auto=False,
        alarm=False,
    ),
    "test": Template(
        "시험",
        "시험 알림",
        ("알림이 잘 오는지 확인하려고 보냈어요.", "실제 상황이 아니에요."),
        auto=False,
    ),
}

_BLANK = re.compile(r"\[([^\[\]]+)\]")
_NAMES = {
    name
    for template in TEMPLATES.values()
    for name in _BLANK.findall(" ".join((template.title, *template.body)))
}


def write(name, **values):
    """빈칸을 채운 제목과 내용, 경보음을 쓸지. 빈칸의 띄어쓰기는 이름에서 밑줄로 쓴다(발생_시각)."""
    template = TEMPLATES[name]
    values = {key.replace("_", " "): value for key, value in values.items()}

    # 통보문에 [ ]가 들어 있어도 다시 채우지 않도록 한 번만 바꾼다.
    def fill(text):
        return _BLANK.sub(lambda match: values[match[1]], text)

    body = " ".join(
        fill(sentence)
        for sentence in template.body
        if all(values[blank] for blank in _BLANK.findall(sentence))
    )
    limit = Notification._meta.get_field("body").max_length
    return {
        "title": fill(template.title),
        "body": body if len(body) <= limit else body[: limit - 1] + "…",
        "alarm": template.alarm,
    }


def blanks_left(text):
    """수동 발송에서 채우지 않은 빈칸. 템플릿에 없는 [ ]는 글로 본다."""
    return [f"[{name}]" for name in dict.fromkeys(_BLANK.findall(text)) if name in _NAMES]
