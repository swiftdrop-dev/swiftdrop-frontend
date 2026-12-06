import { describe, expect, it } from 'vitest';
import { withLocations, type CreateParcelBookingRequest } from './customer-parcel.api';

const req = { recipientName: 'Nimal', recipientPhone: '0771234567', recipientEmail: 'n@example.test',
  recipientAddress: '12 Temple Rd, Kandy', pickupAddress: '45 Galle Rd, Colombo', weightKg: 1 } as CreateParcelBookingRequest;

describe('booking map pins (D13)', () => {
  it('sends the pickup pin when one was set', () => {
    expect(withLocations(req, { pickup: { latitude: 6.9022, longitude: 79.8612 } }))
      .toMatchObject({ pickupLatitude: 6.9022, pickupLongitude: 79.8612 });
  });

  it('sends no coordinates at all without a pin, never a default point', () => {
    const body = withLocations(req, { pickup: null });
    expect(Object.keys(body).filter((k) => /Latitude|Longitude/.test(k))).toEqual([]);
  });
});
