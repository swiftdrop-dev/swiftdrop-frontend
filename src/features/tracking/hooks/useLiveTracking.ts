import { useCallback, useState } from 'react';
import { parseEventData, useEventStream, type LiveState } from '../../../lib/useEventStream';
import type { SseMessage } from '../../../lib/sse-client';

export interface CourierLocation {
  latitude: number;
  longitude: number;
  accuracyMeters: number | null;
  headingDegrees: number | null;
  speedMps: number | null;
  recordedAt: string;
}

interface OwnerSnapshot {
  locationSharingActive?: boolean;
  courierLocation?: CourierLocation | null;
}

interface StatusEvent {
  status: string;
}

//Statuses during which the backend shares the courier's live position with the parcel owner
const LOCATION_SHARING_STATUSES = new Set(['picked_up', 'in_transit', 'out_for_delivery']);

export interface LiveTracking {
  streamState: LiveState;
  // Increments on every snapshot or status change; use it to refetch the tracking view
  revision: number;
  courierLocation: CourierLocation | null;
  locationSharingActive: boolean;
}

interface TrackedState {
  path: string;
  revision: number;
  courierLocation: CourierLocation | null;
  locationSharingActive: boolean;
}

const streamPath = (trackingNumber: string | null | undefined, audience: 'owner' | 'public') => {
  if (!trackingNumber) return null;
  const encoded = encodeURIComponent(trackingNumber);
  return audience === 'owner' ? `/tracking/${encoded}/stream` : `/tracking/public/${encoded}/stream`;
};


export function useLiveTracking(trackingNumber: string | null | undefined, audience: 'owner' | 'public'): LiveTracking {
  const path = streamPath(trackingNumber, audience);
  // Tagged with the stream it belongs to: switching parcels never shows the previous parcel's data.
  const [tracked, setTracked] = useState<TrackedState | null>(null);

  const onMessage = useCallback((message: SseMessage) => {
    if (!path) return;
    const update = (change: (state: TrackedState) => Partial<TrackedState>) =>
      setTracked(previous => {
        const base: TrackedState = previous?.path === path
          ? previous
          : { path, revision: 0, courierLocation: null, locationSharingActive: false };
        return { ...base, ...change(base) };
      });

    if (message.event === 'snapshot') {
      const snapshot = audience === 'owner' ? parseEventData<OwnerSnapshot>(message) : null;
      update(state => ({
        revision: state.revision + 1,
        ...(audience === 'owner' && {
          locationSharingActive: !!snapshot?.locationSharingActive,
          courierLocation: snapshot?.courierLocation ?? null,
        }),
      }));
    } else if (message.event === 'status') {
      const status = parseEventData<StatusEvent>(message)?.status;
      const sharing = audience === 'owner' && !!status && LOCATION_SHARING_STATUSES.has(status);
      update(state => ({
        revision: state.revision + 1,
        locationSharingActive: sharing,
        courierLocation: sharing ? state.courierLocation : null,
      }));
    } else if (message.event === 'location' && audience === 'owner') {
      const location = parseEventData<CourierLocation>(message);
      if (location) update(() => ({ courierLocation: location, locationSharingActive: true }));
    }
  }, [path, audience]);

  const streamState = useEventStream(path, { auth: audience === 'owner', onMessage });
  const current = path && tracked?.path === path ? tracked : null;
  return {
    streamState,
    revision: current?.revision ?? 0,
    courierLocation: current?.courierLocation ?? null,
    locationSharingActive: current?.locationSharingActive ?? false,
  };
}
