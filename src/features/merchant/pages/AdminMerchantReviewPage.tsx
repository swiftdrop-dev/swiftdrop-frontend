import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldCheck,
  CheckCircle,
  XCircle,
  Search,
  RefreshCw,
  Building2,
  MapPin,
  CreditCard,
  FileText,
  Clock,
  AlertTriangle,
} from 'lucide-react';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { Modal, EmptyState } from '../../../components/shared/SharedComponents';
import { useToast } from '../../../components/shared/toastContext';
import { adminMerchantApi } from '../api/merchant.api';
import { MerchantPagination } from '../components/MerchantPagination';
import { serverMessage } from '../services/server-message';
import { apiClient } from '../../../lib/api-client';
import { API_BASE_URL } from '../../../utils/constants';
import type {
  MerchantProfile,
  MerchantAuditLog,
} from '../types/merchant.types';

const PAGE_SIZE = 20;

const AdminMerchantReviewPage: React.FC = () => {
  const { showToast } = useToast();
  const [merchants, setMerchants] = useState<MerchantProfile[]>([]);
  const [loading, setLoading] = useState<boolean>(true);
  const [statusFilter, setStatusFilter] = useState<string>('SUBMITTED');
  const [search, setSearch] = useState<string>('');
  // The search runs on the server over every application (D38), a moment after typing stops.
  const [query, setQuery] = useState<string>('');
  const [page, setPage] = useState<number>(0);
  const [total, setTotal] = useState<number>(0);

  // Selected merchant review modal
  const [selectedMerchant, setSelectedMerchant] = useState<MerchantProfile | null>(null);
  const [auditLogs, setAuditLogs] = useState<MerchantAuditLog[]>([]);
  const [activeTab, setActiveTab] = useState<'DETAILS' | 'AUDIT'>('DETAILS');
  const [approvalNotes, setApprovalNotes] = useState<string>('');
  const [rejectionReason, setRejectionReason] = useState<string>('');
  const [isRejectModalOpen, setIsRejectModalOpen] = useState<boolean>(false);
  const [actionLoading, setActionLoading] = useState<boolean>(false);
  // The last approve/reject/document action that failed, with the server's reason, shown in the review.
  const [actionError, setActionError] = useState<string | null>(null);

  const [error, setError] = useState<string | null>(null);

  const loadMerchants = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await adminMerchantApi.getMerchants(statusFilter, page, PAGE_SIZE, query);
      setMerchants(res.content || []);
      setTotal(res.totalElements ?? (res.content || []).length);
    } catch (err: unknown) {
      setMerchants([]);
      setTotal(0);
      setError(err instanceof Error ? err.message : 'Failed to retrieve merchant applications');
    } finally {
      setLoading(false);
    }
  }, [statusFilter, page, query]);

  useEffect(() => {
    if (search.trim() === query) return;
    const t = setTimeout(() => {
      setQuery(search.trim());
      setPage(0);
    }, 300);
    return () => clearTimeout(t);
  }, [search, query]);

  useEffect(() => {
    // Fetches from or subscribes to an external system; loading state is part of that sync.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    loadMerchants();
  }, [loadMerchants]);

  const handleOpenReview = async (m: MerchantProfile) => {
    setSelectedMerchant(m);
    setActiveTab('DETAILS');
    setActionError(null);
    setApprovalNotes('');
    setRejectionReason('');
    try {
      const full = await adminMerchantApi.getMerchantById(m.id);
      setSelectedMerchant(full);
    } catch {
      // keep summary
    }
    try {
      const logs = await adminMerchantApi.getAuditLogs(m.id);
      setAuditLogs(logs);
    } catch {
      setAuditLogs([]);
    }
  };

  const handleApprove = async () => {
    if (!selectedMerchant) return;
    setActionLoading(true);
    setActionError(null);
    try {
      const { merchant } = await adminMerchantApi.approveMerchant(selectedMerchant.id, approvalNotes);
      // Show what the server recorded, never an assumed status.
      setSelectedMerchant(prev => prev ? { ...prev, ...merchant } : merchant);
      showToast(`${merchant.businessName} is now ${merchant.status}.`, 'success');
    } catch (err: unknown) {
      const message = serverMessage(err);
      setActionError(`Approval failed: ${message}`);
      showToast(`Approval failed: ${message}`, 'error');
    } finally {
      setActionLoading(false);
      loadMerchants();
    }
  };

  const handleReject = async () => {
    if (!selectedMerchant || !rejectionReason.trim()) {
      showToast('Please provide a formal rejection reason', 'error');
      return;
    }
    setActionLoading(true);
    setActionError(null);
    try {
      const merchant = await adminMerchantApi.rejectMerchant(selectedMerchant.id, rejectionReason);
      setSelectedMerchant(prev => prev ? { ...prev, ...merchant } : merchant);
      setIsRejectModalOpen(false);
      showToast(`${merchant.businessName} is now ${merchant.status}.`, 'warning');
    } catch (err: unknown) {
      const message = serverMessage(err);
      setActionError(`Rejection failed: ${message}`);
      showToast(`Rejection failed: ${message}`, 'error');
    } finally {
      setActionLoading(false);
      loadMerchants();
    }
  };

  const handleVerifyDoc = async (docId: string, approve: boolean) => {
    if (!selectedMerchant) return;
    setActionError(null);
    try {
      const doc = await adminMerchantApi.verifyDocument(selectedMerchant.id, docId, approve ? 'APPROVED' : 'REJECTED');
      setSelectedMerchant(prev => prev ? {
        ...prev,
        documents: prev.documents.map(d => (d.id === docId ? { ...d, verificationStatus: doc.verificationStatus } : d)),
      } : prev);
      showToast(`Document ${String(doc.verificationStatus).toLowerCase()}.`, 'success');
    } catch (err: unknown) {
      const message = serverMessage(err);
      setActionError(`Document review failed: ${message}`);
      showToast(`Document review failed: ${message}`, 'error');
    }
  };

  /** Opens an uploaded KYC file. It needs the admin's token, so it is fetched and shown from memory. */
  const openDocument = async (fileUrl: string) => {
    const popup = window.open('', '_blank');
    try {
      const path = fileUrl.startsWith(API_BASE_URL) ? fileUrl.slice(API_BASE_URL.length) : fileUrl.replace(/^\/api\/v1/, '');
      const res = await apiClient.get<Blob>(path, { responseType: 'blob' });
      const url = URL.createObjectURL(res.data);
      if (popup) popup.location.href = url; else window.open(url, '_blank', 'noopener');
      setTimeout(() => URL.revokeObjectURL(url), 60_000);
    } catch (err: unknown) {
      popup?.close();
      setActionError(`Could not open the document: ${serverMessage(err)}`);
    }
  };


  return (
    <DashboardLayout>
      <div className="page-header" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', flexWrap: 'wrap', gap: 16 }}>
        <div>
          <h1 className="page-title">Merchant Compliance & Verification Portal</h1>
          <p className="page-subtitle">Review onboarding submissions, verify KYC legal documents, and issue API credentials</p>
        </div>
        <button
          className="btn btn-secondary btn-sm"
          onClick={loadMerchants}
          disabled={loading}
          style={{ display: 'flex', alignItems: 'center', gap: 6 }}
        >
          <RefreshCw size={14} className={loading ? 'animate-spin' : ''} /> Refresh Applications
        </button>
      </div>

      {/* Status Filter Tabs & Search */}
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 20, flexWrap: 'wrap', gap: 14 }}>
        <div className="tabs">
          {['ALL', 'SUBMITTED', 'APPROVED', 'REJECTED'].map(st => (
            <button
              key={st}
              className={`tab-btn ${statusFilter === st ? 'active' : ''}`}
              onClick={() => { setStatusFilter(st); setPage(0); }}
            >
              {st === 'SUBMITTED' ? 'Pending Review' : st.replace('_', ' ')}
            </button>
          ))}
        </div>

        <div className="search-input-wrapper">
          <Search size={16} />
          <input
            placeholder="Search business, reg #, email..."
            value={search}
            onChange={e => setSearch(e.target.value)}
          />
        </div>
      </div>

      {error && (
        <div style={{
          marginBottom: 20,
          padding: '12px 16px',
          borderRadius: 8,
          backgroundColor: 'rgba(239, 68, 68, 0.12)',
          border: '1px solid rgba(239, 68, 68, 0.4)',
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'space-between',
          color: 'var(--text-primary)',
        }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <AlertTriangle size={20} color="var(--danger)" />
            <span>{error}</span>
          </div>
          <button className="btn btn-secondary btn-sm" onClick={() => loadMerchants()}>Retry</button>
        </div>
      )}

      {/* Applications Table */}
      <div className="card">
        <div className="table-wrapper">
          {loading ? (
            <div style={{ textAlign: 'center', padding: '48px 24px', color: 'var(--text-muted)' }}>
              <RefreshCw size={32} className="animate-spin" style={{ margin: '0 auto 12px', color: 'var(--primary)' }} />
              <p style={{ fontSize: 14, fontWeight: 600 }}>Loading merchant applications...</p>
            </div>
          ) : merchants.length === 0 ? (
            <EmptyState
              icon={<ShieldCheck size={36} color="var(--success)" />}
              title="No merchant applications found"
              description="No applications match the selected criteria."
            />
          ) : (
            <table className="table">
              <thead>
                <tr>
                  <th>Business Name</th>
                  <th>Reg. Number</th>
                  <th>Type</th>
                  <th>Tier</th>
                  <th>Contact Person</th>
                  <th>Status</th>
                  <th>Submitted At</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {merchants.map((m, idx) => (
                  <tr key={m.id} className="animate-fade-in" style={{ animationDelay: `${idx * 40}ms` }}>
                    <td>
                      <div>
                        <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)' }}>{m.businessName}</p>
                        {m.tradeName && <span style={{ fontSize: 11, color: 'var(--text-muted)' }}>DBA: {m.tradeName}</span>}
                      </div>
                    </td>
                    <td>
                      <span style={{ fontFamily: 'var(--font-mono)', fontSize: 12, fontWeight: 600 }}>
                        {m.registrationNumber}
                      </span>
                    </td>
                    <td style={{ fontSize: 12 }}>{(m.businessType || '').replace(/_/g, ' ')}</td>
                    <td>
                      <span style={{ fontSize: 11, padding: '2px 8px', borderRadius: 10, background: 'var(--bg-hover)', border: '1px solid var(--border)', fontWeight: 600 }}>
                        {m.pricingTier}
                      </span>
                    </td>
                    <td>
                      <div>
                        <p style={{ fontWeight: 600, fontSize: 13 }}>{m.primaryContactName}</p>
                        <p style={{ fontSize: 11, color: 'var(--text-muted)' }}>{m.primaryContactEmail}</p>
                      </div>
                    </td>
                    <td>
                      <span style={{
                        padding: '3px 8px', borderRadius: 99, fontSize: 11, fontWeight: 700,
                        background: m.status === 'APPROVED' ? 'var(--success-bg)' : m.status === 'SUBMITTED' ? 'rgba(59, 130, 246, 0.1)' : 'var(--bg-hover)',
                        color: m.status === 'APPROVED' ? 'var(--success)' : m.status === 'SUBMITTED' ? '#3b82f6' : 'var(--text-muted)',
                        border: '1px solid var(--border)',
                      }}>
                        {m.status}
                      </span>
                    </td>
                    <td style={{ fontSize: 12, color: 'var(--text-muted)' }}>
                      {new Date(m.createdAt).toLocaleDateString()}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-primary btn-sm"
                        onClick={() => handleOpenReview(m)}
                      >
                        Inspect & Review
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
        {!loading && total > 0 && <MerchantPagination page={page} size={PAGE_SIZE} total={total} onPage={setPage} />}
      </div>

      {/* Review Modal */}
      <Modal
        isOpen={!!selectedMerchant}
        onClose={() => setSelectedMerchant(null)}
        title={`Compliance Review: ${selectedMerchant?.businessName}`}
        size="lg"
      >
        {selectedMerchant && (
          <div>
            {/* Modal Tabs */}
            <div style={{ display: 'flex', gap: 10, borderBottom: '1px solid var(--border)', paddingBottom: 10, marginBottom: 16 }}>
              <button
                className={`tab-btn ${activeTab === 'DETAILS' ? 'active' : ''}`}
                onClick={() => setActiveTab('DETAILS')}
              >
                Application Details & KYC
              </button>
              <button
                className={`tab-btn ${activeTab === 'AUDIT' ? 'active' : ''}`}
                onClick={() => setActiveTab('AUDIT')}
              >
                Audit Trail ({auditLogs.length})
              </button>
            </div>

            {activeTab === 'DETAILS' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 16 }}>
                {/* Status Alert if already approved or rejected */}
                {(selectedMerchant.status === 'APPROVED' || selectedMerchant.status === 'ACTIVE') && (
                  <div style={{ padding: 12, borderRadius: 10, background: 'rgba(16, 185, 129, 0.1)', border: '1px solid var(--success-border)', color: 'var(--success)', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13, fontWeight: 600 }}>
                    <CheckCircle size={16} /> Verified and active merchant profile
                  </div>
                )}
                {selectedMerchant.status === 'REJECTED' && (
                  <div style={{ padding: 12, borderRadius: 10, background: '#fee2e2', border: '1px solid #fecaca', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <AlertTriangle size={16} /> Rejection Reason: {selectedMerchant.rejectionReason || 'Compliance requirements not fulfilled'}
                  </div>
                )}

                {actionError && (
                  <div role="alert" style={{ padding: 12, borderRadius: 10, background: '#fee2e2', border: '1px solid #fecaca', color: '#b91c1c', display: 'flex', alignItems: 'center', gap: 8, fontSize: 13 }}>
                    <AlertTriangle size={16} /> {actionError}
                  </div>
                )}

                {/* Company & Contact Grid */}
                <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14 }}>
                  <div className="card" style={{ padding: 14 }}>
                    <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                      <Building2 size={16} color="var(--primary)" /> Business Registration
                    </p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Reg Number: <strong style={{ color: 'var(--text-primary)' }}>{selectedMerchant.registrationNumber}</strong></p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Tax ID: <strong style={{ color: 'var(--text-primary)' }}>{selectedMerchant.taxIdentificationNumber || 'N/A'}</strong></p>
                    <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Entity Type: <strong style={{ color: 'var(--text-primary)' }}>{selectedMerchant.businessType}</strong></p>
                  </div>

                  <div className="card" style={{ padding: 14 }}>
                    <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                      <CreditCard size={16} color="var(--info)" /> Settlement Bank Account
                    </p>
                    {selectedMerchant.bankAccount ? (
                      <>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Bank: <strong style={{ color: 'var(--text-primary)' }}>{selectedMerchant.bankAccount.bankName}</strong></p>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Account: <strong style={{ color: 'var(--text-primary)' }}>{selectedMerchant.bankAccount.accountNumber}</strong></p>
                        <p style={{ fontSize: 12, color: 'var(--text-muted)' }}>Beneficiary: <strong style={{ color: 'var(--text-primary)' }}>{selectedMerchant.bankAccount.accountHolderName}</strong></p>
                      </>
                    ) : (
                      <p style={{ fontSize: 12, color: 'var(--warning)' }}>No bank account registered</p>
                    )}
                  </div>
                </div>

                {/* Warehouses / Hubs */}
                <div className="card" style={{ padding: 14 }}>
                  <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                    <MapPin size={16} color="var(--primary)" /> Pickup Warehouse Locations ({selectedMerchant.addresses?.length || 0})
                  </p>
                  {selectedMerchant.addresses && selectedMerchant.addresses.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {selectedMerchant.addresses.map(a => (
                        <div key={a.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, background: 'var(--bg-overlay)', padding: '8px 12px', borderRadius: 8 }}>
                          <div>
                            <strong style={{ color: 'var(--text-primary)' }}>{a.hubName}</strong> {a.isPrimaryPickup && <span style={{ color: 'var(--primary)', fontSize: 10, fontWeight: 700 }}>(PRIMARY)</span>}
                            <p style={{ color: 'var(--text-muted)' }}>{a.addressLine1}, {a.city}, {a.district}</p>
                          </div>
                          <span style={{ fontFamily: 'var(--font-mono)', color: 'var(--text-secondary)' }}>
                            GPS: {a.latitude?.toFixed(4)}, {a.longitude?.toFixed(4)}
                          </span>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 12, color: 'var(--warning)' }}>No warehouse registered</p>
                  )}
                </div>

                {/* KYC Documents */}
                <div className="card" style={{ padding: 14 }}>
                  <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--text-primary)', display: 'flex', alignItems: 'center', gap: 6, marginBottom: 10 }}>
                    <FileText size={16} color="var(--warning)" /> Submitted Legal KYC Documents
                  </p>
                  {selectedMerchant.documents && selectedMerchant.documents.length > 0 ? (
                    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
                      {selectedMerchant.documents.map(d => (
                        <div key={d.id} style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', fontSize: 12, background: 'var(--bg-overlay)', padding: '10px 12px', borderRadius: 8 }}>
                          <div>
                            <p style={{ fontWeight: 600, color: 'var(--text-primary)' }}>{d.documentType.replace('_', ' ')}</p>
                            {d.fileUrl?.startsWith('/') ? (
                              <button type="button" className="btn btn-ghost btn-sm" onClick={() => void openDocument(d.fileUrl)}
                                style={{ color: 'var(--primary)', fontSize: 11, textDecoration: 'underline', padding: 0 }}>
                                {d.documentName}
                              </button>
                            ) : (
                              <a href={d.fileUrl} target="_blank" rel="noopener noreferrer" style={{ color: 'var(--primary)', fontSize: 11, textDecoration: 'underline' }}>
                                {d.documentName}
                              </a>
                            )}
                          </div>
                          <div style={{ display: 'flex', alignItems: 'center', gap: 8 }}>
                            <span style={{
                              padding: '2px 8px', borderRadius: 10, fontSize: 10, fontWeight: 700,
                              background: d.verificationStatus === 'VERIFIED' ? 'var(--success-bg)' : d.verificationStatus === 'REJECTED' ? '#fee2e2' : 'var(--bg-hover)',
                              color: d.verificationStatus === 'VERIFIED' ? 'var(--success)' : d.verificationStatus === 'REJECTED' ? '#dc2626' : 'var(--text-muted)',
                            }}>
                              {d.verificationStatus}
                            </span>
                            {d.verificationStatus === 'PENDING' && (
                              <div style={{ display: 'flex', gap: 4 }}>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => void handleVerifyDoc(d.id, true)}
                                  style={{ padding: '2px 6px', color: 'var(--success)' }}
                                  title="Verify document" aria-label={`Verify ${d.documentName}`}
                                >
                                  <CheckCircle size={14} />
                                </button>
                                <button
                                  className="btn btn-ghost btn-sm"
                                  onClick={() => void handleVerifyDoc(d.id, false)}
                                  style={{ padding: '2px 6px', color: 'var(--danger)' }}
                                  title="Reject document" aria-label={`Reject ${d.documentName}`}
                                >
                                  <XCircle size={14} />
                                </button>
                              </div>
                            )}
                          </div>
                        </div>
                      ))}
                    </div>
                  ) : (
                    <p style={{ fontSize: 12, color: 'var(--danger)' }}>No documents submitted</p>
                  )}
                </div>

                {/* Compliance Notes & Actions */}
                {selectedMerchant.status === 'SUBMITTED' && (
                  <div style={{ borderTop: '1px solid var(--border)', paddingTop: 16 }}>
                    <label style={{ display: 'block', fontSize: 12, fontWeight: 600, color: 'var(--text-secondary)', marginBottom: 6 }}>
                      Reviewer Compliance Notes (Optional)
                    </label>
                    <input
                      type="text"
                      placeholder="e.g. Verified BR against ROC portal..."
                      value={approvalNotes}
                      onChange={e => setApprovalNotes(e.target.value)}
                      style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-card)', fontSize: 13, marginBottom: 14 }}
                    />
                    <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
                      <button
                        className="btn btn-secondary"
                        onClick={() => setIsRejectModalOpen(true)}
                        disabled={actionLoading}
                        style={{ color: '#dc2626', borderColor: '#fca5a5' }}
                      >
                        Reject Application
                      </button>
                      <button
                        className="btn btn-primary"
                        onClick={handleApprove}
                        disabled={actionLoading}
                      >
                        {actionLoading ? 'Processing...' : 'Approve merchant'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            )}

            {/* Audit Trail Tab */}
            {activeTab === 'AUDIT' && (
              <div style={{ display: 'flex', flexDirection: 'column', gap: 10, maxHeight: 360, overflowY: 'auto' }}>
                {auditLogs.length === 0 ? (
                  <p style={{ textAlign: 'center', color: 'var(--text-muted)', padding: 24 }}>No audit logs recorded yet.</p>
                ) : (
                  auditLogs.map(log => (
                    <div key={log.id} style={{ padding: 12, borderRadius: 10, background: 'var(--bg-overlay)', border: '1px solid var(--border)', fontSize: 12 }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', marginBottom: 4 }}>
                        <strong style={{ color: 'var(--text-primary)' }}>{log.action}</strong>
                        <span style={{ color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: 4 }}>
                          <Clock size={12} /> {new Date(log.createdAt).toLocaleString()}
                        </span>
                      </div>
                      <p style={{ color: 'var(--text-secondary)' }}>{log.notes || 'No remarks provided'}</p>
                      <span style={{ fontSize: 10, color: 'var(--text-muted)' }}>Role: {log.performedByRole}</span>
                    </div>
                  ))
                )}
              </div>
            )}
          </div>
        )}
      </Modal>

      {/* Rejection Modal */}
      <Modal
        isOpen={isRejectModalOpen}
        onClose={() => setIsRejectModalOpen(false)}
        title="Reject Merchant Application"
        size="md"
      >
        <div>
          <p style={{ fontSize: 13, color: 'var(--text-secondary)', marginBottom: 12 }}>
            Please state the specific compliance reason for rejecting this application so the merchant can correct and resubmit:
          </p>
          <textarea
            rows={4}
            placeholder="e.g. Business registration document expired or illegible..."
            value={rejectionReason}
            onChange={e => setRejectionReason(e.target.value)}
            style={{ width: '100%', padding: '10px 14px', borderRadius: 10, border: '1px solid var(--border)', background: 'var(--bg-card)', fontSize: 13, marginBottom: 16 }}
          />
          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: 10 }}>
            {actionError && <p role="alert" style={{ color: '#b91c1c', fontSize: 13, margin: '0 auto 0 0' }}>{actionError}</p>}
            <button className="btn btn-secondary" onClick={() => setIsRejectModalOpen(false)}>
              Cancel
            </button>
            <button
              className="btn btn-primary"
              onClick={handleReject}
              disabled={actionLoading || !rejectionReason.trim()}
              style={{ background: '#dc2626', borderColor: '#dc2626' }}
            >
              Confirm Rejection
            </button>
          </div>
        </div>
      </Modal>
    </DashboardLayout>
  );
};

export default AdminMerchantReviewPage;
