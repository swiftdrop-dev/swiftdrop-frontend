import { act, renderHook } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const opened: { path: string; close: ReturnType<typeof vi.fn>; options: any }[] = [];

vi.mock('./sse-client', async () => {
  const actual = await vi.importActual<typeof import('./sse-client')>('./sse-client');
  return {
    ...actual,
    openEventStream: (options: any) => {
      const close = vi.fn();
      opened.push({ path: options.path, close, options });
      options.onStateChange?.('connecting');
      return close;
    },
  };
});

import { closeSharedStreams, SHARED_STREAM_GRACE_MS, useEventStream } from './useEventStream';

describe('useEventStream shared mode', () => {
  beforeEach(() => {
    vi.useFakeTimers();
    opened.length = 0;
    localStorage.setItem('swiftdrop_token', 'token-a');
  });
  afterEach(() => {
    closeSharedStreams();
    vi.useRealTimers();
    localStorage.clear();
  });

  const mountShared = () => renderHook(() => useEventStream('/notifications/stream', { auth: true, shared: true, onMessage: () => {} }));

  it('reuses one connection when a page remounts within the grace period', () => {
    const first = mountShared();
    first.unmount();
    act(() => { vi.advanceTimersByTime(SHARED_STREAM_GRACE_MS - 1000); });
    const second = mountShared();
    expect(opened).toHaveLength(1);
    expect(opened[0].close).not.toHaveBeenCalled();
    second.unmount();
  });

  it('delivers messages and state to every subscriber', () => {
    const a = vi.fn();
    const b = vi.fn();
    renderHook(() => useEventStream('/notifications/stream', { auth: true, shared: true, onMessage: a }));
    const hb = renderHook(() => useEventStream('/notifications/stream', { auth: true, shared: true, onMessage: b }));
    act(() => {
      opened[0].options.onStateChange('live');
      opened[0].options.onMessage({ event: 'notification', data: '{}' });
    });
    expect(a).toHaveBeenCalledTimes(1);
    expect(b).toHaveBeenCalledTimes(1);
    expect(hb.result.current).toBe('live');
  });

  it('closes the connection after the grace period with no subscribers', () => {
    mountShared().unmount();
    act(() => { vi.advanceTimersByTime(SHARED_STREAM_GRACE_MS + 1); });
    expect(opened[0].close).toHaveBeenCalledTimes(1);
  });

  it('never shares a stream across tokens (users)', () => {
    mountShared().unmount();
    localStorage.setItem('swiftdrop_token', 'token-b');
    mountShared();
    expect(opened).toHaveLength(2);
  });

  it('closeSharedStreams closes open streams immediately', () => {
    mountShared();
    closeSharedStreams();
    expect(opened[0].close).toHaveBeenCalledTimes(1);
  });

  it('keeps non-shared streams one connection per hook (tracking pages unchanged)', () => {
    const r1 = renderHook(() => useEventStream('/tracking/x/stream', { onMessage: () => {} }));
    const r2 = renderHook(() => useEventStream('/tracking/x/stream', { onMessage: () => {} }));
    expect(opened).toHaveLength(2);
    r1.unmount();
    expect(opened[0].close).toHaveBeenCalledTimes(1);
    r2.unmount();
  });
});
