import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import BulkBooking from './BulkBooking';
import { merchantApi } from '../api/merchant.api';

vi.mock('lucide-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('lucide-react')>()),
}));

const showToast = vi.fn();

vi.mock('../../../components/shared/toastContext', () => ({
  useToast: () => ({ showToast }),
}));

vi.mock('../../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../api/merchant.api', () => ({
  merchantApi: {
    getMyProfile: vi.fn(),
    createBulkOrders: vi.fn(),
  },
}));

describe('G3-12: BulkBooking reliability, real pickup address & CSV import', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(merchantApi.getMyProfile).mockResolvedValue({
      id: 'm-1',
      addresses: [
        {
          id: 'addr-1',
          hubName: 'Kandy Hub',
          addressLine1: '88 Peradeniya Rd',
          city: 'Kandy',
          district: 'Kandy',
          latitude: 7.29,
          longitude: 80.63,
          contactPhone: '+94771234567',
          isPrimaryPickup: true,
        },
      ],
    } as never);
  });

  it('hydrates real pickup address from merchant profile and sends it in bulk payload', async () => {
    vi.mocked(merchantApi.createBulkOrders).mockResolvedValue({
      totalCount: 1,
      successCount: 1,
      failureCount: 0,
      successfulOrders: [{ id: 'o-1' }],
      failedOrders: [],
    });

    render(
      <MemoryRouter>
        <BulkBooking />
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue('88 Peradeniya Rd')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Amal Perera'), { target: { value: 'Nimal' } });
    fireEvent.change(screen.getByPlaceholderText('077-XXXXXXX'), { target: { value: '+94771112222' } });
    fireEvent.change(screen.getByPlaceholderText('12 Main Street'), { target: { value: '10 Temple Rd' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit 1 Parcel/i }));

    await waitFor(() => {
      expect(merchantApi.createBulkOrders).toHaveBeenCalledWith(
        expect.arrayContaining([
          expect.objectContaining({
            pickupAddress: {
              street: '88 Peradeniya Rd',
              city: 'Kandy',
              district: 'Kandy',
            },
          }),
        ]),
      );
    });
    expect(await screen.findByText(/1 of 1 parcel\(s\) were created/i)).toBeInTheDocument();
  });

  it('does not show fake success when backend returns successCount 0', async () => {
    vi.mocked(merchantApi.createBulkOrders).mockResolvedValue({
      totalCount: 1,
      successCount: 0,
      failureCount: 1,
      successfulOrders: [],
      failedOrders: [{ index: 0, errorCode: 'CREATION_FAILED', errorMessage: 'Invalid phone number' }],
    });

    render(
      <MemoryRouter>
        <BulkBooking />
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue('88 Peradeniya Rd')).toBeInTheDocument();

    fireEvent.change(screen.getByPlaceholderText('Amal Perera'), { target: { value: 'Nimal' } });
    fireEvent.change(screen.getByPlaceholderText('077-XXXXXXX'), { target: { value: 'bad' } });
    fireEvent.change(screen.getByPlaceholderText('12 Main Street'), { target: { value: '10 Temple Rd' } });
    fireEvent.click(screen.getByRole('button', { name: /Submit 1 Parcel/i }));

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid phone number');
    expect(screen.queryByText(/Bulk Booking Submitted/i)).not.toBeInTheDocument();
  });
});
