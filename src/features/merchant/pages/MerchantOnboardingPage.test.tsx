import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import MerchantOnboardingPage from './MerchantOnboardingPage';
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
    register: vi.fn(),
    updateProfile: vi.fn(),
    addAddress: vi.fn(),
    setBankAccount: vi.fn(),
    uploadDocument: vi.fn(),
    submitForReview: vi.fn(),
  },
}));

describe('G3-04: MerchantOnboardingPage KYC & error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('does not advance to step 2 or show fake success when registration API fails', async () => {
    vi.mocked(merchantApi.getMyProfile).mockRejectedValue({ response: { status: 404 } });
    vi.mocked(merchantApi.register).mockRejectedValue(new Error('Registration number already exists'));

    render(
      <MemoryRouter>
        <MerchantOnboardingPage />
      </MemoryRouter>,
    );

    fireEvent.change(screen.getByPlaceholderText(/Acme Lanka Logistics/i), { target: { value: 'Acme Corp' } });
    fireEvent.change(screen.getByPlaceholderText(/PV-123456/i), { target: { value: 'PV-999' } });
    fireEvent.change(screen.getByPlaceholderText(/Nimal Perera/i), { target: { value: 'Nimal' } });
    fireEvent.change(screen.getByPlaceholderText(/\+94 77 123 4567/i), { target: { value: '+94771234567' } });
    fireEvent.change(screen.getByPlaceholderText(/nimal@acme\.lk/i), { target: { value: 'nimal@acme.lk' } });

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Registration number already exists', 'error');
    });
    // Must stay on Step 1
    expect(screen.getByText(/1\. Legal Business Profile/i)).toBeInTheDocument();
  });

  it('hydrates saved profile data and offers only backend-supported KYC document types', async () => {
    vi.mocked(merchantApi.getMyProfile).mockResolvedValue({
      id: 'm-1',
      userId: 'u-1',
      businessName: 'Hydrated Logistics',
      registrationNumber: 'PV-101',
      businessType: 'PRIVATE_LIMITED',
      status: 'DRAFT',
      pricingTier: 'STANDARD',
      primaryContactName: 'Kamal',
      primaryContactPhone: '+94770001111',
      primaryContactEmail: 'kamal@hydrated.lk',
      contactName: 'Kamal',
      contactPhone: '+94770001111',
      contactEmail: 'kamal@hydrated.lk',
      pickupStreet: '10 Galle Rd',
      pickupCity: 'Colombo',
      pickupDistrict: 'Colombo',
      createdAt: '2026-11-01T00:00:00Z',
      updatedAt: '2026-11-01T00:00:00Z',
      addresses: [
        {
          id: 'addr-1',
          hubName: 'Saved Hub',
          addressLine1: '10 Galle Rd',
          city: 'Colombo',
          district: 'Colombo',
          latitude: 6.9,
          longitude: 79.8,
          contactPhone: '+94770001111',
          isPrimaryPickup: true,
        },
      ],
      bankAccount: {
        id: 'bank-1',
        bankName: 'Sampath Bank',
        branchName: 'Fort',
        maskedAccountNumber: '****4321',
        accountHolderName: 'Hydrated Logistics',
        settlementCycle: 'WEEKLY',
        isVerified: false,
      },
      documents: [
        {
          id: 'doc-1',
          documentType: 'DIRECTOR_NIC_PASSPORT',
          documentName: 'Director_NIC.pdf',
          fileUrl: 'https://storage.example/nic.pdf',
          verificationStatus: 'PENDING',
        },
      ],
      apiCredentials: [],
    });
    vi.mocked(merchantApi.updateProfile).mockImplementation(async () =>
      (await merchantApi.getMyProfile()),
    );

    render(
      <MemoryRouter>
        <MerchantOnboardingPage />
      </MemoryRouter>,
    );

    expect(await screen.findByDisplayValue('Hydrated Logistics')).toBeInTheDocument();

    // Advance Steps 1 -> 2 -> 3 -> 4 (existing saved records should not fail)
    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/i }));
    expect(await screen.findByDisplayValue('Saved Hub')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/i }));
    expect(await screen.findByDisplayValue('Sampath Bank')).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Save & Continue/i }));
    expect(await screen.findByText('Director_NIC.pdf')).toBeInTheDocument();

    // Verify backend-valid KYC options are present and invalid OTHER/DIRECTOR_ID are absent
    const options = screen.getAllByRole('option').map((o) => (o as HTMLOptionElement).value);
    expect(options).toEqual([
      'BUSINESS_REGISTRATION',
      'TAX_CERTIFICATE',
      'DIRECTOR_NIC_PASSPORT',
      'UTILITY_BILL',
      'BANK_PASSBOOK',
    ]);
  });
});
