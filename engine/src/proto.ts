// A minimal protobuf writer and reader for the few gno.land messages Taster
// sends to .app/simulate and the events it reads back. Field numbers match
// the gno.land proto definitions (gno.land/pkg/sdk/vm, tm2/pkg/std).
import type { ChainEvent } from "./types.js";

const enc = new TextEncoder();
const dec = new TextDecoder();

// ---- writer ----------------------------------------------------------------

class Writer {
  private chunks: number[] = [];

  varint(v: bigint): this {
    let x = BigInt.asUintN(64, v);
    while (x >= 0x80n) {
      this.chunks.push(Number((x & 0x7fn) | 0x80n));
      x >>= 7n;
    }
    this.chunks.push(Number(x));
    return this;
  }

  tag(field: number, wire: number): this {
    return this.varint(BigInt((field << 3) | wire));
  }

  bytes(field: number, b: Uint8Array): this {
    this.tag(field, 2).varint(BigInt(b.length));
    for (const x of b) this.chunks.push(x);
    return this;
  }

  /** Writes s, skipping the field when s is empty (proto3 default). */
  string(field: number, s: string): this {
    return s === "" ? this : this.bytes(field, enc.encode(s));
  }

  /** Writes s even when empty: repeated fields keep empty elements. */
  element(field: number, s: string): this {
    return this.bytes(field, enc.encode(s));
  }

  /** zigzag-encoded sint64 */
  sint64(field: number, v: bigint): this {
    if (v === 0n) return this;
    return this.tag(field, 0).varint((v << 1n) ^ (v >> 63n));
  }

  message(field: number, m: Uint8Array): this {
    return this.bytes(field, m);
  }

  finish(): Uint8Array {
    return Uint8Array.from(this.chunks);
  }
}

export interface AnyMsg {
  typeUrl: string;
  value: Uint8Array;
}

export function msgCall(m: {
  caller: string;
  send?: string;
  maxDeposit?: string;
  pkgPath: string;
  func: string;
  args: string[];
}): AnyMsg {
  const w = new Writer()
    .string(1, m.caller)
    .string(2, m.send ?? "")
    .string(3, m.maxDeposit ?? "")
    .string(4, m.pkgPath)
    .string(5, m.func);
  for (const a of m.args) w.element(6, a);
  return { typeUrl: "/vm.m_call", value: w.finish() };
}

export function msgSend(m: { from: string; to: string; amount: string }): AnyMsg {
  const w = new Writer().string(1, m.from).string(2, m.to).string(3, m.amount);
  return { typeUrl: "/bank.MsgSend", value: w.finish() };
}

/** A Tx with one empty signature per signer. .app/simulate does not verify
 * signatures for MsgCall and MsgSend (tm2 auth ante, RequireSigForSimulate). */
export function unsignedTx(msgs: AnyMsg[], gasWanted: bigint, gasFee: string, signers = 1): Uint8Array {
  const w = new Writer();
  for (const m of msgs) {
    const any = new Writer().string(1, m.typeUrl).bytes(2, m.value).finish();
    w.message(1, any);
  }
  w.message(2, new Writer().sint64(1, gasWanted).string(2, gasFee).finish());
  for (let i = 0; i < signers; i++) w.message(3, new Uint8Array());
  return w.finish();
}

// ---- reader ----------------------------------------------------------------

type Field = [no: number, value: bigint | Uint8Array];

function* fields(buf: Uint8Array): Generator<Field> {
  let i = 0;
  const varint = (): bigint => {
    let x = 0n;
    let s = 0n;
    let b: number;
    do {
      if (i >= buf.length) throw new Error("truncated varint");
      b = buf[i++]!;
      x |= BigInt(b & 0x7f) << s;
      s += 7n;
    } while (b & 0x80);
    return x;
  };
  while (i < buf.length) {
    const key = Number(varint());
    const no = key >> 3;
    const wt = key & 7;
    if (wt === 0) yield [no, varint()];
    else if (wt === 2) {
      const n = Number(varint());
      yield [no, buf.subarray(i, i + n)];
      i += n;
    } else if (wt === 1) {
      yield [no, buf.subarray(i, i + 8)];
      i += 8;
    } else if (wt === 5) {
      yield [no, buf.subarray(i, i + 4)];
      i += 4;
    } else throw new Error(`unsupported wire type ${wt}`);
  }
}

const str = (v: bigint | Uint8Array) => (typeof v === "bigint" ? String(v) : dec.decode(v));
const bytesOf = (v: bigint | Uint8Array) => (typeof v === "bigint" ? new Uint8Array() : v);

function decodeAny(buf: Uint8Array): AnyMsg {
  let typeUrl = "";
  let value: Uint8Array = new Uint8Array();
  for (const [n, v] of fields(buf)) {
    if (n === 1) typeUrl = str(v);
    if (n === 2) value = bytesOf(v);
  }
  return { typeUrl, value };
}

export interface StorageEvent {
  kind: "deposit" | "unlock";
  bytes: number;
  fee: string;
  pkgPath: string;
}

function decodeEvent(any: AnyMsg): ChainEvent | StorageEvent | null {
  if (any.typeUrl === "/tm.Event") {
    const e: ChainEvent = { type: "", pkgPath: "", attrs: {} };
    for (const [n, v] of fields(any.value)) {
      if (n === 1) e.type = str(v);
      if (n === 2) {
        let k = "";
        let val = "";
        for (const [m, w] of fields(bytesOf(v))) {
          if (m === 1) k = str(w);
          if (m === 2) val = str(w);
        }
        e.attrs[k] = val;
      }
      if (n === 3) e.pkgPath = str(v);
    }
    return e;
  }
  if (any.typeUrl === "/bank.TransferEvent") {
    const e: ChainEvent = { type: "BankTransfer", pkgPath: "", attrs: {} };
    for (const [n, v] of fields(any.value)) {
      if (n === 1) e.attrs.from = str(v);
      if (n === 2) e.attrs.to = str(v);
      if (n === 3) e.attrs.coins = str(v);
    }
    return e;
  }
  if (any.typeUrl === "/tm.StorageDepositEvent" || any.typeUrl === "/tm.StorageUnlockEvent") {
    const e: StorageEvent = {
      kind: any.typeUrl === "/tm.StorageDepositEvent" ? "deposit" : "unlock",
      bytes: 0,
      fee: "",
      pkgPath: "",
    };
    for (const [n, v] of fields(any.value)) {
      if (n === 1) e.bytes = Number(BigInt.asIntN(64, v as bigint));
      if (n === 2) e.fee = str(v);
      if (n === 3) e.pkgPath = str(v);
    }
    return e;
  }
  return { type: any.typeUrl, pkgPath: "", attrs: {} };
}

export interface DeliverTx {
  error: string | null;
  data: string;
  events: ChainEvent[];
  storage: StorageEvent[];
  log: string;
  info: string;
  gasWanted: number;
  gasUsed: number;
}

/** Decodes the Value of an .app/simulate response (a ResponseDeliverTx). */
export function decodeDeliverTx(bytes: Uint8Array): DeliverTx {
  const out: DeliverTx = { error: null, data: "", events: [], storage: [], log: "", info: "", gasWanted: 0, gasUsed: 0 };
  for (const [n, v] of fields(bytes)) {
    if (n === 1) {
      for (const [m, w] of fields(bytesOf(v))) {
        if (m === 1) out.error = decodeAny(bytesOf(w)).typeUrl;
        if (m === 2) out.data = str(w);
        if (m === 3) {
          const e = decodeEvent(decodeAny(bytesOf(w)));
          if (e && "kind" in e) out.storage.push(e);
          else if (e) out.events.push(e);
        }
        if (m === 4) out.log = str(w);
        if (m === 5) out.info = str(w);
      }
    }
    if (n === 2) out.gasWanted = Number(v);
    if (n === 3) out.gasUsed = Number(v);
  }
  return out;
}
