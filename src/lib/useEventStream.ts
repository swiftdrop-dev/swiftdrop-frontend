import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { openEventStream, type SseMessage, type StreamState } from './sse-client';

export type LiveState = StreamState | 'unavailable' | 'idle';

interface UseEventStreamOptions {
  auth?: boolean;
  onMessage: (message: SseMessage) => void;
}


export function useEventStream(path: string | null, { auth = false, onMessage }: UseEventStreamOptions): LiveState {
  // State is tagged with the path it belongs to, so a stale state is never reported for a new path.
  const [current, setCurrent] = useState<{ path: string; state: LiveState } | null>(null);
  // Always call the latest handler without reconnecting when it changes identity.
  const handlerRef = useRef(onMessage);
  useLayoutEffect(() => {
    handlerRef.current = onMessage;
  });

  useEffect(() => {
    if (!path) return;
    let active = true;
    let rejected = false;
    const close = openEventStream({
      path,
      auth,
      onMessage: message => {
        if (active) handlerRef.current(message);
      },
      onRejected: () => {
        rejected = true;
      },
      onStateChange: next => {
        if (active) setCurrent({ path, state: next === 'closed' && rejected ? 'unavailable' : next });
      },
    });
    return () => {
      active = false;
      close();
    };
  }, [path, auth]);

  return path && current?.path === path ? current.state : 'idle';
}

/** Parses a JSON event payload, returning null (and ignoring the event) if it is malformed. */
export function parseEventData<T>(message: SseMessage): T | null {
  try {
    return JSON.parse(message.data) as T;
  } catch {
    return null;
  }
}
