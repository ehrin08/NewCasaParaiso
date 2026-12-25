// Every browser request gives up after 15 seconds, so that "Signing in..." cannot hang.
// The library sees a failed fetch, so its own retries still work.

const LIMIT_MS = 15_000;
const NO_BODY = [204, 205, 304];

export function withTimeLimit(fetch: typeof globalThis.fetch): typeof globalThis.fetch {
  return async (input, init) => {
    const controller = new AbortController();
    let timer: ReturnType<typeof setTimeout> | undefined;
    const limit = new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => {
        controller.abort();
        reject(new TypeError('The request took too long.'));
      }, LIMIT_MS);
    });
    // The body is read here too, so that the limit covers it.
    const answer = async () => {
      const response = await fetch(input, { ...init, signal: controller.signal });
      const body = await response.arrayBuffer();
      return new Response(NO_BODY.includes(response.status) ? null : body, {
        status: response.status,
        statusText: response.statusText,
        headers: response.headers,
      });
    };
    try {
      return await Promise.race([answer(), limit]);
    } finally {
      clearTimeout(timer);
    }
  };
}
