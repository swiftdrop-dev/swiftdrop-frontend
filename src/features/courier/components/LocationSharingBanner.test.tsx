import { render, screen } from '@testing-library/react';
import { describe, expect, it, vi } from 'vitest';
import { LocationSharingBanner } from './LocationSharingBanner';

describe('location sharing banner (D13)', () => {
  it('tells an on-duty courier carrying nothing that only dispatch sees the location', () => {
    render(<LocationSharingBanner status="sharing" enabled lastSentAt={null} onToggle={vi.fn()} audience="dispatch" />);
    expect(screen.getByRole('status')).toHaveTextContent('your location goes to dispatch only');
    expect(screen.getByRole('status')).toHaveTextContent('Customers do not see it.');
  });

  it('tells a courier carrying parcels that those customers see it', () => {
    render(<LocationSharingBanner status="sharing" enabled lastSentAt={null} onToggle={vi.fn()} />);
    expect(screen.getByRole('status')).toHaveTextContent('Sharing your live location with customers of parcels you are carrying.');
  });
});
