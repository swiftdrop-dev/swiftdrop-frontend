import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import DispatcherParcels from './DispatcherParcels';
import { ORDER_STATUSES } from '../../merchant/types/merchant-order.types';
import { adminParcelsApi } from '../api/admin-parcels.api';

vi.mock('lucide-react', async (importOriginal) => ({
  ...(await importOriginal<typeof import('lucide-react')>()),
}));

vi.mock('../../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

vi.mock('../api/admin-parcels.api', () => ({
  adminParcelsApi: {
    getAllParcels: vi.fn(),
  },
}));

describe('G3-10: Order & Dispatcher status filters', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminParcelsApi.getAllParcels).mockResolvedValue({
      content: [],
      totalPages: 1,
      totalElements: 0,
      number: 0,
      size: 15,
    } as never);
  });

  it('includes CREATED in merchant ORDER_STATUSES', () => {
    expect(ORDER_STATUSES).toContain('CREATED');
  });

  it('renders dispatcher status filter tabs for created, out_for_delivery, failed, and returned', async () => {
    render(
      <MemoryRouter>
        <DispatcherParcels />
      </MemoryRouter>,
    );

    expect(screen.getByRole('button', { name: 'Created' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Out For Delivery' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Failed' })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Returned' })).toBeInTheDocument();
  });
});
