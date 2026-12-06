import { describe, expect, it } from 'vitest';
import { canProve } from './proof-status';

describe('Proof of Delivery availability (D37)', () => {
  it('is offered in transit and out for delivery, as parcel-service allows', () => {
    expect(canProve('in_transit')).toBe(true);
    expect(canProve('out_for_delivery')).toBe(true);
    expect(canProve('OUT_FOR_DELIVERY')).toBe(true);
  });
  it('is not offered before pickup or after the parcel is closed', () => {
    for (const s of ['assigned', 'picked_up', 'delivered', 'failed', 'returned', 'cancelled', '', undefined]) expect(canProve(s)).toBe(false);
  });
});
