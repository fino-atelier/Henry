# 아이패드에서 작업하기 (GitHub Codespaces)

Mac 없이 브라우저에서 Henry의 앱과 서버를 고치고, 휴대폰으로 확인하는 방법입니다.

## 처음 한 번: 비밀 값 넣기

`.env`는 저장소에 없으므로 [내 계정의 Codespaces 설정](https://github.com/settings/codespaces)에 아래 값을 넣습니다. 접근할 저장소는 Henry만 고릅니다.

| 이름 | 값 |
|---|---|
| `DATA_GO_KR_KEY` | 공공데이터포털의 일반 인증키(Decoding) |
| `DJANGO_SECRET_KEY` | `openssl rand -hex 32`로 만든 값 |
| `POSTGRES_PASSWORD` | 같은 방법으로 만든 다른 값 |
| `EXPO_TOKEN` | [Expo 액세스 토큰](https://expo.dev/settings/access-tokens) |

## 나가기 전: Mac에서

Codespaces는 GitHub에 올라간 것만 볼 수 있습니다. 하던 작업을 커밋하고 푸시합니다.

## 시작하기

1. Henry 저장소의 **Code → Codespaces**에서 작업할 브랜치로 새로 만듭니다. 처음에는 준비에 몇 분 걸립니다. 다음부터는 [목록](https://github.com/codespaces)에서 쓰던 것을 엽니다.
2. 터미널에서 실행합니다.

   ```sh
   bash .devcontainer/start.sh
   ```

3. 휴대폰의 Expo Go로 QR코드를 찍습니다. iPhone은 기본 카메라로 찍어도 됩니다. 휴대폰이 같은 Wi-Fi에 있지 않아도 됩니다.

Codespace를 멈췄다가 다시 켰을 때도 2번부터 합니다.

## Claude Code

터미널에서 `claude`를 실행하고 로그인합니다. Mac에서 나눈 대화와 메모는 넘어오지 않으므로, 이어서 할 일을 짧게 알려 줍니다.

## 관리자 화면

포트 탭에서 8000번의 주소를 열고 뒤에 `/admin`을 붙입니다. 데이터베이스가 Mac과 따로라 처음에는 계정을 만들어야 합니다.

```sh
docker compose exec server python manage.py createsuperuser
```

**8000번 포트는 공개로 바꾸지 않습니다.** 공개하면 누구나 관리자 로그인 화면을 볼 수 있습니다.

## 끝내기

1. 커밋하고 푸시합니다.
2. [목록](https://github.com/codespaces)에서 Codespace를 **Stop**합니다. 브라우저 탭만 닫으면 한동안 켜져 있어 사용 시간이 줄어듭니다.

## 알아 둘 것

- **8001번 포트는 공개됩니다.** 휴대폰이 접속하는 서버이고, 날씨·특보·지진만 보내며 관리자 화면은 없습니다. Codespace를 멈추면 닫힙니다.
- **8001번을 자동으로 열지 못했다고 나오면** 포트 탭에서 8001번을 길게 누르고 포트 표시 유형을 Public으로 바꿉니다.
- **비밀 값을 나중에 추가했다면** Codespace를 멈췄다가 다시 켜야 들어옵니다.
- **Kubernetes와 Grafana는 Mac에서만** 씁니다.
