"""특보와 지진 알림에 쓸 경보음을 만든다. 실행: python3 design/sound/make_warning.py [반복 횟수]

긴급재난문자의 소리와 헷갈리지 않도록 사이렌 같은 소리는 쓰지 않는다.
앱에 들어가는 소리라서, 바꾸면 앱을 다시 빌드해야 한다.
"""

import math
import struct
import sys
import wave
from pathlib import Path

OUTPUT = Path(__file__).parents[2] / "mobile/assets/warning.wav"
RATE = 44_100
# 나무 건반의 배음: (기본음의 몇 배, 크기, 사라지는 빠르기)
WOOD = [(1, 1.0, 5.5), (4, 0.22, 14.0), (9.2, 0.05, 30.0)]
# 올라가는 세 음(Hz)
NOTES = (784, 988, 1175)
NOTE_SECONDS = 0.15
REPEAT_SECONDS = 0.8
TAIL_SECONDS = 1.1


def render(repeats):
    samples = [0.0] * int((REPEAT_SECONDS * (repeats - 1) + 0.3 + TAIL_SECONDS) * RATE)
    for repeat in range(repeats):
        for step, pitch in enumerate(NOTES):
            first = int((repeat * REPEAT_SECONDS + step * NOTE_SECONDS) * RATE)
            for i in range(first, len(samples)):
                t = (i - first) / RATE
                samples[i] += min(1, t / 0.004) * sum(
                    size * math.exp(-decay * t) * math.sin(2 * math.pi * pitch * ratio * t)
                    for ratio, size, decay in WOOD
                )
    fade = int(0.15 * RATE)
    for i in range(fade):
        samples[-1 - i] *= i / fade
    loudest = max(map(abs, samples))
    return [round(sample / loudest * 0.9 * 32_767) for sample in samples]


def save(samples, path):
    with wave.open(str(path), "wb") as file:
        file.setnchannels(1)
        file.setsampwidth(2)
        file.setframerate(RATE)
        file.writeframes(struct.pack(f"<{len(samples)}h", *samples))


if __name__ == "__main__":
    save(render(int(sys.argv[1]) if len(sys.argv) > 1 else 4), OUTPUT)
