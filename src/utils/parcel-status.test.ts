import { describe, expect, it } from 'vitest';
import { toParcelStatus, toStatusEvents } from './parcel-status';

describe('service status names (D30)', () => {
  it("maps tracking's delivery_failed to failed, never to pending", () => {
    expect(toParcelStatus('DELIVERY_FAILED')).toBe('failed');
    expect(toParcelStatus('delivery_failed')).toBe('failed');
  });
  it('maps every lifecycle status', () => {
    expect(['CREATED', 'ASSIGNED', 'PICKED_UP', 'IN_TRANSIT', 'OUT_FOR_DELIVERY', 'DELIVERED', 'FAILED', 'CANCELLED', 'RETURNED'].map(toParcelStatus))
      .toEqual(['pending', 'assigned', 'picked_up', 'in_transit', 'out_for_delivery', 'delivered', 'failed', 'cancelled', 'returned']);
  });
  it('does not guess an unknown status', () => {
    expect(toParcelStatus('ON_HOLD')).toBeUndefined();
    expect(toParcelStatus(undefined)).toBeUndefined();
  });
  it('keeps the reason of a failed attempt and drops unknown events', () => {
    expect(toStatusEvents([
      { status: 'DELIVERY_FAILED', timestamp: 't1', title: 'Delivery failed', description: 'Recipient not at home' },
      { status: 'ON_HOLD', timestamp: 't2' },
    ])).toEqual([{ status: 'failed', timestamp: 't1', note: 'Recipient not at home', location: undefined }]);
  });
});
