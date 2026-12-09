// Shared helpers for the Phase 0 spikes. No keys, no signing: read-only
// abci queries and unsigned simulations only.
import { MsgCall, MsgSend } from "@gnolang/gno-js-client";
import { Tx } from "@gnolang/tm2-js-client";

export const RPC = process.env.TASTER_RPC ?? "https://rpc.onyx.testnets.gno.land:443";

const b64 = (bytes) => Buffer.from(bytes).toString("base64");

// abciQuery sends one abci_query over JSON-RPC and returns the decoded
// ResponseBase. `data` may be a string (utf8) or bytes.
export async function abciQuery(path, data = "") {
  const bytes = typeof data === "string" ? Buffer.from(data, "utf8") : data;
  const started = performance.now();
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0",
      id: 1,
      method: "abci_query",
      params: { path, data: b64(bytes), height: "0", prove: false },
    }),
  });
  const json = await res.json();
  const ms = Math.round(performance.now() - started);
  if (json.error) return { ok: false, ms, error: json.error };
  const base = json.result.response.ResponseBase;
  return {
    ok: !base.Error,
    ms,
    error: base.Error,
    log: base.Log,
    data: base.Data ? Buffer.from(base.Data, "base64") : Buffer.alloc(0),
  };
}

export const text = (r) => r.data.toString("utf8");

// unsignedTx wraps messages in a Tx with one empty signature per signer.
// .app/simulate skips signature verification for MsgCall/MsgSend.
export function unsignedTx(messages, signers = 1, gasWanted = 10_000_000n) {
  return {
    messages,
    fee: { gas_wanted: gasWanted, gas_fee: "10000ugnot" },
    signatures: Array.from({ length: signers }, () => ({
      pub_key: undefined,
      signature: new Uint8Array(),
      session_addr: "",
    })),
    memo: "",
  };
}

export function msgCall({ caller, send = "", pkgPath, func, args = [] }) {
  return {
    type_url: "/vm.m_call",
    value: MsgCall.encode({
      caller,
      send,
      max_deposit: "",
      pkg_path: pkgPath,
      func,
      args,
    }).finish(),
  };
}

export function msgSend({ from, to, amount }) {
  return {
    type_url: "/bank.MsgSend",
    value: MsgSend.encode({ from_address: from, to_address: to, amount }).finish(),
  };
}

export async function simulate(tx) {
  return abciQuery(".app/simulate", Tx.encode(tx).finish());
}

// ---- minimal protobuf reader for simulate results --------------------------
// Enough to decode ResponseDeliverTx and the two event types Onyx returns
// (/tm.Event and /tm.StorageDepositEvent) without pulling extra deps.
function* fields(buf) {
  let i = 0;
  const varint = () => {
    let x = 0n, s = 0n, b;
    do { b = buf[i++]; x |= BigInt(b & 0x7f) << s; s += 7n; } while (b & 0x80);
    return x;
  };
  while (i < buf.length) {
    const key = Number(varint());
    const no = key >> 3, wt = key & 7;
    if (wt === 0) yield [no, varint()];
    else if (wt === 2) { const n = Number(varint()); yield [no, buf.subarray(i, i + n)]; i += n; }
    else if (wt === 1) { yield [no, buf.subarray(i, i + 8)]; i += 8; }
    else if (wt === 5) { yield [no, buf.subarray(i, i + 4)]; i += 4; }
    else throw new Error(`unsupported wire type ${wt}`);
  }
}
const str = (b) => Buffer.from(b).toString("utf8");

function decodeAny(buf) {
  let type = "", value = new Uint8Array();
  for (const [n, v] of fields(buf)) { if (n === 1) type = str(v); if (n === 2) value = v; }
  return { type, value };
}

function decodeEvent(any) {
  const out = { "@type": any.type };
  if (any.type === "/tm.Event") {
    out.attrs = {};
    for (const [n, v] of fields(any.value)) {
      if (n === 1) out.type = str(v);
      if (n === 2) { let k = "", val = ""; for (const [m, w] of fields(v)) { if (m === 1) k = str(w); if (m === 2) val = str(w); } out.attrs[k] = val; }
      if (n === 3) out.pkg_path = str(v);
    }
  } else if (any.type === "/bank.TransferEvent") {
    for (const [n, v] of fields(any.value)) {
      if (n === 1) out.from = str(v);
      if (n === 2) out.to = str(v);
      if (n === 3) out.coins = str(v);
    }
  } else if (any.type === "/tm.StorageDepositEvent" || any.type === "/tm.StorageUnlockEvent") {
    for (const [n, v] of fields(any.value)) {
      if (n === 1) out.bytes_delta = Number(BigInt.asIntN(64, v));
      if (n === 2) out.fee_delta = str(v);
      if (n === 3) out.pkg_path = str(v);
    }
  }
  return out;
}

// decodeDeliverTx decodes the Value of an .app/simulate response.
export function decodeDeliverTx(bytes) {
  const out = { error: null, data: "", events: [], log: "", info: "", gas_wanted: 0, gas_used: 0 };
  for (const [n, v] of fields(bytes)) {
    if (n === 1) {
      for (const [m, w] of fields(v)) {
        if (m === 1) out.error = decodeAny(w).type;
        if (m === 2) out.data = str(w);
        if (m === 3) out.events.push(decodeEvent(decodeAny(w)));
        if (m === 4) out.log = str(w);
        if (m === 5) out.info = str(w);
      }
    }
    if (n === 2) out.gas_wanted = Number(v);
    if (n === 3) out.gas_used = Number(v);
  }
  return out;
}

export async function simulateDecoded(tx) {
  const started = performance.now();
  const res = await fetch(RPC, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      jsonrpc: "2.0", id: 1, method: "abci_query",
      params: { path: ".app/simulate", data: b64(Tx.encode(tx).finish()), height: "0", prove: false },
    }),
  });
  const json = await res.json();
  const ms = Math.round(performance.now() - started);
  const r = json.result?.response;
  if (!r) return { ms, rpcError: json.error };
  if (r.ResponseBase.Error) return { ms, queryError: r.ResponseBase.Error, log: r.ResponseBase.Log };
  return { ms, ...decodeDeliverTx(Buffer.from(r.Value, "base64")) };
}
