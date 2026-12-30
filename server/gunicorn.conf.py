"""배포용 서버의 설정. gunicorn이 시작할 때 저절로 읽는다."""

import os
import tempfile

# 9100은 Prometheus가 숫자를 읽어 가는 포트다. config/metrics.py를 본다.
bind = ["0.0.0.0:8000", "0.0.0.0:9100"]
workers = 2
# 기상청의 응답을 기다리는 동안에도 다른 요청을 처리하도록 스레드를 여러 개 둔다.
threads = 4
control_socket_disable = True

# 프로세스마다 센 숫자를 이 폴더에 적어 서로 합친다.
os.environ["PROMETHEUS_MULTIPROC_DIR"] = tempfile.mkdtemp(prefix="metrics-")
