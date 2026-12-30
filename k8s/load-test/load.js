// 1초에 보내는 요청 수를 단계마다 늘려, 서버가 어디까지 감당하는지 잰다.
import exec from "k6/execution";
import http from "k6/http";

const RATES = __ENV.RATES.split(",").map(Number);
const SECONDS = 10;
// 앞 단계에서 밀린 요청이 다음 단계의 결과에 섞이지 않게 쉰다.
const REST_SECONDS = 3;
// 쉬던 서버는 처음 몇 초 동안 느리다. 결과에 넣지 않는 요청을 먼저 보낸다.
const WARM_UP_SECONDS = 5;
// 이보다 느리면 감당하지 못한 것으로 본다. 요청 100개 중 95개가 이 시간 안에 끝나야 한다.
const MAX_P95_MS = 500;

// 앱이 가장 자주 부르고, 서버가 할 일도 가장 많은 주소
const URL = "http://server:8080/v1/weather/KR-1111000000";
const PARAMS = { headers: { Host: "localhost" }, timeout: "10s" };

const scenarios = {
  warm_up: {
    executor: "constant-arrival-rate",
    rate: 30,
    duration: `${WARM_UP_SECONDS}s`,
    gracefulStop: `${REST_SECONDS}s`,
    preAllocatedVUs: 50,
  },
};
const thresholds = {};
RATES.forEach((rate, index) => {
  const name = `rate_${rate}`;
  scenarios[name] = {
    executor: "constant-arrival-rate",
    rate,
    duration: `${SECONDS}s`,
    startTime: `${WARM_UP_SECONDS + REST_SECONDS + index * (SECONDS + REST_SECONDS)}s`,
    gracefulStop: `${REST_SECONDS}s`,
    // 답을 기다리는 요청이 이만큼 쌓이면 더 보내지 않는다. 컴퓨터가 멈추지 않게 한다.
    preAllocatedVUs: 200,
  };
  // 결과를 단계별로 나눠 받으려면 기준을 적어야 한다.
  thresholds[`http_req_duration{scenario:${name}}`] = [`p(95)<${MAX_P95_MS}`];
  thresholds[`http_req_failed{scenario:${name}}`] = ["rate==0"];
  thresholds[`http_reqs{scenario:${name}}`] = ["count>=0"];
});

export const options = {
  scenarios,
  thresholds,
  // 휴대폰마다 새로 연결하는 것과 같게 한다.
  noConnectionReuse: true,
};

export function setup() {
  // 기상청 자료를 미리 받아 둔다. 시험하는 동안에는 저장한 자료만 쓰므로 하루 한도를 쓰지 않는다.
  const { status } = http.get(URL, { ...PARAMS, timeout: "60s" });
  if (status !== 200) {
    exec.test.abort(`날씨를 받지 못해 시험하지 않습니다. (HTTP ${status})`);
  }
}

export default function () {
  http.get(URL, PARAMS);
}

export function handleSummary({ metrics }) {
  const lines = ["", "보낸 요청/초  끝난 요청/초  중간값(ms)  95%(ms)  실패(%)  결과"];
  let best = 0;
  let passing = true;
  for (const rate of RATES) {
    const of = (metric) => metrics[`${metric}{scenario:rate_${rate}}`]?.values;
    const duration = of("http_req_duration");
    const done = of("http_reqs")?.count ?? 0;
    const failed = of("http_req_failed")?.rate ?? 1;
    // 요청을 제때 보내지 못했으면 서버가 밀린 것이다.
    const ok = done >= rate * SECONDS * 0.99 && failed === 0 && duration["p(95)"] < MAX_P95_MS;
    passing = passing && ok;
    if (passing) best = rate;
    lines.push(
      [
        String(rate).padStart(11),
        (done / SECONDS).toFixed(1).padStart(12),
        (duration?.med ?? 0).toFixed(0).padStart(10),
        (duration?.["p(95)"] ?? 0).toFixed(0).padStart(8),
        (failed * 100).toFixed(1).padStart(8),
        ok ? "  감당함" : "  넘침",
      ].join(" "),
    );
  }
  lines.push("", best ? `감당한 최대: 1초에 ${best}개` : "첫 단계부터 넘쳤습니다. 다른 프로그램이 바쁘지 않을 때 다시 재 보세요.", "");
  return { stdout: lines.join("\n") };
}
