import { API_BASE_URL } from '../utils/constants';
export interface SseMessage {
  event: string;
  data: string;
}

export type StreamState = 'connecting' | 'live' | 'reconnecting' | 'closed';

export interface EventStreamOptions {
  // Path relative to the API base URL
  path: string;
  // Send the stored bearer token. Streams that require auth stop (state `closed`) when there is none
  auth?: boolean;
  onMessage: (message: SseMessage) => void;
  onStateChange?: (state: StreamState) => void;
  // Called once when the server refuses the stream permanently (401, 403, 404)
  onRejected?: (status: number) => void;
  minRetryMs?: number;
  maxRetryMs?: number;
  // Injectable for tests
  fetchImpl?: typeof fetch;
}

export const TOKEN_STORAGE_KEY = 'swiftdrop_token';
const PERMANENT_FAILURES = new Set([401, 403, 404]);


export function createSseParser(onMessage: (message: SseMessage) => void, onRetry?: (ms: number) => void) {
  let buffer = '';
  let eventName = '';
  let dataLines: string[] = [];

  const processLine = (line: string) => {
    if (line === '') {
      if (dataLines.length > 0) {
        onMessage({ event: eventName || 'message', data: dataLines.join('\n') });
      }
      eventName = '';
      dataLines = [];
      return;
    }
    if (line.startsWith(':')) {
      return; // comment / heartbeat
    }
    const colon = line.indexOf(':');
    const field = colon === -1 ? line : line.slice(0, colon);
    let value = colon === -1 ? '' : line.slice(colon + 1);
    if (value.startsWith(' ')) {
      value = value.slice(1);
    }
    if (field === 'event') {
      eventName = value;
    } else if (field === 'data') {
      dataLines.push(value);
    } else if (field === 'retry' && /^\d+$/.test(value)) {
      onRetry?.(Number(value));
    }
  };

  return {
    feed(chunk: string) {
      buffer += chunk;
      // A trailing CR may be the first half of a CRLF split across chunks; wait for the next chunk.
      const holdBack = buffer.endsWith('\r') ? 1 : 0;
      const ready = buffer.slice(0, buffer.length - holdBack);
      const lines = ready.split(/\r\n|\r|\n/);
      buffer = lines.pop()! + buffer.slice(buffer.length - holdBack);
      lines.forEach(processLine);
    },
  };
}

// Exponential backoff with jitter, capped: base·2^attempt scaled by a random factor in [0.5, 1)
export function backoffDelay(attempt: number, baseMs: number, maxMs: number, random: () => number = Math.random) {
  const exponential = Math.min(maxMs, baseMs * 2 ** attempt);
  return Math.floor(exponential * (0.5 + random() * 0.5));
}

const sleep = (ms: number, signal: AbortSignal) =>
  new Promise<void>(resolve => {
    if (signal.aborted) return resolve();
    const timer = setTimeout(resolve, ms);
    signal.addEventListener('abort', () => {
      clearTimeout(timer);
      resolve();
    }, { once: true });
  });

// Opens a self-reconnecting stream. Returns a function that closes it
export function openEventStream(options: EventStreamOptions): () => void {
  const {
    path, auth = false, onMessage, onStateChange, onRejected,
    minRetryMs = 1000, maxRetryMs = 30000, fetchImpl = fetch,
  } = options;
  const controller = new AbortController();
  const { signal } = controller;
  let state: StreamState | null = null;
  let serverRetryMs: number | null = null;

  const setState = (next: StreamState) => {
    if (next !== state && !(signal.aborted && next !== 'closed')) {
      state = next;
      onStateChange?.(next);
    }
  };

  //One connection attempt. Resolves to whether to keep reconnecting, and how soon
  const connectOnce = async (): Promise<'stop' | 'retry' | 'retry-now'> => {
    const headers: Record<string, string> = { Accept: 'text/event-stream' };
    if (auth) {
      const token = localStorage.getItem(TOKEN_STORAGE_KEY);
      if (!token) {
        onRejected?.(401);
        return 'stop';
      }
      headers.Authorization = `Bearer ${token}`;
    }

    const response = await fetchImpl(`${API_BASE_URL}${path}`, { headers, signal, cache: 'no-store' });
    if (!response.ok || !response.body) {
      if (PERMANENT_FAILURES.has(response.status)) {
        onRejected?.(response.status);
        return 'stop';
      }
      return 'retry'; // 429 / 5xx: back off and try again
    }

    setState('live');
    let tokenExpired = false;
    const parser = createSseParser(
      message => {
        if (message.event === 'expired') {
          tokenExpired = true; // server closes next; reconnect at once with the current token
        } else {
          onMessage(message);
        }
      },
      ms => { serverRetryMs = ms; },
    );
    const reader = response.body.pipeThrough(new TextDecoderStream()).getReader();
    try {
      for (;;) {
        const { done, value } = await reader.read();
        if (done) break;
        parser.feed(value);
      }
    } finally {
      reader.releaseLock();
    }
    return tokenExpired ? 'retry-now' : 'retry';
  };

  (async () => {
    let attempt = 0;
    while (!signal.aborted) {
      setState(attempt === 0 ? 'connecting' : 'reconnecting');
      let outcome: 'stop' | 'retry' | 'retry-now';
      let wasLive = false;
      try {
        outcome = await connectOnce();
        wasLive = state === 'live';
      } catch {
        if (signal.aborted) break;
        wasLive = state === 'live';
        outcome = 'retry';
      }
      if (outcome === 'stop') break;
      // A healthy session that ended (server timeout, deploy) restarts the backoff sequence.
      attempt = wasLive ? 0 : attempt;
      setState('reconnecting');
      const delay = outcome === 'retry-now' ? 0 : backoffDelay(attempt, serverRetryMs ?? minRetryMs, maxRetryMs);
      attempt += 1;
      await sleep(delay, signal);
    }
    setState('closed');
  })();

  return () => controller.abort();
}
