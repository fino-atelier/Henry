#!/usr/bin/env bash
# Codespaces에서 Henry를 켜고, 휴대폰으로 찍을 QR코드를 보여 준다.
set -euo pipefail
cd "$(dirname "$0")/.."

if [ -z "${CODESPACE_NAME:-}" ]; then
  echo "GitHub Codespaces에서만 쓰는 스크립트입니다."
  exit 1
fi

missing=()
for name in DATA_GO_KR_KEY DJANGO_SECRET_KEY POSTGRES_PASSWORD EXPO_TOKEN; do
  [ -n "${!name:-}" ] || missing+=("$name")
done
if [ ${#missing[@]} -gt 0 ]; then
  echo "비밀 값이 없습니다: ${missing[*]}"
  echo "https://github.com/settings/codespaces 에 추가한 뒤 Codespace를 멈췄다가 다시 켜세요."
  exit 1
fi

docker compose up -d --build

# 공개한 포트는 Codespace를 다시 켜면 비공개로 돌아가므로 매번 연다.
if ! gh codespace ports visibility 8001:public -c "$CODESPACE_NAME"; then
  echo "8001번 포트를 직접 공개해 주세요: 포트 탭 → 8001 길게 누르기 → 포트 표시 유형 → Public"
fi

echo "앱을 준비하고 있습니다. 처음에는 몇 분 걸릴 수 있습니다."
since=$(docker inspect -f '{{.State.StartedAt}}' "$(docker compose ps -q mobile)")
for _ in $(seq 150); do
  logs=$(docker compose logs --no-log-prefix --since "$since" mobile 2>&1)
  # 터널은 보안 연결이라 주소가 exps://로 시작한다.
  if grep -qE "exps?://" <<<"$logs"; then
    grep -E "▄|█|▀|exps?://" <<<"$logs"
    echo "Expo Go로 QR코드를 찍으세요. 작업이 끝나면 Codespace를 멈추세요."
    exit 0
  fi
  sleep 2
done

echo "$logs" | tail -20
echo "앱이 켜지지 않았습니다. 위 기록을 확인하세요."
exit 1
