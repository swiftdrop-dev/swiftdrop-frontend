import { act, renderHook } from '@testing-library/react';
import { AxiosError, AxiosHeaders } from 'axios';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { courierLocationApi } from '../api/location.api';
import { distanceMeters, useCourierLocationSharing } from './useCourierLocationSharing';

type Success = (position: GeolocationPosition) => void;
type Failure = (error: GeolocationPositionError) => void;

let onPosition: Success;
let onError: Failure;
const clearWatch = vi.fn();

const position = (latitude: number, longitude: number): GeolocationPosition => ({
  coords: { latitude, longitude, accuracy: 9, heading: NaN, speed: 7, altitude: null, altitudeAccuracy: null },
  timestamp: Date.now(),
} as unknown as GeolocationPosition);

describe('distanceMeters', () => {
  it('measures great-circle distance', () => {
    // ~111 m per 0.001° of latitude
    expect(distanceMeters({ latitude: 6.9, longitude: 79.8 }, { latitude: 6.901, longitude: 79.8 })).toBeCloseTo(111.2, 0);
  });
});

describe('useCourierLocationSharing', () => {
  beforeEach(() => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-03T10:00:00Z'));
    Object.defineProperty(navigator, 'geolocation', {
      configurable: true,
      value: {
        watchPosition: vi.fn((success: Success, failure: Failure) => {
          onPosition = success;
          onError = failure;
          return 7;
        }),
        clearWatch,
      },
    });
  });

  afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
  });

  it('does nothing while the courier carries no active parcel', () => {
    const { result } = renderHook(() => useCourierLocationSharing(false));
    expect(result.current.status).toBe('off');
    expect(navigator.geolocation.watchPosition).not.toHaveBeenCalled();
  });

  it('sends the first fix, then throttles by time and distance', async () => {
    const report = vi.spyOn(courierLocationApi, 'report').mockResolvedValue({ stored: true, sharedWithParcels: 1 });
    const { result } = renderHook(() => useCourierLocationSharing(true));

    await act(async () => onPosition(position(6.9, 79.8)));
    expect(result.current.status).toBe('sharing');
    expect(report).toHaveBeenCalledTimes(1);
    expect(report.mock.calls[0][0]).toMatchObject({ latitude: 6.9, longitude: 79.8, accuracyMeters: 9, headingDegrees: null });

    vi.setSystemTime(Date.now() + 2_000); // too soon
    await act(async () => onPosition(position(6.91, 79.8)));
    vi.setSystemTime(Date.now() + 6_000); // late enough but has not moved 15 m
    await act(async () => onPosition(position(6.9, 79.8)));
    expect(report).toHaveBeenCalledTimes(1);

    await act(async () => onPosition(position(6.901, 79.8))); // moved ~111 m
    expect(report).toHaveBeenCalledTimes(2);

    vi.setSystemTime(Date.now() + 31_000); // keep-alive even when stationary
    await act(async () => onPosition(position(6.901, 79.8)));
    expect(report).toHaveBeenCalledTimes(3);
  });

  it('honours Retry-After when the server rate limits', async () => {
    const rateLimited = new AxiosError('429', '429', undefined, undefined, {
      status: 429, statusText: 'Too Many Requests', data: {}, config: { headers: new AxiosHeaders() },
      headers: { 'retry-after': '20' },
    });
    const report = vi.spyOn(courierLocationApi, 'report').mockRejectedValueOnce(rateLimited)
      .mockResolvedValue({ stored: true, sharedWithParcels: 1 });
    renderHook(() => useCourierLocationSharing(true));

    await act(async () => onPosition(position(6.9, 79.8)));
    vi.setSystemTime(Date.now() + 10_000);
    await act(async () => onPosition(position(6.95, 79.8)));
    expect(report).toHaveBeenCalledTimes(1);

    vi.setSystemTime(Date.now() + 11_000);
    await act(async () => onPosition(position(6.96, 79.8)));
    expect(report).toHaveBeenCalledTimes(2);
  });

  it('reports a denied permission and stops watching when paused', async () => {
    const { result } = renderHook(() => useCourierLocationSharing(true));
    await act(async () => onError({ code: 1, PERMISSION_DENIED: 1 } as GeolocationPositionError));
    expect(result.current.status).toBe('denied');

    act(() => result.current.setEnabled(false));
    expect(result.current.status).toBe('off');
    expect(clearWatch).toHaveBeenCalledWith(7);
  });
});
