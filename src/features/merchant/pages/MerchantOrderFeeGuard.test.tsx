import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Routes, Route } from 'react-router-dom';
import MerchantOrderDetail from './MerchantOrderDetail';
import { useMerchantOrder } from '../hooks/useMerchantOrders';

vi.mock('../hooks/useMerchantOrders', () => ({
  useMerchantOrder: vi.fn(),
}));

function renderOrderDetail(orderId = 'ord-1') {
  return render(
    <MemoryRouter initialEntries={[`/merchant/orders/${orderId}`]}>
      <Routes>
        <Route path="/merchant/orders/:id" element={<MerchantOrderDetail />} />
      </Routes>
    </MemoryRouter>
  );
}

describe('MerchantOrderDetail fee null-safety (Phase 3E G3-21B)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('renders formatted numeric fee when deliveryFee is present', () => {
    vi.mocked(useMerchantOrder).mockReturnValue({
      isFetching: false,
      error: null,
      data: {
        orderId: 'ord-1',
        merchantOrderRef: 'REF-1',
        trackingNumber: 'SWF-FEE-1',
        parcelId: 'prc-1',
        status: 'CREATED',
        deliveryFee: 450,
        totalFee: 450,
        currency: 'LKR',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
        details: {
          merchantOrderRef: 'REF-1',
          recipient: { name: 'Alice', phone: '+94771234567' },
          pickupAddress: { addressLine1: '1 Main St', city: 'Colombo' },
          deliveryAddress: { addressLine1: '2 Galle Rd', city: 'Galle' },
          weightKg: 1.5,
        },
      },
    } as any);

    renderOrderDetail('ord-1');
    expect(screen.getAllByText('LKR 450.00')).toHaveLength(2);
  });

  it('renders "Fee unavailable" without crashing when deliveryFee is null', () => {
    vi.mocked(useMerchantOrder).mockReturnValue({
      isFetching: false,
      error: null,
      data: {
        orderId: 'ord-2',
        merchantOrderRef: 'REF-2',
        trackingNumber: 'SWF-FEE-2',
        parcelId: 'prc-2',
        status: 'CREATED',
        deliveryFee: null,
        totalFee: null,
        currency: 'LKR',
        createdAt: '2026-12-01T10:00:00Z',
        updatedAt: '2026-12-01T10:00:00Z',
        details: {
          merchantOrderRef: 'REF-2',
          recipient: { name: 'Bob', phone: '+94779999999' },
          pickupAddress: { addressLine1: '1 Main St', city: 'Colombo' },
          deliveryAddress: { addressLine1: '2 Galle Rd', city: 'Galle' },
          weightKg: 2.0,
        },
      },
    } as any);

    renderOrderDetail('ord-2');
    expect(screen.getAllByText('Fee unavailable')).toHaveLength(2);
    expect(screen.queryByText('LKR 0.00')).not.toBeInTheDocument();
  });
});
