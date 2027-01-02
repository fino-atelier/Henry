const TIMEOUT_MS = 15_000;

// Henry 서버에서 받아 온다. 실패하거나 너무 오래 걸리면 오류를 던진다.
export function getJson<T>(path: string): Promise<T> {
  return request(path, {}, (response) => response.json() as Promise<T>);
}

// Henry 서버에 보낸다. 돌려받는 내용은 없다.
export function sendJson(method: 'PUT' | 'DELETE', path: string, body: object): Promise<void> {
  const headers = { 'Content-Type': 'application/json' };
  return request(path, { method, headers, body: JSON.stringify(body) }, async () => {});
}

async function request<T>(
  path: string,
  options: RequestInit,
  read: (response: Response) => Promise<T>
): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL}${path}`, {
      ...options,
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return await read(response);
  } finally {
    clearTimeout(timer);
  }
}
