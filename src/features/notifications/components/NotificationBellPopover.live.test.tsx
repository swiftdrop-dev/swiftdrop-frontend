import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import type { EventStreamOptions } from '../../../lib/sse-client';
import { notificationsApi } from '../api/notifications.api';

let stream: EventStreamOptions | null = null;
vi.mock('../../../lib/sse-client', () => ({
  TOKEN_STORAGE_KEY: 'swiftdrop_token',
  openEventStream: (options: EventStreamOptions) => {
    stream = options;
    return () => undefined;
  },
}));

const { NotificationBellPopover } = await import('./NotificationBellPopover');
const { closeSharedStreams } = await import('../../../lib/useEventStream');

describe('NotificationBellPopover live updates', () => {
  beforeEach(() => {
    stream = null;
  });
  // The bell shares its stream across mounts; start each test with a fresh connection.
  afterEach(() => closeSharedStreams());

  it('updates the badge from pushed events and stops polling while live', async () => {
    const poll = vi.spyOn(notificationsApi, 'getUnreadCount').mockResolvedValue(0);
    render(<MemoryRouter><NotificationBellPopover /></MemoryRouter>);
    expect(stream).toMatchObject({ path: '/notifications/stream', auth: true });
    await act(async () => undefined);
    const pollsBeforeLive = poll.mock.calls.length;
    expect(pollsBeforeLive).toBe(1); // fallback fetch while connecting

    act(() => {
      stream!.onStateChange!('live');
      stream!.onMessage({ event: 'snapshot', data: JSON.stringify({ unreadCount: 3 }) });
    });
    expect(screen.getByText('3')).toBeInTheDocument();

    act(() => stream!.onMessage({
      event: 'notification',
      data: JSON.stringify({ unreadCount: 4, notification: { id: 'n-1', subject: 'Out for delivery' } }),
    }));
    expect(screen.getByText('4')).toBeInTheDocument();
    expect(poll.mock.calls.length).toBe(pollsBeforeLive);
  });

  it('falls back to polling when the stream drops', async () => {
    const poll = vi.spyOn(notificationsApi, 'getUnreadCount').mockResolvedValue(2);
    render(<MemoryRouter><NotificationBellPopover /></MemoryRouter>);
    act(() => stream!.onStateChange!('live'));
    const pollsWhileLive = poll.mock.calls.length;

    await act(async () => stream!.onStateChange!('reconnecting'));

    expect(poll.mock.calls.length).toBe(pollsWhileLive + 1);
    expect(await screen.findByText('2')).toBeInTheDocument();
  });
});
