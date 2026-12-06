import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('../../../lib/api-client', () => ({ apiClient: { post: (...args: unknown[]) => post(...args), get: vi.fn(), put: vi.fn() } }));

import { merchantApi } from './merchant.api';

const address = { addressLabel: 'Main warehouse', streetAddress: '45 Galle Rd', city: 'Colombo 03', district: 'Colombo',
  latitude: 6.9022, longitude: 79.8612, contactPhone: '0771234567', isPrimaryPickup: true };

describe('pickup address payload (D36)', () => {
  beforeEach(() => post.mockReset().mockResolvedValue({ data: { success: true, data: { id: 'a' } } }));

  it('sends no postal code when none was entered, not a made-up one', async () => {
    await merchantApi.addAddress('m-1', { ...address, postalCode: '  ' } as never);
    const body = post.mock.calls[0][1];
    expect(body.postalCode).toBeUndefined();
    expect(JSON.stringify(body)).not.toContain('10000');
  });

  it('sends the postal code that was entered', async () => {
    await merchantApi.addAddress('m-1', { ...address, postalCode: '00300' } as never);
    expect(post.mock.calls[0][1]).toMatchObject({ postalCode: '00300', streetAddress: '45 Galle Rd', city: 'Colombo 03', district: 'Colombo' });
  });
});
