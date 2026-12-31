# Mac에서 Kubernetes 연습하기

Docker Desktop의 Settings → Kubernetes에서 Kubernetes(Kubeadm)를 켠 뒤, 저장소 맨 위 폴더에서 실행합니다. Compose와 DB를 따로 쓰므로 함께 켜 두어도 됩니다.

## 처음 올리기

```sh
docker build --target prod -t henry-server:dev server
kubectl config use-context docker-desktop
kubectl apply -f k8s/namespace.yaml
kubectl -n henry create secret generic henry --from-env-file=.env
kubectl apply -k k8s
kubectl -n henry rollout status deploy/server
```

http://localhost:8080/readyz 에서 `{"status": "ok"}`가 나오면 성공입니다.

## 새 버전으로 바꾸기

```sh
docker build --target prod -t henry-server:dev server
kubectl -n henry delete job migrate
kubectl apply -k k8s
kubectl -n henry rollout restart deploy/server deploy/alerts
```

## 살펴보기

```sh
kubectl -n henry get pods                # 상태
kubectl -n henry logs -l app=server      # 로그
kubectl -n henry describe pod <이름>     # 켜지지 않을 때 이유
```

## 그래프와 로그 보기 (Grafana)

처음 한 번만 올립니다. 비밀번호는 무작위로 만들어집니다.

```sh
kubectl apply -f k8s/monitoring/namespace.yaml
kubectl -n monitoring create secret generic grafana --from-literal=admin-password="$(openssl rand -hex 16)"
kubectl apply -k k8s/monitoring
```

볼 때마다 이 명령을 켜 두고 http://localhost:3000 을 엽니다. 이 Mac에서만 접속됩니다.

```sh
kubectl -n monitoring port-forward svc/grafana 3000
```

사용자 이름은 `admin`이고, 비밀번호는 이 명령으로 봅니다.

```sh
kubectl -n monitoring get secret grafana -o jsonpath='{.data.admin-password}' | base64 -d; echo
```

화면 위쪽의 **로그**와 **서버 상태** 버튼으로 두 대시보드를 오갑니다. 숫자는 15일, 로그는 14일 동안 보관합니다.

대시보드를 고치려면 `k8s/monitoring/`의 `henry.json`(서버 상태)이나 `logs.json`(로그)을 바꾸고 `kubectl apply -k k8s/monitoring`을 다시 실행합니다.

## Kubernetes 상태 보기 (Headlamp)

`kubectl apply -k k8s/monitoring`을 하면 Grafana와 함께 올라갑니다. 볼 때마다 이 명령을 켜 두고 http://localhost:4466 을 엽니다.

```sh
kubectl -n monitoring port-forward svc/headlamp 4466
```

로그인할 때는 비밀번호 대신 8시간 동안 쓸 수 있는 토큰을 씁니다. 아래 명령은 토큰을 화면에 보여주지 않고 바로 복사합니다(Mac). VS Code 안의 브라우저 말고 Safari나 Chrome에서 붙여 넣습니다.

```sh
kubectl -n monitoring create token viewer --duration=8h | tr -d '\n' | pbcopy
```

보기 전용이라 바꾸거나 지울 수 없고, 비밀 값(Secret)도 보이지 않습니다. 바꿀 때는 `kubectl`을 씁니다.

## 부하 시험

서버가 1초에 요청을 몇 개까지 감당하는지 잽니다. 1분쯤 걸리고, 그동안 Mac이 느려질 수 있습니다. 실제 이용자가 쓰는 서버에서는 하지 않습니다.

```sh
kubectl -n henry delete job load-test --ignore-not-found
kubectl apply -k k8s/load-test
kubectl -n henry wait --for=jsonpath='{.status.ready}'=1 job/load-test --timeout=2m
kubectl -n henry logs -f job/load-test
```

- 요청의 95%가 0.5초 안에 끝나고 실패가 없으면 감당한 것으로 봅니다. 단계는 `k8s/load-test/job.yaml`의 `RATES`에서 바꿉니다.
- 기상청은 시작할 때만 최대 4번 호출합니다. 시험 중에는 저장해 둔 자료를 씁니다.
- 이 Mac에서는 2026-12-30에 여러 번 재는 동안 1초 80개까지는 늘 감당했습니다. 100~120개는 Mac이 얼마나 바쁜지에 따라 결과가 달랐습니다. 요청이 늘면 CPU 사용이 크게 늘고 메모리는 거의 그대로입니다.
- 서버를 바꾸거나 코드가 크게 바뀌면 다시 재서 `k8s/monitoring/henry.json`의 `capacity`를 고칩니다. 대시보드의 "지금 몇 %"가 이 숫자를 100%로 봅니다.

## 잠깐 끄기와 다시 켜기

```sh
kubectl -n henry scale deploy/server deploy/alerts statefulset/db --replicas=0
kubectl -n monitoring scale deploy/grafana deploy/alloy deploy/headlamp statefulset/prometheus statefulset/loki --replicas=0
```

```sh
kubectl apply -k k8s
kubectl apply -k k8s/monitoring
```

`kubectl delete -k k8s`는 연습용 DB의 데이터까지 모두 지웁니다.
