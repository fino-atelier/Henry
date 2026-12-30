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
kubectl -n henry rollout restart deploy/server
```

## 살펴보기

```sh
kubectl -n henry get pods                # 상태
kubectl -n henry logs -l app=server      # 로그
kubectl -n henry describe pod <이름>     # 켜지지 않을 때 이유
```

## 잠깐 끄기와 다시 켜기

```sh
kubectl -n henry scale deploy/server statefulset/db --replicas=0
kubectl apply -k k8s
```

`kubectl delete -k k8s`는 연습용 DB의 데이터까지 모두 지웁니다.
