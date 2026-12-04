import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { MemoryRouter } from 'react-router-dom';
import ProofOfDelivery from './ProofOfDelivery';
import { courierDeliveriesApi } from '../api/deliveries.api';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<typeof import('lucide-react')>();
  return { ...actual };
});

vi.mock('../api/deliveries.api', () => ({
  courierDeliveriesApi: {
    getAssignedDeliveries: vi.fn(),
  },
}));

vi.mock('../api/proofOfDelivery.api', () => ({
  proofOfDeliveryApi: {
    requestOtp: vi.fn(),
    verifyOtp: vi.fn(),
    uploadPhoto: vi.fn(),
    completeDelivery: vi.fn(),
  },
}));

vi.mock('../../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

function renderPod(status: string) {
  vi.mocked(courierDeliveriesApi.getAssignedDeliveries).mockResolvedValue({
    content: [
      {
        assignmentId: 101,
        parcelId: 'prc_100',
        trackingNumber: 'SWF-2026-POD1',
        recipientName: 'Nimal Perera',
        recipientPhone: '+94771234567',
        deliveryAddress: 'No 12, Kandy',
        status,
        scheduledDate: null,
        assignedAt: '2026-12-04T10:00:00Z',
      },
    ],
    page: 0,
    size: 20,
    hasNext: false,
  });

  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });

  return render(
    <QueryClientProvider client={queryClient}>
      <MemoryRouter>
        <ProofOfDelivery />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('G3-02: ProofOfDelivery status eligibility', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it.each(['in_transit', 'out_for_delivery'])(
    'enables Request OTP and photo input when parcel status is %s',
    async (status) => {
      renderPod(status);

      const select = await screen.findByLabelText(/Assigned parcel/i);
      fireEvent.change(select, { target: { value: '101' } });

      const requestOtpBtn = screen.getByRole('button', { name: /Request OTP/i });
      const photoInput = document.getElementById('pod-photo') as HTMLInputElement;

      expect(requestOtpBtn).not.toBeDisabled();
      expect(photoInput.disabled).toBe(false);
    },
  );

  it('keeps Request OTP and photo input disabled when parcel status is picked_up', async () => {
    renderPod('picked_up');

    const select = await screen.findByLabelText(/Assigned parcel/i);
    fireEvent.change(select, { target: { value: '101' } });

    const requestOtpBtn = screen.getByRole('button', { name: /Request OTP/i });
    const photoInput = document.getElementById('pod-photo') as HTMLInputElement;

    expect(requestOtpBtn).toBeDisabled();
    expect(photoInput.disabled).toBe(true);
    expect(screen.getByText(/in transit or out for delivery/i)).toBeInTheDocument();
  });
});
