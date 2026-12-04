import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import CustomerDashboard from './CustomerDashboard';
import { customerParcelApi } from '../services/customer-parcel.api';

vi.mock('lucide-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('lucide-react')>()),
}));

vi.mock('../../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../../auth/context/useAuth', () => ({
  useAuth: () => ({ user: { id: 'u-1', name: 'Kasun Perera', role: 'customer' } }),
}));

vi.mock('../services/customer-parcel.api', () => ({
  customerParcelApi: {
    getMyParcels: vi.fn(),
  },
}));

describe('G3-19: CustomerDashboard empty, populated, and error states', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows empty state when backend succeeds with zero parcels', async () => {
    vi.mocked(customerParcelApi.getMyParcels).mockResolvedValue({
      content: [],
      page: 0,
      size: 20,
      hasNext: false,
    });

    render(
      <MemoryRouter>
        <CustomerDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByText('No parcels yet')).toBeInTheDocument();
  });

  it('shows populated table when backend returns parcels', async () => {
    vi.mocked(customerParcelApi.getMyParcels).mockResolvedValue({
      content: [
        {
          id: 'p-1',
          trackingNumber: 'SWF-CUST-001',
          status: 'in_transit',
          senderId: 'u-1',
          recipientName: 'Nimali',
          recipientPhone: '+94771112222',
          recipientAddress: '10 Main St, Kandy, Kandy',
          pickupAddress: '5 Galle Rd, Colombo, Colombo',
          weightKg: 2,
          parcelSize: 'sm',
          totalFee: 550,
          createdAt: '2026-11-01T10:00:00Z',
        },
      ],
      page: 0,
      size: 20,
      hasNext: false,
    } as never);

    render(
      <MemoryRouter>
        <CustomerDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByText('SWF-CUST-001')).toBeInTheDocument();
  });

  it('shows explicit error alert with Retry instead of No parcels yet when API fails', async () => {
    vi.mocked(customerParcelApi.getMyParcels).mockRejectedValue(new Error('Parcel service unreachable'));

    render(
      <MemoryRouter>
        <CustomerDashboard />
      </MemoryRouter>,
    );

    expect(await screen.findByRole('alert')).toHaveTextContent('Parcel service unreachable');
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
    expect(screen.queryByText('No parcels yet')).not.toBeInTheDocument();
  });
});
