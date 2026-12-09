// RPC clients. The engine never creates one itself: callers pass an Rpc in,
// so tests replay recorded fixtures offline and nothing is a singleton.
import { base64 } from "@scure/base";
import type { AbciResult, Evidence, Rpc } from "./types.js";

export const ONYX = {
  chainId: "onyx-1",
  remote: "https://rpc.onyx.testnets.gno.land:443",
  gnoweb: "https://onyx.testnets.gno.land",
  /** Taster's own packages, deployed with gno/scripts/deploy.sh on 9 Dec 2026. */
  namespace: "g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k",
  tastingroom: "gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/tastingroom",
} as const;

const enc = new TextEncoder();
const dec = new TextDecoder();

const toBytes = (d: Uint8Array | string) => (typeof d === "string" ? enc.encode(d) : d);

/** A printable rendering of query data, for evidence and fixture keys. */
export function describeData(path: string, data: Uint8Array): string {
  if (path === ".app/simulate") return `<${data.length}-byte tx>`;
  return dec.decode(data);
}

export function excerpt(s: string, max = 400): string {
  return s.length > max ? s.slice(0, max) + "…" : s;
}

function makeEvidence(path: string, data: Uint8Array, text: string): Evidence {
  return {
    rpc: `abci_query ${path}`,
    params: { path, data: describeData(path, data), data_b64: base64.encode(data) },
    excerpt: excerpt(text),
  };
}

interface RawResponse {
  result?: {
    response: {
      ResponseBase: { Error: { "@type": string } | null; Data: string | null; Log: string };
      Value: string | null;
    };
  };
  error?: { message: string; data?: string };
}

/** A live JSON-RPC client. */
export function httpRpc(
  remote: string = ONYX.remote,
  chainId: string = ONYX.chainId,
  fetchImpl: typeof fetch = (...a) => fetch(...a),
): Rpc {
  return {
    chainId,
    remote,
    async abciQuery(path, d) {
      const data = toBytes(d);
      const res = await fetchImpl(remote, {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          jsonrpc: "2.0",
          id: 1,
          method: "abci_query",
          params: { path, data: base64.encode(data), height: "0", prove: false },
        }),
      });
      if (!res.ok) throw new Error(`${remote} answered HTTP ${res.status} for ${path}`);
      const json = (await res.json()) as RawResponse;
      if (json.error) throw new Error(`${path}: ${json.error.message} ${json.error.data ?? ""}`.trim());
      const r = json.result!.response;
      const err = r.ResponseBase.Error?.["@type"] ?? null;
      const raw = path === ".app/simulate" ? r.Value : r.ResponseBase.Data;
      const bytes = raw ? base64.decode(raw) : new Uint8Array();
      const text = err ? `${err} ${r.ResponseBase.Log}` : path === ".app/simulate" ? `<${bytes.length}-byte result>` : dec.decode(bytes);
      return { error: err, log: r.ResponseBase.Log ?? "", data: bytes, evidence: makeEvidence(path, data, text) };
    },
  };
}

// ---- fixtures --------------------------------------------------------------

export interface FixtureEntry {
  path: string;
  data: string; // describeData() of the request
  data_b64: string;
  error: string | null;
  log: string;
  result_b64: string;
}

export interface FixtureFile {
  remote: string;
  chainId: string;
  recordedAt: string;
  entries: FixtureEntry[];
}

const keyOf = (path: string, dataB64: string) => `${path}\n${dataB64}`;

/** Wraps a client and remembers every response, for writing fixtures. */
export function recordingRpc(inner: Rpc): Rpc & { dump(): FixtureFile } {
  const seen = new Map<string, FixtureEntry>();
  return {
    chainId: inner.chainId,
    remote: inner.remote,
    async abciQuery(path, d) {
      const data = toBytes(d);
      const r = await inner.abciQuery(path, data);
      const data_b64 = base64.encode(data);
      seen.set(keyOf(path, data_b64), {
        path,
        data: describeData(path, data),
        data_b64,
        error: r.error,
        log: r.log,
        result_b64: base64.encode(r.data),
      });
      return r;
    },
    dump() {
      return {
        remote: inner.remote,
        chainId: inner.chainId,
        recordedAt: new Date().toISOString(),
        entries: [...seen.values()],
      };
    },
  };
}

/** Replays a fixture file. An unrecorded query fails loudly. */
export function fixtureRpc(file: FixtureFile): Rpc {
  const byKey = new Map(file.entries.map((e) => [keyOf(e.path, e.data_b64), e]));
  return {
    chainId: file.chainId,
    remote: file.remote,
    async abciQuery(path, d) {
      const data = toBytes(d);
      const e = byKey.get(keyOf(path, base64.encode(data)));
      if (!e) throw new Error(`fixture has no response for ${path} ${describeData(path, data)}`);
      const bytes = base64.decode(e.result_b64);
      const text = e.error ? `${e.error} ${e.log}` : path === ".app/simulate" ? `<${bytes.length}-byte result>` : dec.decode(bytes);
      return { error: e.error, log: e.log, data: bytes, evidence: makeEvidence(path, data, text) };
    },
  };
}

/** The curl command that reproduces one piece of evidence. */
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
