import React, { useEffect, useRef, useState } from 'react';
import { Plus, Trash2, Upload, CheckCircle, AlertTriangle } from 'lucide-react';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { useToast } from '../../../components/shared/toastContext';
import type { ParcelSize } from '../../../types/global.types';
import { merchantApi } from '../api/merchant.api';

interface BulkRow {
  id: string;
  recipientName: string;
  recipientPhone: string;
  deliveryAddress: string;
  district: string;
  description: string;
  weight: number;
  size: ParcelSize;
  paymentMethod: 'cod' | 'online';
}

interface BulkFailure {
  index: number;
  merchantOrderRef?: string;
  errorCode?: string;
  errorMessage?: string;
}

interface BulkResultSummary {
  totalCount: number;
  successCount: number;
  failureCount: number;
  failedOrders: BulkFailure[];
}

const DISTRICTS = ['Colombo', 'Gampaha', 'Kalutara', 'Kandy', 'Galle', 'Matara', 'Jaffna', 'Kurunegala'];
const VALID_SIZES: ParcelSize[] = ['xs', 'sm', 'md', 'lg', 'xl'];

const emptyRow = (): BulkRow => ({
  id: crypto.randomUUID(),
  recipientName: '',
  recipientPhone: '',
  deliveryAddress: '',
  district: 'Colombo',
  description: '',
  weight: 1,
  size: 'sm',
  paymentMethod: 'cod',
});

function parseCsvRows(csvText: string): BulkRow[] {
  const lines = csvText
    .split(/\r?\n/)
    .map(l => l.trim())
    .filter(Boolean);
  if (lines.length === 0) return [];

  const firstLower = lines[0].toLowerCase();
  const startIndex = firstLower.includes('recipient') || firstLower.includes('phone') || firstLower.includes('address') ? 1 : 0;

  const parsed: BulkRow[] = [];
  for (let i = startIndex; i < lines.length; i++) {
    const cols = lines[i].split(',').map(c => c.trim().replace(/^"|"$/g, ''));
    if (cols.length < 3) continue;
    const rawDistrict = cols[3] || 'Colombo';
    const rawSize = (cols[6] || 'sm').toLowerCase() as ParcelSize;
    const rawPay = (cols[7] || 'cod').toLowerCase();
    const rawWeight = Number(cols[5]);

    parsed.push({
      id: crypto.randomUUID(),
      recipientName: cols[0] || '',
      recipientPhone: cols[1] || '',
      deliveryAddress: cols[2] || '',
      district: DISTRICTS.includes(rawDistrict) ? rawDistrict : 'Colombo',
      description: cols[4] || '',
      weight: Number.isFinite(rawWeight) && rawWeight > 0 ? rawWeight : 1,
      size: VALID_SIZES.includes(rawSize) ? rawSize : 'sm',
      paymentMethod: rawPay === 'online' ? 'online' : 'cod',
    });
  }
  return parsed;
}

const BulkBooking: React.FC = () => {
  const { showToast } = useToast();
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [rows, setRows] = useState<BulkRow[]>([emptyRow()]);
  const [pickupStreet, setPickupStreet] = useState('');
  const [pickupCity, setPickupCity] = useState('');
  const [pickupDistrict, setPickupDistrict] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [result, setResult] = useState<BulkResultSummary | null>(null);
  const [inlineFailures, setInlineFailures] = useState<BulkFailure[]>([]);

  useEffect(() => {
    let active = true;
    merchantApi.getMyProfile()
      .then((profile) => {
        if (!active || !profile) return;
        const primary = profile.addresses?.find(a => a.isPrimaryPickup) || profile.addresses?.[0];
        if (primary) {
          setPickupStreet(primary.addressLine1 || primary.streetAddress || '');
          setPickupCity(primary.city || '');
          setPickupDistrict(primary.district || '');
        } else if (profile.pickupStreet || profile.pickupCity || profile.pickupDistrict) {
          setPickupStreet(profile.pickupStreet || '');
          setPickupCity(profile.pickupCity || '');
          setPickupDistrict(profile.pickupDistrict || '');
        }
      })
      .catch(() => {
        // Merchant can enter pickup details manually if profile has no saved hub
      });
    return () => {
      active = false;
    };
  }, []);

  const addRow = () => setRows(r => [...r, emptyRow()]);
  const removeRow = (id: string) => setRows(r => r.filter(row => row.id !== id));
  const updateRow = (id: string, key: keyof BulkRow, value: string | number) => {
    setRows(r => r.map(row => row.id === id ? { ...row, [key]: value } : row));
  };

  const handleCsvFileChange = async (event: React.ChangeEvent<HTMLInputElement>) => {
    const file = event.target.files?.[0];
    event.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const imported = parseCsvRows(text);
      if (imported.length === 0) {
        showToast('No valid rows found in CSV. Expected: recipientName,recipientPhone,deliveryAddress,district,description,weight,size,paymentMethod', 'error');
        return;
      }
      setRows(imported);
      setInlineFailures([]);
      showToast(`Imported ${imported.length} row(s) from CSV.`, 'success');
    } catch {
      showToast('Failed to read CSV file.', 'error');
    }
  };

  const handleSubmit = async () => {
    if (!pickupStreet.trim() || !pickupCity.trim() || !pickupDistrict.trim()) {
      showToast('Please provide pickup street, city, and district.', 'error');
      return;
    }
    const valid = rows.every(r => r.recipientName.trim() && r.recipientPhone.trim() && r.deliveryAddress.trim() && Number(r.weight) > 0);
    if (!valid) {
      showToast('Please fill all required fields and ensure weights are greater than zero.', 'error');
      return;
    }
    setSubmitting(true);
    setInlineFailures([]);

    const ordersToCreate = rows.map((row, idx) => ({
      merchantOrderRef: `BULK-${Date.now()}-${idx + 1}`,
      recipient: {
        name: row.recipientName.trim(),
        phone: row.recipientPhone.trim(),
      },
      pickupAddress: {
        street: pickupStreet.trim(),
        city: pickupCity.trim(),
        district: pickupDistrict.trim(),
      },
      deliveryAddress: {
        street: row.deliveryAddress.trim(),
        city: row.district,
        district: row.district,
      },
      description: row.description.trim() || 'Bulk order package',
      weightKg: Number(row.weight),
      size: (row.size ? row.size.toUpperCase() : 'SM') as any,
      fragile: false,
      paymentMethod: (row.paymentMethod ? row.paymentMethod.toUpperCase() : 'COD') as any,
    }));

    try {
      const res = await merchantApi.createBulkOrders(ordersToCreate);
      const totalCount = typeof res?.totalCount === 'number' ? res.totalCount : ordersToCreate.length;
      const successCount = typeof res?.successCount === 'number' ? res.successCount : 0;
      const failureCount = typeof res?.failureCount === 'number' ? res.failureCount : Math.max(0, totalCount - successCount);
      const failedOrders: BulkFailure[] = Array.isArray(res?.failedOrders) ? res.failedOrders : [];

      if (successCount === 0) {
        setInlineFailures(failedOrders);
        showToast(
          failedOrders[0]?.errorMessage || 'All bulk bookings failed. Please review the errors and try again.',
          'error'
        );
        return;
      }

      setResult({ totalCount, successCount, failureCount, failedOrders });
      if (failureCount > 0) {
        showToast(`${successCount} of ${totalCount} parcel(s) booked; ${failureCount} failed.`, 'warning');
      } else {
        showToast(`${successCount} parcel(s) booked successfully!`, 'success');
      }
    } catch (err: any) {
      showToast(err?.response?.data?.message || err?.message || 'Failed to submit bulk booking', 'error');
    } finally {
      setSubmitting(false);
    }
  };

  if (result) {
    const partial = result.failureCount > 0;
    return (
      <DashboardLayout>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 20 }}>
          <div style={{
            width: 80, height: 80, borderRadius: '50%',
            background: partial ? 'var(--warning-bg, #fef3c7)' : 'var(--success-bg)',
            border: `3px solid ${partial ? 'var(--warning, #d97706)' : 'var(--success)'}`,
            display: 'flex', alignItems: 'center', justifyContent: 'center',
          }}>
            {partial ? <AlertTriangle size={36} color="var(--warning, #d97706)" /> : <CheckCircle size={36} color="var(--success)" />}
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>
            {partial ? 'Bulk Booking Partially Completed' : 'Bulk Booking Submitted!'}
          </h2>
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', maxWidth: 460 }}>
            {result.successCount} of {result.totalCount} parcel(s) were created and are awaiting courier assignment.
            {partial ? ` ${result.failureCount} row(s) failed.` : ''}
          </p>
          {result.failedOrders.length > 0 && (
            <div className="card" style={{ maxWidth: 560, width: '100%', padding: 16 }}>
              <p style={{ fontWeight: 700, fontSize: 13, marginBottom: 8, color: 'var(--danger)' }}>Failed Rows</p>
              {result.failedOrders.map((f, i) => (
                <p key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 4 }}>
                  Row #{f.index + 1} ({f.merchantOrderRef || 'N/A'}): {f.errorMessage || f.errorCode || 'Failed'}
                </p>
              ))}
            </div>
          )}
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="btn btn-secondary" onClick={() => { setRows([emptyRow()]); setResult(null); setInlineFailures([]); }}>
              New Bulk Booking
            </button>
            <a href="/merchant/orders" className="btn btn-primary">View Shipments</a>
          </div>
        </div>
      </DashboardLayout>
    );
  }

  return (
    <DashboardLayout>
      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 24, flexWrap: 'wrap', gap: 12 }}>
        <div className="page-header" style={{ marginBottom: 0 }}>
          <h1 className="page-title">Bulk Booking</h1>
          <p className="page-subtitle">Create multiple shipment bookings at once</p>
        </div>
        <div style={{ display: 'flex', gap: 10 }}>
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,text/csv"
            aria-label="Import CSV file"
            style={{ display: 'none' }}
            onChange={(e) => void handleCsvFileChange(e)}
          />
          <button
            type="button"
            className="btn btn-secondary btn-sm"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={14} /> Import CSV
          </button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting}>
            {submitting ? <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Submitting…</> : `Submit ${rows.length} Parcel${rows.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>

      {/* Pickup Origin Section (hydrated from merchant profile or user-entered) */}
      <div className="card" style={{ padding: 16, marginBottom: 16 }}>
        <p style={{ fontWeight: 700, fontSize: 13, marginBottom: 10, color: 'var(--text-primary)' }}>
          Pickup Origin Address *
        </p>
        <div style={{ display: 'grid', gridTemplateColumns: '2fr 1fr 1fr', gap: 12 }}>
          <input
            aria-label="Pickup street address"
            className="form-input"
            placeholder="Pickup street address *"
            value={pickupStreet}
            onChange={e => setPickupStreet(e.target.value)}
          />
          <input
            aria-label="Pickup city"
            className="form-input"
            placeholder="Pickup city *"
            value={pickupCity}
            onChange={e => setPickupCity(e.target.value)}
          />
          <input
            aria-label="Pickup district"
            className="form-input"
            placeholder="Pickup district *"
            value={pickupDistrict}
            onChange={e => setPickupDistrict(e.target.value)}
          />
        </div>
      </div>

      {inlineFailures.length > 0 && (
        <div role="alert" className="card" style={{ padding: 14, marginBottom: 16, border: '1px solid var(--danger)' }}>
          <p style={{ fontWeight: 700, fontSize: 13, color: 'var(--danger)', marginBottom: 6 }}>
            Booking Failed ({inlineFailures.length} row{inlineFailures.length !== 1 ? 's' : ''})
          </p>
          {inlineFailures.map((f, i) => (
            <p key={i} style={{ fontSize: 12, color: 'var(--text-secondary)', marginBottom: 2 }}>
              Row #{f.index + 1}: {f.errorMessage || f.errorCode || 'Creation failed'}
            </p>
          ))}
        </div>
      )}

      <div className="card" style={{ overflow: 'visible' }}>
        <div className="table-wrapper">
          <table className="table" style={{ minWidth: 1000 }}>
            <thead>
              <tr>
                <th style={{ width: 32 }}>#</th>
                <th>Recipient Name *</th>
                <th>Phone *</th>
                <th>Delivery Address *</th>
                <th>District</th>
                <th>Item Description</th>
                <th style={{ width: 90 }}>Weight</th>
                <th style={{ width: 90 }}>Size</th>
                <th style={{ width: 110 }}>Payment</th>
                <th style={{ width: 50 }}></th>
              </tr>
            </thead>
            <tbody>
              {rows.map((row, idx) => (
                <tr key={row.id}>
                  <td style={{ color: 'var(--text-muted)', fontWeight: 600, fontSize: 12 }}>{idx + 1}</td>
                  <td>
                    <input className="form-input" style={{ minWidth: 150 }} placeholder="Amal Perera"
                      value={row.recipientName} onChange={e => updateRow(row.id, 'recipientName', e.target.value)} />
                  </td>
                  <td>
                    <input className="form-input" style={{ minWidth: 120 }} placeholder="077-XXXXXXX"
                      value={row.recipientPhone} onChange={e => updateRow(row.id, 'recipientPhone', e.target.value)} />
                  </td>
                  <td>
                    <input className="form-input" style={{ minWidth: 180 }} placeholder="12 Main Street"
                      value={row.deliveryAddress} onChange={e => updateRow(row.id, 'deliveryAddress', e.target.value)} />
                  </td>
                  <td>
                    <select className="form-input" value={row.district} onChange={e => updateRow(row.id, 'district', e.target.value)}>
                      {DISTRICTS.map(d => <option key={d}>{d}</option>)}
                    </select>
                  </td>
                  <td>
                    <input className="form-input" placeholder="Description..." value={row.description}
                      onChange={e => updateRow(row.id, 'description', e.target.value)} />
                  </td>
                  <td>
                    <input type="number" min={0.1} step={0.1} className="form-input" value={row.weight}
                      onChange={e => updateRow(row.id, 'weight', Number(e.target.value))} />
                  </td>
                  <td>
                    <select className="form-input" value={row.size} onChange={e => updateRow(row.id, 'size', e.target.value as ParcelSize)}>
                      {(['xs', 'sm', 'md', 'lg', 'xl'] as ParcelSize[]).map(s => <option key={s} value={s}>{s.toUpperCase()}</option>)}
                    </select>
                  </td>
                  <td>
                    <select className="form-input" value={row.paymentMethod} onChange={e => updateRow(row.id, 'paymentMethod', e.target.value)}>
                      <option value="cod">COD</option>
                      <option value="online">Online</option>
                    </select>
                  </td>
                  <td>
                    {rows.length > 1 && (
                      <button className="btn btn-ghost btn-sm" onClick={() => removeRow(row.id)}
                        style={{ color: 'var(--danger)', padding: 6 }}>
                        <Trash2 size={14} />
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div style={{ padding: '12px 20px', borderTop: '1px solid var(--border)' }}>
          <button className="btn btn-ghost btn-sm" onClick={addRow}>
            <Plus size={14} /> Add Row
          </button>
        </div>
      </div>
    </DashboardLayout>
  );
};

export default BulkBooking;
