import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import { apiClient } from '../../../lib/api-client';
import { courierDeliveriesApi } from './deliveries.api';
import AssignedDeliveries from '../pages/AssignedDeliveries';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  return { ...actual };
});

vi.mock('../../../lib/api-client', () => ({
  apiClient: {
    get: vi.fn(),
    post: vi.fn(),
    patch: vi.fn(),
  },
}));

vi.mock('../../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../hooks/useCourierLocationSharing', () => ({
  useCourierLocationSharing: () => ({
    isSharing: false,
    lastSentAt: null,
    error: null,
    supported: true,
    permissionState: 'prompt',
  }),
}));

describe('G3-01: courierDeliveriesApi.respondToJobOffer & AssignedDeliveries offer feedback', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('maps ACCEPT and DECLINE to backend { accept: boolean, reason? } payload', async () => {
    vi.mocked(apiClient.post).mockResolvedValue({ data: { success: true } });

    await courierDeliveriesApi.respondToJobOffer('job-1', { decision: 'ACCEPT' });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/dispatch/courier/jobs/job-1/decision',
      { accept: true },
    );

    await courierDeliveriesApi.respondToJobOffer('job-2', { decision: 'DECLINE', reason: 'Too far' });
    expect(apiClient.post).toHaveBeenCalledWith(
      '/dispatch/courier/jobs/job-2/decision',
      { accept: false, reason: 'Too far' },
    );
  });

  it('displays error alert and does not show success when offer decision fails', async () => {
    vi.mocked(apiClient.get).mockImplementation((url: string) => {
      if (url.includes('/dispatch/courier/jobs/my-jobs')) {
        return Promise.resolve({
          data: {
            success: true,
            data: [
              {
                id: 'job-99',
                trackingNumber: 'SWF-2026-OFFER1',
                status: 'ASSIGNED_PENDING_ACCEPTANCE',
                pickupCity: 'Colombo',
                deliveryCity: 'Kandy',
                parcelWeightKg: 2,
                priority: 'STANDARD',
              },
            ],
          },
        });
      }
      return Promise.resolve({ data: { content: [], page: 0, size: 20, hasNext: false } });
    });

    vi.mocked(apiClient.post).mockRejectedValue({
      response: { data: { message: 'Offer window expired' } },
    });

    const queryClient = new QueryClient({
      defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
    });

    render(
      <QueryClientProvider client={queryClient}>
        <MemoryRouter>
          <AssignedDeliveries />
        </MemoryRouter>
      </QueryClientProvider>,
    );

    const acceptBtn = await screen.findByRole('button', { name: /Accept/i });
    fireEvent.click(acceptBtn);

    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('Offer window expired');
    expect(screen.queryByText(/Delivery offer accepted/i)).not.toBeInTheDocument();

    await waitFor(() => {
      expect(apiClient.post).toHaveBeenCalledWith(
        '/dispatch/courier/jobs/job-99/decision',
        { accept: true },
      );
    });
  });
});
