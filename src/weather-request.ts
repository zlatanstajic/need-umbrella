// Bound the complete fetch + JSON body read, even if a transport ignores abort.
export var REQUEST_TIMEOUT_MS = 15000;

export class RequestTimeoutError extends Error {
  constructor() {
    super("Request timed out");
    this.name = "RequestTimeoutError";
  }
}

export function requestJson<T>(url: string, signal?: AbortSignal,
    httpError?: (status: number) => string): Promise<T> {
  return new Promise<T>(function (resolve, reject) {
    var controller = new AbortController();
    var settled = false;
    var timer: number | null = null;

    function cleanup(): void {
      if (timer !== null) { window.clearTimeout(timer); }
      if (signal) { signal.removeEventListener("abort", abort); }
    }

    function fail(error: unknown): void {
      if (settled) { return; }
      settled = true;
      cleanup();
      reject(error);
    }

    function abort(): void {
      fail(new DOMException("Request cancelled", "AbortError"));
      controller.abort();
    }

    if (signal && signal.aborted) { abort(); return; }
    if (signal) { signal.addEventListener("abort", abort); }
    timer = window.setTimeout(function () {
      fail(new RequestTimeoutError());
      controller.abort();
    }, REQUEST_TIMEOUT_MS);

    try {
      fetch(url, { signal: controller.signal })
        .then(function (response) {
          if (settled) { throw new DOMException("Request cancelled", "AbortError"); }
          if (!response.ok) {
            throw new Error(httpError ? httpError(response.status) : "HTTP " + response.status);
          }
          return response.json() as Promise<T>;
        })
        .then(function (value) {
          if (settled) { return; }
          settled = true;
          cleanup();
          resolve(value);
        }, fail);
    } catch (error) {
      fail(error);
    }
  });
}

export class LatestRequestCoordinator {
  private version = 0;
  private controller: AbortController | null = null;

  begin(): number {
    this.cancel();
    this.controller = new AbortController();
    return this.version;
  }

  get signal(): AbortSignal | undefined {
    return this.controller ? this.controller.signal : undefined;
  }

  cancel(): void {
    this.version += 1;
    if (this.controller) { this.controller.abort(); }
    this.controller = null;
  }

  isCurrent(token: number): boolean {
    return token === this.version;
  }

  runIfCurrent(token: number, callback: () => void): boolean {
    if (!this.isCurrent(token)) { return false; }
    callback();
    return true;
  }

  runErrorIfCurrent(token: number, preserveExisting: boolean, callback: () => void): boolean {
    if (preserveExisting) { return false; }
    return this.runIfCurrent(token, callback);
  }
}
