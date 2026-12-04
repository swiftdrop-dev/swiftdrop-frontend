import { describe, it, expect, vi, beforeEach } from 'vitest';
import { merchantWebhooksApi } from './merchant-webhooks.api';
import { apiClient } from '../../../lib/api-client';

vi.mock('../../../lib/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    put: vi.fn(),
    patch: vi.fn(),
    delete: vi.fn(),
  },
}));

describe('G3-07: merchantWebhooksApi active/isActive normalization', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('normalizes backend Jackson active field into isActive for both active and disabled endpoints', async () => {
    vi.mocked(apiClient.get).mockResolvedValue({
      data: {
        success: true,
        data: [
          {
            id: 'ep-1',
            merchantId: 'm-1',
            url: 'https://example.com/hook-a',
            maskedSecret: 'whsec_***',
            active: true,
            subscribedEvents: ['PARCEL_DELIVERED'],
            createdAt: '2026-11-01T00:00:00Z',
            updatedAt: '2026-11-01T00:00:00Z',
          },
          {
            id: 'ep-2',
            merchantId: 'm-1',
            url: 'https://example.com/hook-b',
            maskedSecret: 'whsec_***',
            active: false,
            subscribedEvents: ['PARCEL_CREATED'],
            createdAt: '2026-11-01T00:00:00Z',
            updatedAt: '2026-11-01T00:00:00Z',
          },
        ],
      },
    });

    const endpoints = await merchantWebhooksApi.listEndpoints('m-1');
    expect(endpoints).toHaveLength(2);
    expect(endpoints[0].isActive).toBe(true);
    expect(endpoints[1].isActive).toBe(false);
  });

  it('normalizes toggleEndpoint response when backend returns active=false', async () => {
    vi.mocked(apiClient.patch).mockResolvedValue({
      data: {
        success: true,
        data: {
          id: 'ep-1',
          merchantId: 'm-1',
          url: 'https://example.com/hook-a',
          maskedSecret: 'whsec_***',
          active: false,
          subscribedEvents: ['PARCEL_DELIVERED'],
          createdAt: '2026-11-01T00:00:00Z',
          updatedAt: '2026-11-01T00:00:00Z',
        },
      },
    });

    const updated = await merchantWebhooksApi.toggleEndpoint('m-1', 'ep-1');
    expect(updated.isActive).toBe(false);
  });
});
