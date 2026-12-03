import React from 'react';
import { Navigation } from 'lucide-react';
import type { SharingStatus } from '../hooks/useCourierLocationSharing';

interface Props {
  status: SharingStatus;
  enabled: boolean;
  lastSentAt: Date | null;
  onToggle: (enabled: boolean) => void;
}

const MESSAGES: Record<SharingStatus, string> = {
  off: 'Live location sharing is paused. Customers will not see where you are.',
  starting: 'Starting live location sharing…',
  sharing: 'Sharing your live location with customers of parcels you are carrying.',
  denied: 'Location permission was denied. Allow location access in your browser to share live tracking.',
  unsupported: 'This device does not support location sharing.',
  error: 'Your location is temporarily unavailable. Sharing will resume automatically.',
};

// Visible indicator (and opt-out) for live GPS sharing during active deliveries
export const LocationSharingBanner: React.FC<Props> = ({ status, enabled, lastSentAt, onToggle }) => {
  const isProblem = status === 'denied' || status === 'unsupported' || status === 'error';
  return (
    <section
      className="card"
      role="status"
      aria-label="Live location sharing"
      style={{
        marginBottom: 16,
        padding: '12px 16px',
        display: 'flex',
        alignItems: 'center',
        gap: 12,
        border: `1px solid ${isProblem ? 'var(--danger, #ef4444)' : status === 'sharing' ? '#22c55e66' : 'var(--border-strong, #333)'}`,
      }}
    >
      <Navigation size={18} color={status === 'sharing' ? '#22c55e' : 'var(--text-muted)'} />
      <div style={{ flex: 1, fontSize: 13 }}>
        <div>{MESSAGES[status]}</div>
        {status === 'sharing' && lastSentAt && (
          <div style={{ fontSize: 11, color: 'var(--text-muted)' }}>
            Last sent {lastSentAt.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
          </div>
        )}
      </div>
      <button type="button" className="btn btn-secondary btn-sm" onClick={() => onToggle(!enabled)}>
        {enabled ? 'Pause sharing' : 'Resume sharing'}
      </button>
    </section>
  );
};
