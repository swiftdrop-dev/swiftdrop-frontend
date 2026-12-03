import { useCallback, useRef } from 'react';

/**
 * Guards against out-of-order responses. Call `beginRequest()` when a request starts; the
 * returned `isCurrent()` is false once a newer request has started, so a slow response for an
 * old filter or page never overwrites the latest one.
 */
export function useLatestRequest(): () => () => boolean {
  const latest = useRef(0);
  return useCallback(() => {
    const id = ++latest.current;
    return () => id === latest.current;
  }, []);
}
