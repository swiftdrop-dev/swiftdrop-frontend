import type { ParcelStatus, StatusEvent } from '../../types/global.types';

/** The normal path of a parcel (parcel-service ParcelStatusTransitionValidator). */
export const HAPPY_PATH: ParcelStatus[] = ['pending', 'assigned', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered'];
const EXCEPTIONS = new Set<ParcelStatus>(['failed', 'returned', 'cancelled']);
const FINAL = new Set<ParcelStatus>(['delivered', 'returned', 'cancelled']);

export const TIMELINE_LABELS: Record<ParcelStatus, string> = {
  pending: 'Booking Confirmed',
  assigned: 'Courier Assigned',
  picked_up: 'Package Picked Up',
  in_transit: 'In Transit',
  out_for_delivery: 'Out for Delivery',
  delivered: 'Delivered',
  failed: 'Delivery Failed',
  cancelled: 'Cancelled',
  returned: 'Returned to Sender',
};

export type TimelineState = 'done' | 'active' | 'exception' | 'todo';

export interface TimelineStep {
  status: ParcelStatus;
  state: TimelineState;
  /** The tracking event behind this step; absent for steps still ahead or reached without a recorded event. */
  event?: StatusEvent;
}

const time = (e: StatusEvent) => {
  const t = Date.parse(e.timestamp);
  return Number.isNaN(t) ? Number.POSITIVE_INFINITY : t;
};

/**
 * Builds the timeline from the tracking events, in the order they happened, so every state the parcel went
 * through is shown (out for delivery, a failed attempt and its reason, a re-attempt, a return). The steps still
 * ahead on the normal path follow, unless the parcel is closed or its last attempt failed (what happens next
 * is then not known).
 */
export function buildTimeline(history: StatusEvent[], currentStatus: ParcelStatus): TimelineStep[] {
  const events = history
    .map((e, i) => ({ e, i }))
    .sort((a, b) => time(a.e) - time(b.e) || a.i - b.i)
    .map(({ e }) => e)
    .filter((e, i, all) => i === 0 || all[i - 1].status !== e.status);

  const reached: { status: ParcelStatus; event?: StatusEvent }[] = events.map((event) => ({ status: event.status, event }));
  if (reached.length === 0 || reached[reached.length - 1].status !== currentStatus) reached.push({ status: currentStatus });

  // Steps can be skipped (picked up straight to out for delivery), so gaps are never filled in. Only when the
  // recorded history starts part-way along the normal path are the steps before it shown, as completed.
  const furthest = Math.max(...reached.map((r) => HAPPY_PATH.indexOf(r.status)));
  const missing = HAPPY_PATH.slice(0, Math.max(HAPPY_PATH.indexOf(reached[0].status), 0));
  const passed: { status: ParcelStatus; event?: StatusEvent }[] = [...missing.map((status) => ({ status })), ...reached];

  const steps: TimelineStep[] = passed.map((r, i) => {
    const isCurrent = i === passed.length - 1;
    const state: TimelineState = EXCEPTIONS.has(r.status)
      ? 'exception'
      : isCurrent && r.status !== 'delivered' ? 'active' : 'done';
    return { status: r.status, state, event: r.event };
  });

  if (!FINAL.has(currentStatus) && currentStatus !== 'failed') {
    for (const status of HAPPY_PATH.slice(furthest + 1)) steps.push({ status, state: 'todo' });
  }
  return steps;
}
