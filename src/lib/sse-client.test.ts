import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { backoffDelay, createSseParser, openEventStream, type SseMessage, type StreamState } from './sse-client';

// A 200 event-stream response; `keepOpen` leaves the stream open like a live server connection
const streamResponse = (chunks: string[], { keepOpen = false } = {}) =>
  new Response(
    new ReadableStream<Uint8Array>({
      start(controller) {
        const encoder = new TextEncoder();
        chunks.forEach(chunk => controller.enqueue(encoder.encode(chunk)));
        if (!keepOpen) controller.close();
      },
    }),
    { status: 200, headers: { 'Content-Type': 'text/event-stream' } },
  );

const waitFor = async (predicate: () => boolean, timeoutMs = 2000) => {
  const deadline = Date.now() + timeoutMs;
  while (!predicate()) {
    if (Date.now() > deadline) throw new Error('condition not met in time');
    await new Promise(resolve => setTimeout(resolve, 5));
  }
};

describe('createSseParser', () => {
  it('parses named events across arbitrary chunk boundaries', () => {
    const messages: SseMessage[] = [];
    const parser = createSseParser(message => messages.push(message));

    parser.feed('event: snap');
    parser.feed('shot\ndata: {"a":');
    parser.feed('1}\n\nevent:status\ndata:x\n');
    expect(messages).toEqual([{ event: 'snapshot', data: '{"a":1}' }]);

    parser.feed('\n');
    expect(messages).toEqual([{ event: 'snapshot', data: '{"a":1}' }, { event: 'status', data: 'x' }]);
  });

  it('joins multi-line data, ignores comments and defaults the event name', () => {
    const messages: SseMessage[] = [];
    const parser = createSseParser(message => messages.push(message));

    parser.feed(': ping\n\ndata: line1\ndata: line2\n\n');

    expect(messages).toEqual([{ event: 'message', data: 'line1\nline2' }]);
  });

  it('handles CRLF line endings split between chunks without emitting spurious events', () => {
    const messages: SseMessage[] = [];
    const parser = createSseParser(message => messages.push(message));

    parser.feed('event: a\r');
    parser.feed('\ndata: 1\r\n\r');
    parser.feed('\n');

    expect(messages).toEqual([{ event: 'a', data: '1' }]);
  });

  it('reports retry hints', () => {
    const onRetry = vi.fn();
    createSseParser(() => undefined, onRetry).feed('retry: 3000\nretry: soon\n\n');
    expect(onRetry).toHaveBeenCalledExactlyOnceWith(3000);
  });
});

describe('backoffDelay', () => {
  it('grows exponentially, is capped, and is jittered into [50%, 100%)', () => {
    expect(backoffDelay(0, 1000, 30000, () => 0)).toBe(500);
    expect(backoffDelay(0, 1000, 30000, () => 0.999)).toBeLessThan(1000);
    expect(backoffDelay(3, 1000, 30000, () => 0)).toBe(4000);
    expect(backoffDelay(10, 1000, 30000, () => 0.999)).toBeLessThanOrEqual(30000);
  });
});

describe('openEventStream', () => {
  beforeEach(() => localStorage.setItem('swiftdrop_token', 'jwt-123'));
  afterEach(() => localStorage.clear());

  it('sends the bearer token, goes live and delivers events', async () => {
    const fetchImpl = vi.fn().mockResolvedValueOnce(streamResponse(['event: snapshot\ndata: {}\n\n']))
      .mockReturnValue(new Promise(() => undefined));
    const messages: SseMessage[] = [];
    const states: StreamState[] = [];

    const close = openEventStream({
      path: '/notifications/stream', auth: true, fetchImpl,
      onMessage: message => messages.push(message),
      onStateChange: state => states.push(state),
      minRetryMs: 1,
    });
    await waitFor(() => messages.length === 1);
    close();

    const [url, init] = fetchImpl.mock.calls[0];
    expect(url).toBe('/api/v1/notifications/stream');
    expect(init.headers).toMatchObject({ Authorization: 'Bearer jwt-123', Accept: 'text/event-stream' });
    expect(messages[0]).toEqual({ event: 'snapshot', data: '{}' });
    expect(states.slice(0, 2)).toEqual(['connecting', 'live']);
  });

  it('stops permanently on 403 and reports the rejection', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('denied', { status: 403 }));
    const onRejected = vi.fn();
    const states: StreamState[] = [];

    openEventStream({
      path: '/tracking/X/stream', auth: true, fetchImpl, onRejected,
      onMessage: () => undefined, onStateChange: state => states.push(state), minRetryMs: 1,
    });
    await waitFor(() => states.includes('closed'));

    expect(onRejected).toHaveBeenCalledExactlyOnceWith(403);
    expect(fetchImpl).toHaveBeenCalledTimes(1);
  });

  it('does not connect an authenticated stream without a token', async () => {
    localStorage.clear();
    const fetchImpl = vi.fn();
    const onRejected = vi.fn();

    openEventStream({ path: '/notifications/stream', auth: true, fetchImpl, onRejected, onMessage: () => undefined });
    await waitFor(() => onRejected.mock.calls.length === 1);

    expect(fetchImpl).not.toHaveBeenCalled();
    expect(onRejected).toHaveBeenCalledWith(401);
  });

  it('retries transient failures (503, network errors) and recovers', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(new Response('busy', { status: 503 }))
      .mockRejectedValueOnce(new TypeError('network down'))
      .mockResolvedValueOnce(streamResponse(['event: snapshot\ndata: ok\n\n'], { keepOpen: true }));
    const messages: SseMessage[] = [];

    const close = openEventStream({
      path: '/tracking/public/X/stream', fetchImpl, onMessage: message => messages.push(message), minRetryMs: 1,
    });
    await waitFor(() => messages.length === 1);
    const callsUntilLive = fetchImpl.mock.calls.length;
    close();

    // 503, then a network error, then the successful connection.
    expect(callsUntilLive).toBe(3);
    expect(messages[0].data).toBe('ok');
  });

  it('reconnects immediately when the server reports the token expired, without surfacing the event', async () => {
    const fetchImpl = vi.fn()
      .mockResolvedValueOnce(streamResponse(['event: expired\ndata: token-expired\n\n']))
      .mockResolvedValueOnce(streamResponse(['event: snapshot\ndata: fresh\n\n']))
      .mockReturnValue(new Promise(() => undefined));
    const messages: SseMessage[] = [];

    const close = openEventStream({
      path: '/notifications/stream', auth: true, fetchImpl,
      onMessage: message => messages.push(message), minRetryMs: 60_000,
    });
    await waitFor(() => messages.length === 1);
    close();

    expect(messages).toEqual([{ event: 'snapshot', data: 'fresh' }]);
  });

  it('stops reconnecting once closed', async () => {
    const fetchImpl = vi.fn().mockResolvedValue(new Response('busy', { status: 503 }));
    const states: StreamState[] = [];

    const close = openEventStream({
      path: '/x', fetchImpl, onMessage: () => undefined, onStateChange: state => states.push(state), minRetryMs: 5,
    });
    await waitFor(() => fetchImpl.mock.calls.length >= 1);
    close();
    await waitFor(() => states.includes('closed'));
    const callsAtClose = fetchImpl.mock.calls.length;
    await new Promise(resolve => setTimeout(resolve, 50));

    expect(fetchImpl.mock.calls.length).toBe(callsAtClose);
  });
});
