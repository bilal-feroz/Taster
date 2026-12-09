// Display helpers for the client. They mirror engine/src/address.ts and
// engine/src/rpc.ts curlFor, kept here so the browser bundle never pulls in
// the engine (and its parser).
import type { Evidence } from "./wire";

/** g15x…fj40: addresses truncate in the middle. */
export function shortAddress(a: string): string {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}

/** gno.land/r/g1abc…/specimens/sleight → r/…/specimens/sleight */
export function shortPath(p: string): string {
  const m = /^gno\.land\/([pr])\/(g1[0-9a-z]{38})\/(.+)$/.exec(p);
  if (m) return `${m[1]}/…/${m[3]}`;
  return p.replace(/^gno\.land\//, "");
}

/** 1234567 → 1,234,567; negatives use a true minus sign. */
export function num(v: string | number | bigint, opts: { sign?: boolean } = {}): string {
  const s = String(v);
  const neg = s.startsWith("-");
  const digits = (neg ? s.slice(1) : s).replace(/\B(?=(\d{3})+(?!\d))/g, ",");
  if (neg) return `−${digits}`;
  return opts.sign && digits !== "0" ? `+${digits}` : digits;
}

export function seconds(ms: number): string {
  return `${(ms / 1000).toFixed(1)} s`;
}

export function curlFor(remote: string, ev: Evidence): string {
  const p = ev.params as { path?: string; data_b64?: string };
  const body = JSON.stringify({
    jsonrpc: "2.0",
    id: 1,
    method: "abci_query",
    params: { path: p.path, data: p.data_b64 ?? "", height: "0", prove: false },
  });
  return `curl -s -X POST ${remote} -H 'content-type: application/json' -d '${body}'`;
}
