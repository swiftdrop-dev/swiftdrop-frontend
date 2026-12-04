import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import NotificationsPage from './NotificationsPage';
import { notificationsApi } from '../api/notifications.api';

vi.mock('../api/notifications.api', () => ({
  notificationsApi: {
    getNotifications: vi.fn(),
    markAsRead: vi.fn(),
    markAllAsRead: vi.fn(),
  },
}));

vi.mock('../../../components/layout/DashboardLayout', () => ({
  default: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
}));

describe('NotificationsPage mark-as-read error feedback (Phase 3E G3-22 #4)', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('shows visible error alert and preserves unread state when markAsRead fails', async () => {
    vi.mocked(notificationsApi.getNotifications).mockResolvedValue({
      content: [
        {
          id: 'notif-1',
          trackingNumber: 'SWF-2026-001',
          parcelId: 'prc-1',
          notificationType: 'COURIER_ASSIGNED',
          channel: 'EMAIL',
          title: 'Parcel Assigned',
          message: 'Courier accepted your parcel',
          status: 'SENT',
          isRead: false,
          createdAt: '2026-12-01T10:00:00Z',
        },
      ],
      totalElements: 1,
      totalPages: 1,
      unreadCount: 1,
      page: 0,
      size: 10,
    } as any);
    vi.mocked(notificationsApi.markAsRead).mockRejectedValue(new Error('Network error'));

    render(
      <MemoryRouter>
        <NotificationsPage />
      </MemoryRouter>
    );

    const markBtn = await screen.findByRole('button', { name: /Mark as read/i });
    fireEvent.click(markBtn);

    expect(await screen.findByRole('alert')).toHaveTextContent(/Network error/i);
    // Unread button should still be present so the user can retry
    expect(screen.getByRole('button', { name: /Mark as read/i })).toBeInTheDocument();
  });
});
