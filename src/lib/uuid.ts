/**
 * RFC 4122 version 4 UUID.
 *
 * crypto.randomUUID() exists only in secure contexts (HTTPS or localhost); over plain HTTP it is
 * undefined and calling it throws. crypto.getRandomValues() is available in every context and is
 * equally cryptographically strong, so it is the fallback.
 */
export function randomUUID(): string {
  const c = globalThis.crypto;
  if (typeof c?.randomUUID === 'function') return c.randomUUID();
  const b = new Uint8Array(16);
  c.getRandomValues(b);
  b[6] = (b[6] & 0x0f) | 0x40; // version 4
  b[8] = (b[8] & 0x3f) | 0x80; // variant 10
  const h = Array.from(b, (x) => x.toString(16).padStart(2, '0')).join('');
  return `${h.slice(0, 8)}-${h.slice(8, 12)}-${h.slice(12, 16)}-${h.slice(16, 20)}-${h.slice(20)}`;
}
