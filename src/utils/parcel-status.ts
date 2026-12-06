import type { ParcelStatus, StatusEvent } from '../types/global.types';

/** Every status name parcel-service and tracking-service use, mapped to the UI's ParcelStatus. */
const STATUS_NAMES: Record<string, ParcelStatus> = {
  created: 'pending',
  pending: 'pending',
  assigned: 'assigned',
  picked_up: 'picked_up',
  pickedup: 'picked_up',
  in_transit: 'in_transit',
  out_for_delivery: 'out_for_delivery',
  delivered: 'delivered',
  failed: 'failed',
  delivery_failed: 'failed',
  cancelled: 'cancelled',
  canceled: 'cancelled',
  returned: 'returned',
};

/** The UI status for a service's status name, or undefined when the name is not known (never a guess). */
export function toParcelStatus(raw: string | null | undefined): ParcelStatus | undefined {
  return raw ? STATUS_NAMES[raw.trim().toLowerCase()] : undefined;
}

interface TrackingTimelineItem {
  status: string;
  timestamp: string;
  title?: string | null;
  description?: string | null;
  location?: string | null;
}

/** Tracking-service timeline items as timeline events; items with an unknown status are left out. */
export function toStatusEvents(items: TrackingTimelineItem[] | null | undefined): StatusEvent[] {
  return (items ?? []).flatMap((item) => {
    const status = toParcelStatus(item.status);
    return status
      ? [{ status, timestamp: item.timestamp, note: item.description || item.title || undefined, location: item.location || undefined }]
      : [];
  });
}
