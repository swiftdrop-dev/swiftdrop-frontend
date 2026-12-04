import { describe, it, expect, vi, beforeEach } from 'vitest';
import { apiClient } from '../../../lib/api-client';
import { courierDeliveriesApi } from './deliveries.api';

vi.mock('../../../lib/api-client', () => ({
  apiClient: { get: vi.fn(), post: vi.fn(), patch: vi.fn() },
}));

describe('courierDeliveriesApi.respondToJobOffer', () => {
  beforeEach(() => {
    vi.mocked(apiClient.post).mockReset();
    vi.mocked(apiClient.post).mockResolvedValue({ data: { success: true } });
  });

  it('sends accept=true in the shape the dispatch service expects', async () => {
    await courierDeliveriesApi.respondToJobOffer('job-1', { decision: 'ACCEPT' });

    expect(apiClient.post).toHaveBeenCalledWith('/dispatch/courier/jobs/job-1/decision', { accept: true });
  });

  it('sends accept=false with the reason when declining', async () => {
    await courierDeliveriesApi.respondToJobOffer('job-1', { decision: 'DECLINE', reason: 'Too far' });

    expect(apiClient.post).toHaveBeenCalledWith('/dispatch/courier/jobs/job-1/decision', {
      accept: false,
      reason: 'Too far',
    });
  });
});
