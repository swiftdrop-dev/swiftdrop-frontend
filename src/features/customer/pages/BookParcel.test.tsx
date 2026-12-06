import { fireEvent, render, screen } from '@testing-library/react';
import type { ReactNode } from 'react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import BookParcel from './BookParcel';

vi.mock('../../../components/layout/DashboardLayout', () => ({ default: ({ children }: { children: ReactNode }) => <>{children}</> }));
vi.mock('../../../components/shared/toastContext', () => ({ useToast: () => ({ showToast: vi.fn() }) }));
vi.mock('../../auth/context/useAuth', () => ({ useAuth: () => ({ user: { id: 'u1', name: 'Nadia', email: 'nadia@example.test', role: 'customer' } }) }));
vi.mock('../services/customer-parcel.api', () => ({ customerParcelApi: { bookParcel: vi.fn() } }));
vi.mock('../../../services/pricing.service', () => ({
  pricingService: { estimateFee: vi.fn(() => new Promise(() => undefined)) },
  mapDistrictToZoneCode: (d: string) => `ZONE_${d.toUpperCase()}`,
}));

const renderPage = () => render(<MemoryRouter><BookParcel /></MemoryRouter>);

describe('BookParcel recipient email', () => {
  it('asks for the recipient email as a required email field, explaining why', () => {
    renderPage();
    const email = screen.getByLabelText(/Recipient Email/) as HTMLInputElement;
    expect(email).toHaveAttribute('type', 'email');
    expect(email).toBeRequired();
    expect(screen.getByText(/delivery code is emailed here/i)).toBeInTheDocument();
  });

  it('will not leave the recipient step without a valid email', () => {
    renderPage();
    const email = screen.getByLabelText(/Recipient Email/) as HTMLInputElement;
    expect(email.checkValidity()).toBe(false);
    fireEvent.change(email, { target: { value: 'not-an-email' } });
    expect(email.checkValidity()).toBe(false);
    fireEvent.change(email, { target: { value: 'kamal@example.test' } });
    expect(email.checkValidity()).toBe(true);
    expect(email.form?.checkValidity()).toBe(false); // other required step-1 fields are still empty
  });
});

describe('BookParcel pickup pin (D13)', () => {
  it('offers an optional pickup pin with "Use my location"', () => {
    renderPage();
    expect(screen.getByText(/Pickup location on the map \(optional\)/)).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Use my location/ })).toBeInTheDocument();
    expect(screen.getByText(/Without a pin, a dispatcher assigns it/)).toBeInTheDocument();
  });
});
