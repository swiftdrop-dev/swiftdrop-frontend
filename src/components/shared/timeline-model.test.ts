import { describe, expect, it } from 'vitest';
import { buildTimeline } from './timeline-model';
import type { ParcelStatus, StatusEvent } from '../../types/global.types';

const ev = (status: ParcelStatus, minute: number, note?: string): StatusEvent =>
  ({ status, timestamp: `2026-12-05T10:${String(minute).padStart(2, '0')}:00Z`, note });
const view = (steps: ReturnType<typeof buildTimeline>) => steps.map((s) => `${s.status}:${s.state}`);

describe('status timeline (D30)', () => {
  it('shows Out for Delivery as the current step, with every earlier step done', () => {
    const steps = buildTimeline([ev('pending', 0), ev('assigned', 1), ev('picked_up', 2), ev('in_transit', 3), ev('out_for_delivery', 4)], 'out_for_delivery');
    expect(view(steps)).toEqual(['pending:done', 'assigned:done', 'picked_up:done', 'in_transit:done', 'out_for_delivery:active', 'delivered:todo']);
  });

  it('shows a failed attempt with its reason, and no guessed next step', () => {
    const steps = buildTimeline([ev('pending', 0), ev('assigned', 1), ev('picked_up', 2), ev('out_for_delivery', 4), ev('failed', 5, 'Recipient not available')], 'failed');
    expect(view(steps)).toEqual(['pending:done', 'assigned:done', 'picked_up:done', 'out_for_delivery:done', 'failed:exception']);
    expect(steps.at(-1)?.event?.note).toBe('Recipient not available');
  });

  it('keeps a re-attempt after a failure, in order', () => {
    const steps = buildTimeline([ev('pending', 0), ev('assigned', 1), ev('picked_up', 2), ev('out_for_delivery', 3), ev('failed', 4), ev('out_for_delivery', 5), ev('delivered', 6)], 'delivered');
    expect(view(steps)).toEqual(['pending:done', 'assigned:done', 'picked_up:done', 'out_for_delivery:done', 'failed:exception', 'out_for_delivery:done', 'delivered:done']);
  });

  it('ends with Returned to Sender when the parcel is returned', () => {
    const steps = buildTimeline([ev('pending', 0), ev('assigned', 1), ev('picked_up', 2), ev('in_transit', 3), ev('failed', 4), ev('returned', 9)], 'returned');
    expect(view(steps)).toEqual(['pending:done', 'assigned:done', 'picked_up:done', 'in_transit:done', 'failed:exception', 'returned:exception']);
  });

  it('never invents a step the parcel skipped', () => {
    const steps = buildTimeline([ev('pending', 0), ev('assigned', 1), ev('picked_up', 2), ev('out_for_delivery', 3)], 'out_for_delivery');
    expect(view(steps)).toEqual(['pending:done', 'assigned:done', 'picked_up:done', 'out_for_delivery:active', 'delivered:todo']);
  });

  it('shows the steps before a history that starts part-way, as completed without a time', () => {
    const steps = buildTimeline([ev('in_transit', 3)], 'in_transit');
    expect(view(steps)).toEqual(['pending:done', 'assigned:done', 'picked_up:done', 'in_transit:active', 'out_for_delivery:todo', 'delivered:todo']);
    expect(steps[0].event).toBeUndefined();
  });

  it('orders events by time even when they arrive out of order, and drops repeats', () => {
    const steps = buildTimeline([ev('in_transit', 3), ev('pending', 0), ev('in_transit', 3), ev('assigned', 1), ev('picked_up', 2)], 'in_transit');
    expect(view(steps)).toEqual(['pending:done', 'assigned:done', 'picked_up:done', 'in_transit:active', 'out_for_delivery:todo', 'delivered:todo']);
  });

  it('shows the current status even before tracking has an event for it', () => {
    const steps = buildTimeline([ev('pending', 0)], 'assigned');
    expect(view(steps)).toEqual(['pending:done', 'assigned:active', 'picked_up:todo', 'in_transit:todo', 'out_for_delivery:todo', 'delivered:todo']);
    expect(steps[1].event).toBeUndefined();
  });

  it('a cancelled booking shows Cancelled and nothing ahead', () => {
    expect(view(buildTimeline([ev('pending', 0), ev('cancelled', 1)], 'cancelled'))).toEqual(['pending:done', 'cancelled:exception']);
  });
});
