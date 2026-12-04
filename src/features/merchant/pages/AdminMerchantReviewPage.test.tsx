import React from 'react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import AdminMerchantReviewPage from './AdminMerchantReviewPage';
import { adminMerchantApi } from '../api/merchant.api';
import type { MerchantProfile } from '../types/merchant.types';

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
  adminMerchantApi: {
    getMerchants: vi.fn(),
    getMerchantById: vi.fn(),
    getAuditLogs: vi.fn(),
    approveMerchant: vi.fn(),
    rejectMerchant: vi.fn(),
    verifyDocument: vi.fn(),
  },
}));

const sampleMerchant: MerchantProfile = {
  id: 'm-100',
  userId: 'u-100',
  businessName: 'Lanka Mart Pvt Ltd',
  registrationNumber: 'PV-5555',
  businessType: 'PRIVATE_LIMITED',
  status: 'SUBMITTED',
  pricingTier: 'STANDARD',
  primaryContactName: 'Saman',
  primaryContactPhone: '+94771112222',
  primaryContactEmail: 'saman@lankamart.lk',
  contactName: 'Saman',
  contactPhone: '+94771112222',
  contactEmail: 'saman@lankamart.lk',
  pickupStreet: '50 Duplication Rd',
  pickupCity: 'Colombo',
  pickupDistrict: 'Colombo',
  createdAt: '2026-11-01T00:00:00Z',
  updatedAt: '2026-11-01T00:00:00Z',
  addresses: [],
  documents: [
    {
      id: 'doc-1',
      documentType: 'BUSINESS_REGISTRATION',
      documentName: 'BR.pdf',
      fileUrl: 'https://storage.example/br.pdf',
      verificationStatus: 'PENDING',
    },
  ],
  apiCredentials: [],
};

describe('G3-06: AdminMerchantReviewPage review & error handling', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    vi.mocked(adminMerchantApi.getMerchants).mockResolvedValue({
      content: [sampleMerchant],
      totalElements: 1,
      totalPages: 1,
      size: 50,
      number: 0,
    });
    vi.mocked(adminMerchantApi.getMerchantById).mockResolvedValue(sampleMerchant);
    vi.mocked(adminMerchantApi.getAuditLogs).mockResolvedValue([
      {
        id: 'log-1',
        action: 'MERCHANT_SUBMITTED',
        performedByRole: 'ROLE_MERCHANT',
        notes: 'Submitted for verification',
        createdAt: '2026-11-01T01:00:00Z',
      },
    ]);
  });

  it('approves merchant, passes notes, and displays the one-time initialApiKey', async () => {
    vi.mocked(adminMerchantApi.approveMerchant).mockResolvedValue({
      merchant: { ...sampleMerchant, status: 'APPROVED' },
      initialApiKey: {
        id: 'key-1',
        keyPrefix: 'sk_live_init_',
        rawApiKey: 'sk_live_init_one_time_secret',
        environment: 'PRODUCTION',
      },
    });

    render(
      <MemoryRouter>
        <AdminMerchantReviewPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Inspect & Review/i }));
    const notesInput = await screen.findByPlaceholderText(/Verified BR against ROC/i);
    fireEvent.change(notesInput, { target: { value: 'ROC verified' } });
    fireEvent.click(screen.getByRole('button', { name: /Approve & Issue API Key/i }));

    await waitFor(() => {
      expect(adminMerchantApi.approveMerchant).toHaveBeenCalledWith('m-100', 'ROC verified');
    });
    expect(await screen.findByText('sk_live_init_one_time_secret')).toBeInTheDocument();
  });

  it('surfaces error toast and does not fake APPROVED status when approval API fails', async () => {
    vi.mocked(adminMerchantApi.approveMerchant).mockRejectedValue(new Error('Approval denied by policy'));

    render(
      <MemoryRouter>
        <AdminMerchantReviewPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Inspect & Review/i }));
    fireEvent.click(await screen.findByRole('button', { name: /Approve & Issue API Key/i }));

    await waitFor(() => {
      expect(showToast).toHaveBeenCalledWith('Approval denied by policy', 'error');
    });
    expect(screen.queryByText(/Verified and active merchant profile/i)).not.toBeInTheDocument();
  });

  it('verifies document with VERIFIED status (not APPROVED)', async () => {
    vi.mocked(adminMerchantApi.verifyDocument).mockResolvedValue({
      ...sampleMerchant.documents[0],
      verificationStatus: 'VERIFIED',
    });

    render(
      <MemoryRouter>
        <AdminMerchantReviewPage />
      </MemoryRouter>,
    );

    fireEvent.click(await screen.findByRole('button', { name: /Inspect & Review/i }));
    const verifyBtn = await screen.findByTitle('Verify Document');
    fireEvent.click(verifyBtn);

    await waitFor(() => {
      expect(adminMerchantApi.verifyDocument).toHaveBeenCalledWith('m-100', 'doc-1', 'VERIFIED');
    });
    expect(await screen.findByText('VERIFIED')).toBeInTheDocument();
  });
});
