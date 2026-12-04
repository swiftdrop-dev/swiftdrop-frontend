import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { openEventStream, TOKEN_STORAGE_KEY, type SseMessage, type StreamState } from './sse-client';

export type LiveState = StreamState | 'unavailable' | 'idle';

interface UseEventStreamOptions {
  auth?: boolean;
  onMessage: (message: SseMessage) => void;
  /**
   * Share one connection per (path, auth) across every component using it, and keep it open for a
   * short grace period after the last one unmounts. Pages each render their own layout, so without
   * this every navigation closes and reopens the stream, and the server holds the old slot until its
   * next heartbeat: a few quick page changes then exceed the per-user stream limit (HTTP 429).
   * Messages sent only on connect (snapshots) are not replayed to later subscribers.
   */
  shared?: boolean;
}

/** How long a shared stream stays open with no subscribers, so a page change can reuse it. */
export const SHARED_STREAM_GRACE_MS = 15000;

interface SharedStream {
  subscribers: Set<{ onMessage: (m: SseMessage) => void; onState: (s: LiveState) => void }>;
  state: LiveState;
  close: () => void;
  idleTimer: ReturnType<typeof setTimeout> | null;
}

const sharedStreams = new Map<string, SharedStream>();

function subscribeShared(
  path: string,
  auth: boolean,
  onMessage: (m: SseMessage) => void,
  onState: (s: LiveState) => void,
): () => void {
  // The token is part of the key: a stream opened for one user (or token) is never handed to another.
  const token = auth ? localStorage.getItem(TOKEN_STORAGE_KEY) ?? '' : '';
  const key = `${auth ? `auth:${token}` : 'anon'} ${path}`;
  let stream = sharedStreams.get(key);
  if (!stream) {
    let rejected = false;
    const created: SharedStream = { subscribers: new Set(), state: 'connecting', close: () => {}, idleTimer: null };
    created.close = openEventStream({
      path,
      auth,
      onMessage: message => created.subscribers.forEach(sub => sub.onMessage(message)),
      onRejected: () => { rejected = true; },
      onStateChange: next => {
        created.state = next === 'closed' && rejected ? 'unavailable' : next;
        created.subscribers.forEach(sub => sub.onState(created.state));
        // A stream that stopped for good (signed out, forbidden) must not be reused.
        if (next === 'closed' && sharedStreams.get(key) === created) sharedStreams.delete(key);
      },
    });
    sharedStreams.set(key, created);
    stream = created;
  }
  const active = stream;
  if (active.idleTimer) {
    clearTimeout(active.idleTimer);
    active.idleTimer = null;
  }
  const subscriber = { onMessage, onState };
  active.subscribers.add(subscriber);
  onState(active.state);
  return () => {
    active.subscribers.delete(subscriber);
    if (active.subscribers.size === 0 && !active.idleTimer) {
      active.idleTimer = setTimeout(() => {
        if (active.subscribers.size > 0) return;
        if (sharedStreams.get(key) === active) sharedStreams.delete(key);
        active.close();
      }, SHARED_STREAM_GRACE_MS);
    }
  };
}

/** Closes every shared stream at once, e.g. on sign-out. */
export function closeSharedStreams(): void {
  sharedStreams.forEach(stream => {
    if (stream.idleTimer) clearTimeout(stream.idleTimer);
    stream.close();
  });
  sharedStreams.clear();
}


export function useEventStream(path: string | null, { auth = false, onMessage, shared = false }: UseEventStreamOptions): LiveState {
  // State is tagged with the path it belongs to, so a stale state is never reported for a new path.
  const [current, setCurrent] = useState<{ path: string; state: LiveState } | null>(null);
  // Always call the latest handler without reconnecting when it changes identity.
  const handlerRef = useRef(onMessage);
  useLayoutEffect(() => {
    handlerRef.current = onMessage;
  });

  useEffect(() => {
    if (!path) return;
    if (shared) {
      let live = true;
      const unsubscribe = subscribeShared(
        path,
        auth,
        message => { if (live) handlerRef.current(message); },
        state => { if (live) setCurrent({ path, state }); },
      );
      return () => {
        live = false;
        unsubscribe();
      };
    }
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
  }, [path, auth, shared]);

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
