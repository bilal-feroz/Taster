// base64url for share links: /t?in=<base64url of the pasted input>.

export function toB64url(s: string): string {
  const bytes = new TextEncoder().encode(s);
  let bin = "";
  for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

export function fromB64url(s: string): string {
  const b64 = s.replace(/-/g, "+").replace(/_/g, "/");
  const bin = atob(b64 + "=".repeat((4 - (b64.length % 4)) % 4));
  return new TextDecoder().decode(Uint8Array.from(bin, (c) => c.charCodeAt(0)));
}

export interface TasteQuery {
  input: string;
  caller?: string;
  send?: string;
}

export function tastingHref(q: TasteQuery): string {
  const p = new URLSearchParams({ in: toB64url(q.input) });
  if (q.caller) p.set("as", q.caller);
  if (q.send) p.set("send", q.send);
  return `/t?${p.toString()}`;
}
