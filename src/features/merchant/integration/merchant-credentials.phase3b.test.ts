import { describe, it, expect, vi, beforeEach } from 'vitest';
import { liveIntegration } from './merchant-integration';
import { merchantApi } from '../api/merchant.api';

vi.mock('../api/merchant.api', () => ({
  merchantApi: {
    getMyProfile: vi.fn(),
    listApiKeys: vi.fn(),
    generateApiKey: vi.fn(),
    rotateApiKey: vi.fn(),
    revokeApiKey: vi.fn(),
  },
}));

describe('G3-05: liveIntegration atomic credentials lifecycle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(merchantApi.getMyProfile).mockResolvedValue({
      id: 'm-1',
    } as never);
  });

  it('maps real active/revoked/expired state, label, scopes, and null expiry without fabrication', async () => {
    vi.mocked(merchantApi.listApiKeys).mockResolvedValue([
      {
        id: 'k-active',
        keyPrefix: 'sk_live_1111',
        environment: 'PRODUCTION',
        label: 'Checkout Service',
        scopes: 'orders:read,orders:write',
        isActive: true,
        expiresAt: null,
        revokedAt: null,
        createdAt: '2026-11-01T00:00:00Z',
      },
      {
        id: 'k-revoked',
        keyPrefix: 'sk_live_2222',
        environment: 'PRODUCTION',
        label: 'Old ERP Key',
        scopes: 'orders:read',
        isActive: false,
        expiresAt: '2027-01-01T00:00:00Z',
        revokedAt: '2026-11-10T00:00:00Z',
        createdAt: '2026-10-01T00:00:00Z',
      },
    ]);

    const api = liveIntegration('acc-1');
    const page = await api.credentials.list(0, 20);

    expect(page.total).toBe(2);
    expect(page.data[0]).toMatchObject({
      id: 'k-active',
      name: 'Checkout Service',
      scopes: ['orders:read', 'orders:write'],
      expiresAt: null,
      state: 'ACTIVE',
    });
    expect(page.data[1]).toMatchObject({
      id: 'k-revoked',
      name: 'Old ERP Key',
      scopes: ['orders:read'],
      state: 'REVOKED',
      revokedAt: '2026-11-10T00:00:00Z',
    });
  });

  it('preserves requested scopes and expiresAt when issuing a credential', async () => {
    vi.mocked(merchantApi.generateApiKey).mockResolvedValue({
      id: 'k-new',
      keyPrefix: 'sk_live_new',
      rawApiKey: 'sk_live_new_secret',
      environment: 'PRODUCTION',
      label: 'Warehouse Sync',
      scopes: 'orders:read',
      expiresAt: '2027-03-01T00:00:00Z',
    });

    const api = liveIntegration('acc-1');
    const result = await api.credentials.issue({
      name: 'Warehouse Sync',
      scopes: ['orders:read'],
      expiresAt: '2027-03-01T00:00:00Z',
    });

    expect(merchantApi.generateApiKey).toHaveBeenCalledWith('m-1', {
      label: 'Warehouse Sync',
      environment: 'PRODUCTION',
      scopes: 'orders:read',
      expiresAt: '2027-03-01T00:00:00Z',
    });
    expect(result.credential.name).toBe('Warehouse Sync');
    expect(result.credential.scopes).toEqual(['orders:read']);
    expect(result.credential.expiresAt).toBe('2027-03-01T00:00:00Z');
  });

  it('calls atomic rotateApiKey without calling revokeApiKey or generateApiKey', async () => {
    vi.mocked(merchantApi.rotateApiKey).mockResolvedValue({
      id: 'k-rot',
      keyPrefix: 'sk_live_rot',
      rawApiKey: 'sk_live_rot_secret',
      environment: 'PRODUCTION',
      label: 'Checkout Service',
      scopes: 'orders:read,orders:write',
      expiresAt: '2027-04-01T00:00:00Z',
    });

    const api = liveIntegration('acc-1');
    const result = await api.credentials.rotate('k-active', '2027-04-01T00:00:00Z');

    expect(merchantApi.rotateApiKey).toHaveBeenCalledWith('m-1', 'k-active', '2027-04-01T00:00:00Z');
    expect(merchantApi.revokeApiKey).not.toHaveBeenCalled();
    expect(merchantApi.generateApiKey).not.toHaveBeenCalled();
    expect(result.apiKey).toBe('sk_live_rot_secret');
    expect(result.credential.name).toBe('Checkout Service');
    expect(result.credential.scopes).toEqual(['orders:read', 'orders:write']);
  });
});
