import React, { useEffect, useState } from 'react';
import { Plus, Trash2, Upload, CheckCircle } from 'lucide-react';
import DashboardLayout from '../../../components/layout/DashboardLayout';
import { useToast } from '../../../components/shared/toastContext';
import type { ParcelSize } from '../../../types/global.types';
import { merchantApi } from '../api/merchant.api';
import { randomUUID } from '../../../lib/uuid';
import { SRI_LANKA_DISTRICTS } from '../../../lib/geo';
import type { MerchantAddress } from '../types/merchant.types';

interface BulkRow {
  id: string;
  recipientName: string;
  recipientPhone: string;
  recipientEmail: string;
  deliveryAddress: string;
  city: string;
  district: string;
  description: string;
  weight: number;
  size: ParcelSize;
  paymentMethod: 'cod' | 'online';
}

const DISTRICTS = SRI_LANKA_DISTRICTS;

const emptyRow = (): BulkRow => ({
  id: randomUUID(), recipientName: '', recipientPhone: '', recipientEmail: '',
  deliveryAddress: '', city: '', district: '', description: '',
  weight: 1, size: 'sm', paymentMethod: 'cod',
});

const BulkBooking: React.FC = () => {
  const { showToast } = useToast();
  const [rows, setRows] = useState<BulkRow[]>([emptyRow()]);
  const [submitting, setSubmitting] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  // Every row is picked up from the merchant's registered primary pickup address (D36: never a made-up one).
  const [pickup, setPickup] = useState<MerchantAddress | null | undefined>(undefined);
  useEffect(() => {
    let live = true;
    merchantApi.getMyProfile()
      .then((p) => { if (live) setPickup(p.addresses.find((a) => a.isPrimaryPickup) ?? p.addresses[0] ?? null); })
      .catch(() => { if (live) setPickup(null); });
    return () => { live = false; };
  }, []);

  const addRow = () => setRows(r => [...r, emptyRow()]);
  const removeRow = (id: string) => setRows(r => r.filter(row => row.id !== id));
  const updateRow = (id: string, key: keyof BulkRow, value: string | number) => {
    setRows(r => r.map(row => row.id === id ? { ...row, [key]: value } : row));
  };

  const handleSubmit = async () => {
    if (!pickup) { showToast('Add your pickup address in Onboarding first: every parcel is collected from there.', 'error'); return; }
    const valid = rows.every(r => r.recipientName.trim() && r.recipientPhone.trim() && r.deliveryAddress.trim() && r.city.trim() && r.district);
    if (!valid) { showToast('Please fill all required fields.', 'error'); return; }
    // The delivery code is emailed to each recipient, so every row needs a valid email.
    if (!rows.every(r => /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(r.recipientEmail.trim()))) {
      showToast('Enter a valid recipient email on every row. The delivery code is sent there.', 'error'); return;
    }
    setSubmitting(true);

    const ordersToCreate = rows.map((row, idx) => ({
      merchantOrderRef: `BULK-${Date.now()}-${idx + 1}`,
      recipient: {
        name: row.recipientName,
        phone: row.recipientPhone,
        email: row.recipientEmail.trim().toLowerCase(),
      },
      pickupAddress: {
        street: pickup.streetAddress || pickup.addressLine1,
        city: pickup.city,
        district: pickup.district,
        postalCode: pickup.postalCode || undefined,
      },
      deliveryAddress: {
        street: row.deliveryAddress.trim(),
        city: row.city.trim(),
        district: row.district,
      },
      description: row.description || 'Bulk order package',
      weightKg: Number(row.weight) || 1,
      size: (row.size ? row.size.toUpperCase() : 'STANDARD') as any,
      fragile: false,
      paymentMethod: (row.paymentMethod ? row.paymentMethod.toUpperCase() : 'COD') as any,
    }));

    try {
      const res = await merchantApi.createBulkOrders(ordersToCreate);
      setSubmitting(false);
      setSubmitted(true);
      const successCount = res?.successCount ?? ordersToCreate.length;
      showToast(`${successCount} parcel(s) booked successfully!`, 'success');
    } catch (err: any) {
      setSubmitting(false);
      showToast(err?.response?.data?.message || err?.message || 'Failed to submit bulk booking', 'error');
    }
  };

  if (submitted) {
    return (
      <DashboardLayout>
        <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', minHeight: 400, gap: 20 }}>
          <div style={{ width: 80, height: 80, borderRadius: '50%', background: 'var(--success-bg)', border: '3px solid var(--success)', display: 'flex', alignItems: 'center', justifyContent: 'center', animation: 'scaleIn 0.3s ease' }}>
            <CheckCircle size={36} color="var(--success)" />
          </div>
          <h2 style={{ fontSize: 24, fontWeight: 700, color: 'var(--text-primary)' }}>Bulk Booking Submitted!</h2>
          <p style={{ color: 'var(--text-secondary)', textAlign: 'center', maxWidth: 400 }}>
            {rows.length} parcels have been created and are awaiting courier assignment.
          </p>
          <div style={{ display: 'flex', gap: 12 }}>
            <button className="btn btn-secondary" onClick={() => { setRows([emptyRow()]); setSubmitted(false); }}>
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
          <button className="btn btn-secondary btn-sm">
            <Upload size={14} /> Import CSV
          </button>
          <button className="btn btn-primary" onClick={handleSubmit} disabled={submitting || !pickup}>
            {submitting ? <><div className="spinner" style={{ width: 16, height: 16, borderWidth: 2 }} /> Submitting…</> : `Submit ${rows.length} Parcel${rows.length !== 1 ? 's' : ''}`}
          </button>
        </div>
      </div>

      <p role={pickup === null ? 'alert' : 'status'} style={{ marginBottom: 12, color: pickup === null ? 'var(--danger)' : 'var(--text-secondary)', fontSize: 13 }}>
        {pickup === undefined ? 'Loading your pickup address…'
          : pickup === null ? 'No pickup address registered. Add it (with its map location) in Onboarding before booking.'
          : `Pickup for every parcel: ${pickup.addressLabel || pickup.hubName}, ${pickup.streetAddress || pickup.addressLine1}, ${pickup.city}, ${pickup.district}`}
      </p>
      <div className="card" style={{ overflow: 'visible' }}>
        <div className="table-wrapper">
          <table className="table" style={{ minWidth: 1120 }}>
            <thead>
              <tr>
                <th style={{ width: 32 }}>#</th>
                <th>Recipient Name *</th>
                <th>Phone *</th>
                <th>Recipient Email *</th>
                <th>Delivery Address *</th>
                <th>City *</th>
                <th>District *</th>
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
                    <input className="form-input" type="email" style={{ minWidth: 180 }} placeholder="amal@example.com" aria-label={`Recipient email, row ${idx + 1}`}
                      value={row.recipientEmail} onChange={e => updateRow(row.id, 'recipientEmail', e.target.value)} />
                  </td>
                  <td>
                    <input className="form-input" style={{ minWidth: 180 }} placeholder="12 Main Street"
                      value={row.deliveryAddress} onChange={e => updateRow(row.id, 'deliveryAddress', e.target.value)} />
                  </td>
                  <td>
                    <input className="form-input" style={{ minWidth: 120 }} placeholder="Kandy" aria-label={`City, row ${idx + 1}`}
                      value={row.city} onChange={e => updateRow(row.id, 'city', e.target.value)} />
                  </td>
                  <td>
                    <select className="form-input" aria-label={`District, row ${idx + 1}`} value={row.district} onChange={e => updateRow(row.id, 'district', e.target.value)}>
                      <option value="">Choose…</option>
                      {DISTRICTS.map(d => <option key={d} value={d}>{d}</option>)}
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
                      {(['xs','sm','md','lg','xl'] as ParcelSize[]).map(s => <option key={s} value={s}>{s.toUpperCase()}</option>)}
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
