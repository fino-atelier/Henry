const TIMEOUT_MS = 15_000;

// Henry 서버에서 받아 온다. 실패하거나 너무 오래 걸리면 오류를 던진다.
export async function getJson<T>(path: string): Promise<T> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
  try {
    const response = await fetch(`${process.env.EXPO_PUBLIC_API_URL}${path}`, {
      signal: controller.signal,
    });
    if (!response.ok) throw new Error(`HTTP ${response.status}`);
    return (await response.json()) as T;
  } finally {
    clearTimeout(timer);
  }
}
