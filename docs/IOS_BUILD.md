# iPhone에 개발용 앱 설치하기

Expo Go 대신 Henry 앱을 TestFlight로 설치합니다. 푸시 알림처럼 Expo Go에서 쓸 수 없는 기능을 시험할 때 필요합니다. Mac에 Xcode가 없어도 되고, iPhone의 개발자 모드를 켜지 않아도 됩니다.

## 다시 빌드해야 할 때

- TestFlight에 올린 지 90일이 지나 앱이 만료됐을 때
- 네이티브 코드가 있는 패키지를 추가하거나 버전을 올렸을 때
- `mobile/app.json`의 아이콘, 시작 화면, 권한, 플러그인을 바꿨을 때

화면과 동작을 고친 것은 개발 서버에서 바로 반영되므로 빌드하지 않습니다.

## 빌드하고 올리기

앱 컨테이너를 켠 상태에서 Mac의 터미널에 입력합니다.

```sh
docker exec -it -e EAS_NO_VCS=1 henry-mobile-1 npx eas-cli@latest build --platform ios --profile development --auto-submit
```

- `EAS_NO_VCS=1`은 컨테이너에 git이 없어서 필요합니다. git을 찾을 수 없다는 경고는 무시합니다.
- Apple 계정의 비밀번호와 인증 번호는 터미널에만 입력합니다. 인증서와 키는 Expo가 보관하며 저장소에 넣지 않습니다.
- 빌드 번호는 자동으로 올라갑니다.

Apple의 처리가 끝나면 iPhone의 TestFlight에서 설치하거나 업데이트합니다.

## 앱 열기

1. Mac과 iPhone을 같은 Wi-Fi에 연결합니다.
2. 아래 명령으로 나온 QR코드를 iPhone의 기본 카메라로 찍습니다.

   ```sh
   docker logs henry-mobile-1 2>&1 | grep -E "▄|█"
   ```

3. 로컬 네트워크 접근을 물으면 허용합니다.

Expo Go에 저장한 기록은 이 앱으로 옮겨지지 않습니다. Codespaces에서는 계속 Expo Go를 씁니다.
