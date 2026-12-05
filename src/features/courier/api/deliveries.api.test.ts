import { beforeEach, describe, expect, it, vi } from 'vitest';

const post = vi.fn();
vi.mock('../../../lib/api-client', () => ({ apiClient: { post: (...args: unknown[]) => post(...args), get: vi.fn(), patch: vi.fn() } }));

import { courierDeliveriesApi } from './deliveries.api';

describe('courier offer decision (D28)', () => {
  beforeEach(() => post.mockReset().mockResolvedValue({ data: { success: true } }));

  it('accepts with {accept: true}, the body dispatch-service requires', async () => {
    await courierDeliveriesApi.respondToJobOffer('job-1', { accept: true });
    expect(post).toHaveBeenCalledWith('/dispatch/courier/jobs/job-1/decision', { accept: true });
  });

  it('declines with {accept: false} and the reason', async () => {
    await courierDeliveriesApi.respondToJobOffer('job 2', { accept: false, reason: 'Vehicle full' });
    expect(post).toHaveBeenCalledWith('/dispatch/courier/jobs/job%202/decision', { accept: false, reason: 'Vehicle full' });
    expect(JSON.stringify(post.mock.calls[0][1])).not.toContain('decision');
  });
});
