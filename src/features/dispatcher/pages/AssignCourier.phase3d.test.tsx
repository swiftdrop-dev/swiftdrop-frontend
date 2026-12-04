import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AssignCourier from './AssignCourier';
import { dispatchApi } from '../api/dispatch.api';
import { courierApi } from '../../courier/api/courier.api';
import { pricingService } from '../../../services/pricing.service';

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

vi.mock('../api/dispatch.api', () => ({
  dispatchApi: {
    getUnassignedQueue: vi.fn(),
    getActiveAssignments: vi.fn(),
    getCandidates: vi.fn(),
    manualAssign: vi.fn(),
    autoDispatch: vi.fn(),
  },
}));

vi.mock('../../courier/api/courier.api', () => ({
  courierApi: {
    getAllCouriers: vi.fn(),
  },
}));

vi.mock('../../../services/pricing.service', () => ({
  pricingService: {
    getActiveZones: vi.fn(),
  },
}));

describe('G3-17: AssignCourier real zones, reactive radius, and zero-assignment handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(pricingService.getActiveZones).mockResolvedValue([
      { id: 1, code: 'ZONE_WP_COLOMBO', name: 'Western Province (Colombo)', isActive: true },
      { id: 2, code: 'ZONE_CP_KANDY', name: 'Central Province (Kandy)', isActive: true },
    ]);
    vi.mocked(courierApi.getAllCouriers).mockResolvedValue([]);
    vi.mocked(dispatchApi.getActiveAssignments).mockResolvedValue([]);
    vi.mocked(dispatchApi.getUnassignedQueue).mockResolvedValue({
      content: [
        {
          id: 'job-1',
          trackingNumber: 'SWF-AUTO-1',
          pickupCity: 'Colombo',
          pickupZoneCode: 'ZONE_WP_COLOMBO',
          deliveryCity: 'Kandy',
          priority: 'HIGH',
          requiredVehicleType: 'BIKE',
          status: 'PENDING_DISPATCH',
          createdAt: '2026-11-01T10:00:00Z',
        },
      ],
      totalElements: 1,
      totalPages: 1,
      size: 20,
      number: 0,
    } as never);
    vi.mocked(dispatchApi.getCandidates).mockResolvedValue([]);
  });

  it('populates dispatch zone dropdown from backend zones instead of hardcoded options', async () => {
    render(
      <MemoryRouter>
        <AssignCourier />
      </MemoryRouter>,
    );

    const select = await screen.findByLabelText('Dispatch zone');
    await waitFor(() => {
      const optionValues = Array.from(select.querySelectorAll('option')).map(o => o.value);
      expect(optionValues).toEqual(['ALL', 'ZONE_WP_COLOMBO', 'ZONE_CP_KANDY']);
    });
  });

  it('re-fetches candidates when radius input changes while proximity modal is open', async () => {
    render(
      <MemoryRouter>
        <AssignCourier />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Proximity Match/i }));
    await waitFor(() => {
      expect(dispatchApi.getCandidates).toHaveBeenCalledWith('job-1', 15);
    });

    const radiusInput = screen.getByLabelText('Search radius in kilometers');
    fireEvent.change(radiusInput, { target: { value: '25' } });

    await waitFor(() => {
      expect(dispatchApi.getCandidates).toHaveBeenCalledWith('job-1', 25);
    });
  });

  it('shows warning (not success) when auto-dispatch assigns zero couriers', async () => {
    vi.mocked(dispatchApi.autoDispatch).mockResolvedValue({
      id: 'job-1',
      assignedCount: 0,
    } as never);

    render(
      <MemoryRouter>
        <AssignCourier />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /^Auto$/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith(
        expect.stringContaining('No available courier could be auto-assigned'),
        'warning',
      );
    });
  });
});
