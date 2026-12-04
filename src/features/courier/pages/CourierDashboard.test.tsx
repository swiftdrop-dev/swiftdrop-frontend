import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import CourierDashboard from './CourierDashboard';
import { courierApi } from '../api/courier.api';
import { courierDeliveriesApi } from '../api/deliveries.api';

vi.mock('lucide-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('lucide-react')>()),
}));

vi.mock('../../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../api/courier.api', () => ({
  courierApi: {
    getCurrentProfile: vi.fn(),
    updateAvailability: vi.fn(),
  },
}));

vi.mock('../api/deliveries.api', () => ({
  courierDeliveriesApi: {
    getJobOffers: vi.fn(),
  },
}));

function renderDashboard() {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false }, mutations: { retry: false } },
  });
  return render(
    <QueryClientProvider client={client}>
      <MemoryRouter>
        <CourierDashboard />
      </MemoryRouter>
    </QueryClientProvider>,
  );
}

describe('G3-19: CourierDashboard availability toggle', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(courierDeliveriesApi.getJobOffers).mockResolvedValue([]);
    vi.mocked(courierApi.getCurrentProfile).mockResolvedValue({
      id: 'cou-1',
      name: 'Ruwan Silva',
      vehicleType: 'MOTORCYCLE',
      vehiclePlate: 'WP-1234',
      available: true,
      rating: 4.8,
      deliveriesToday: 3,
      totalDeliveries: 42,
    } as never);
  });

  it('loads real availability and toggles off duty via courierApi.updateAvailability', async () => {
    vi.mocked(courierApi.updateAvailability).mockResolvedValue({
      id: 'cou-1',
      name: 'Ruwan Silva',
      vehicleType: 'MOTORCYCLE',
      vehiclePlate: 'WP-1234',
      available: false,
      rating: 4.8,
      deliveriesToday: 3,
      totalDeliveries: 42,
    } as never);

    renderDashboard();

    const toggleBtn = await screen.findByRole('button', { name: /Go Off Duty/i });
    fireEvent.click(toggleBtn);

    await waitFor(() => {
      expect(courierApi.updateAvailability).toHaveBeenCalledWith(false);
    });
    expect(await screen.findByRole('status')).toHaveTextContent('Off duty');
    expect(screen.getByRole('button', { name: /Go Available/i })).toBeInTheDocument();
  });

  it('displays error alert when availability update fails', async () => {
    vi.mocked(courierApi.updateAvailability).mockRejectedValue(new Error('Courier service unavailable'));

    renderDashboard();

    const toggleBtn = await screen.findByRole('button', { name: /Go Off Duty/i });
    fireEvent.click(toggleBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent('Courier service unavailable');
  });
});
