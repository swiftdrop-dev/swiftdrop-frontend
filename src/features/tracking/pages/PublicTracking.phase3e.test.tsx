import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import PublicTracking from './PublicTracking';
import { trackingApi } from '../api/tracking.api';

vi.mock('lucide-react', async (importOriginal) => {
  const actual = await importOriginal<Record<string, unknown>>();
  return {
    ...actual,
    ArrowLeft: () => null,
    Search: () => null,
    Package: () => null,
    MapPin: () => null,
    Clock: () => null,
    ShieldCheck: () => null,
    CheckCircle2: () => null,
    Truck: () => null,
    AlertTriangle: () => null,
    XCircle: () => null,
    Radio: () => null,
  };
});

vi.mock('../api/tracking.api', () => ({
  trackingApi: {
    getPublicTracking: vi.fn(),
  },
}));

vi.mock('../hooks/useLiveTracking', () => ({
  useLiveTracking: () => ({
    streamState: 'idle',
    revision: 0,
  }),
}));

describe('PublicTracking (Phase 3E G3-20C)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not render hardcoded Origin Hub / Destination Area placeholders or fabricated timeline items', async () => {
    vi.mocked(trackingApi.getPublicTracking).mockResolvedValue({
      trackingNumber: 'SWF-2026-001',
      status: 'pending',
      pickupCity: null,
      pickupDistrict: null,
      deliveryCity: null,
      deliveryDistrict: null,
      timeline: [],
    });

    render(
      <MemoryRouter initialEntries={['/track?number=SWF-2026-001']}>
        <PublicTracking />
      </MemoryRouter>
    );

    expect(await screen.findByText('SWF-2026-001')).toBeInTheDocument();
    expect(screen.queryByText('Origin Hub')).not.toBeInTheDocument();
    expect(screen.queryByText('Destination Area')).not.toBeInTheDocument();
    expect(screen.queryByText('Recent Activity')).not.toBeInTheDocument();
  });

  it('distinguishes 404 not-found from backend 500 error with Retry', async () => {
    vi.mocked(trackingApi.getPublicTracking).mockRejectedValueOnce({
      response: { status: 404 },
    });

    render(
      <MemoryRouter initialEntries={['/track?number=SWF-MISSING']}>
        <PublicTracking />
      </MemoryRouter>
    );

    expect(await screen.findByText(/No parcel found with this tracking number/i)).toBeInTheDocument();

    vi.mocked(trackingApi.getPublicTracking).mockRejectedValueOnce({
      response: { status: 500 },
    });

    const input = screen.getByLabelText(/Tracking number/i);
    fireEvent.change(input, { target: { value: 'SWF-ERROR-500' } });
    fireEvent.submit(input.closest('form')!);

    expect(await screen.findByRole('alert')).toHaveTextContent(/temporarily unavailable/i);
    expect(screen.getByRole('button', { name: /Retry/i })).toBeInTheDocument();
  });
});
