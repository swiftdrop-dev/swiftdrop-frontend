import { useEffect, useState } from 'react';
import axios from 'axios';
import { courierLocationApi } from '../api/location.api';

export type SharingStatus = 'off' | 'starting' | 'sharing' | 'denied' | 'unsupported' | 'error';

export interface SharingOptions {
  //Never send more often than this
  minIntervalMs?: number;
  // Below this movement, only send again after `keepAliveMs` so customers see a fresh "last updated"
  minDistanceMeters?: number;
  keepAliveMs?: number;
}

const EARTH_RADIUS_M = 6_371_000;

/** Great-circle distance in metres (haversine). */
export function distanceMeters(a: { latitude: number; longitude: number }, b: { latitude: number; longitude: number }) {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const dLat = toRad(b.latitude - a.latitude);
  const dLng = toRad(b.longitude - a.longitude);
  const h = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(a.latitude)) * Math.cos(toRad(b.latitude)) * Math.sin(dLng / 2) ** 2;
  return 2 * EARTH_RADIUS_M * Math.asin(Math.sqrt(h));
}

const finiteOrNull = (value: number | null, max: number) =>
  value !== null && Number.isFinite(value) && value >= 0 && value <= max ? value : null;


export function useCourierLocationSharing(
  active: boolean,
  { minIntervalMs = 5_000, minDistanceMeters = 15, keepAliveMs = 30_000 }: SharingOptions = {},
) {
  const [enabled, setEnabled] = useState(true);
  /** Status reported by the geolocation watch of the current session; null until it reports. */
  const [watchStatus, setWatchStatus] = useState<'sharing' | 'denied' | 'error' | null>(null);
  const [lastSentAt, setLastSentAt] = useState<Date | null>(null);
  const supported = typeof navigator !== 'undefined' && !!navigator.geolocation;
  const watching = active && enabled && supported;

  useEffect(() => {
    if (!watching) return;
    let cancelled = false;
    let last: { latitude: number; longitude: number; at: number } | null = null;
    let blockedUntil = 0;
    let inFlight = false;

    const onPosition = async (position: GeolocationPosition) => {
      if (cancelled) return;
      setWatchStatus('sharing');
      const now = Date.now();
      if (inFlight || now < blockedUntil) return;

      const { latitude, longitude, accuracy, heading, speed } = position.coords;
      if (last) {
        const elapsed = now - last.at;
        if (elapsed < minIntervalMs) return;
        if (distanceMeters(last, { latitude, longitude }) < minDistanceMeters && elapsed < keepAliveMs) return;
      }

      inFlight = true;
      try {
        await courierLocationApi.report({
          latitude,
          longitude,
          accuracyMeters: finiteOrNull(accuracy, 10_000),
          headingDegrees: heading !== null && heading < 360 ? finiteOrNull(heading, 359.999) : null,
          speedMps: finiteOrNull(speed, 100),
          recordedAt: new Date(position.timestamp).toISOString(),
        });
        last = { latitude, longitude, at: now };
        if (!cancelled) setLastSentAt(new Date(now));
      } catch (error) {
        const retryAfter = axios.isAxiosError(error) && error.response?.status === 429
          ? Number(error.response.headers?.['retry-after'])
          : NaN;
        blockedUntil = now + (Number.isFinite(retryAfter) ? retryAfter * 1000 : minIntervalMs);
      } finally {
        inFlight = false;
      }
    };

    const onError = (error: GeolocationPositionError) => {
      if (!cancelled) setWatchStatus(error.code === error.PERMISSION_DENIED ? 'denied' : 'error');
    };

    const watchId = navigator.geolocation.watchPosition(onPosition, onError, {
      enableHighAccuracy: true,
      maximumAge: 5_000,
      timeout: 20_000,
    });
    return () => {
      cancelled = true;
      navigator.geolocation.clearWatch(watchId);
      setWatchStatus(null); // the next session starts fresh
    };
  }, [watching, minIntervalMs, minDistanceMeters, keepAliveMs]);

  let status: SharingStatus;
  if (!active || !enabled) status = 'off';
  else if (!supported) status = 'unsupported';
  else status = watchStatus ?? 'starting';

  return { status, enabled, setEnabled, lastSentAt };
}
