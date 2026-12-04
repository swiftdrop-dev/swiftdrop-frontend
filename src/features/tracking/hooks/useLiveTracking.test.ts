import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventStreamOptions } from '../../../lib/sse-client';

let lastOptions: EventStreamOptions | null = null;
const close = vi.fn();
vi.mock('../../../lib/sse-client', () => ({
  openEventStream: (options: EventStreamOptions) => {
    lastOptions = options;
    return close;
  },
}));

const { useLiveTracking } = await import('./useLiveTracking');

const emit = (event: string, data: unknown) =>
  act(() => lastOptions!.onMessage({ event, data: JSON.stringify(data) }));

describe('useLiveTracking', () => {
  beforeEach(() => {
    lastOptions = null;
  });

  it('subscribes to the authenticated owner stream and tracks courier location', () => {
    const { result } = renderHook(() => useLiveTracking('SWF-1', 'owner'));
    expect(lastOptions).toMatchObject({ path: '/tracking/SWF-1/stream', auth: true });

    act(() => lastOptions!.onStateChange!('live'));
    emit('snapshot', { locationSharingActive: true, courierLocation: { latitude: 6.9, longitude: 79.8, recordedAt: 'x' } });
    expect(result.current).toMatchObject({ streamState: 'live', revision: 1, locationSharingActive: true });
    expect(result.current.courierLocation?.latitude).toBe(6.9);

    emit('location', { latitude: 6.95, longitude: 79.85, recordedAt: 'y' });
    expect(result.current.courierLocation?.latitude).toBe(6.95);

    emit('status', { status: 'delivered' });
    expect(result.current).toMatchObject({ revision: 2, locationSharingActive: false, courierLocation: null });
  });

  it('uses the anonymous public stream and ignores location data there', () => {
    const { result } = renderHook(() => useLiveTracking('SWF 2', 'public'));
    expect(lastOptions).toMatchObject({ path: '/tracking/public/SWF%202/stream', auth: false });

    emit('location', { latitude: 1, longitude: 2, recordedAt: 'x' });
    emit('status', { status: 'in_transit' });
    expect(result.current).toMatchObject({ revision: 1, courierLocation: null, locationSharingActive: false });
  });

  it('does not connect without a tracking number and closes on unmount', () => {
    const { unmount, rerender } = renderHook(({ tn }) => useLiveTracking(tn, 'owner'), {
      initialProps: { tn: null as string | null },
    });
    expect(lastOptions).toBeNull();

    rerender({ tn: 'SWF-3' });
    expect(lastOptions?.path).toBe('/tracking/SWF-3/stream');
    unmount();
    expect(close).toHaveBeenCalled();
  });

  it('reports a rejected stream as unavailable so callers keep polling', () => {
    const { result } = renderHook(() => useLiveTracking('SWF-4', 'owner'));
    act(() => {
      lastOptions!.onRejected!(403);
      lastOptions!.onStateChange!('closed');
    });
    expect(result.current.streamState).toBe('unavailable');
  });
});
