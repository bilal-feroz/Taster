// Stage 4: dry-run the exact transaction with an unsigned .app/simulate.
// The chain runs the call against current state and throws the result away;
// Taster reads the outcome, gas, storage deposits and events from it.
import { formatCoins, parseCoins } from "./decode.js";
import { decodeDeliverTx, msgCall, msgSend, unsignedTx, type AnyMsg } from "./proto.js";
import type { Coin, DryRunData, Evidence, OrderData, Rpc } from "./types.js";

const dec = new TextDecoder();

/** Gas the dry run may use. Generous, so a heavy call still finishes. */
export const SIM_GAS = 100_000_000n;

export interface GasPrice {
  gas: bigint;
  price: Coin;
}

/** The chain's current minimum gas price (auth/gasprice), e.g. 1ugnot per 1000 gas. */
export async function gasPrice(rpc: Rpc): Promise<{ price: GasPrice; evidence: Evidence }> {
  const r = await rpc.abciQuery("auth/gasprice", "");
  if (r.error) throw new Error(`auth/gasprice: ${r.error}`);
  const raw = JSON.parse(dec.decode(r.data)) as { gas: string; price: string };
  const [price] = parseCoins(raw.price);
  if (!price) throw new Error(`auth/gasprice returned no price: ${dec.decode(r.data)}`);
  return { price: { gas: BigInt(raw.gas), price }, evidence: r.evidence };
}

/** Lowest fee the chain accepts for this much gas, rounded up. */
export function feeFor(gas: bigint, p: GasPrice): Coin {
  return { denom: p.price.denom, amount: (gas * p.price.amount + p.gas - 1n) / p.gas };
}

export function orderMessage(order: OrderData): AnyMsg {
  switch (order.msg) {
    case "call":
      return msgCall({
        caller: order.caller,
        send: formatCoins(order.send),
        pkgPath: order.pkgPath,
        func: order.func,
        args: order.args.map((a) => a.value),
      });
    case "send":
      return msgSend({ from: order.from, to: order.to, amount: formatCoins(order.amount) });
    case "run":
      throw new Error("MsgRun cannot be dry-run on Onyx: .app/simulate verifies signatures for it.");
  }
}

export interface VmError {
  type: string;
  message: string;
  frames: { func: string; file: string; line: number }[];
}

/** Pulls the panic text and Gno frames out of a failed simulation's log. */
export function parseVmError(errorType: string, log: string): VmError {
  const frames: VmError["frames"] = [];
  for (const m of log.matchAll(/^(\S+) at (gno\.land\/\S+\.gno):(\d+)$/gm)) {
    frames.push({ func: m[1]!, file: m[2]!, line: Number(m[3]) });
  }
  const panic = /VM panic: (.+)/.exec(log)?.[1] ?? /^panic: (.+)$/m.exec(log)?.[1];
  if (panic) return { type: "panic", message: panic.trim(), frames };
  const trace = /Msg Traces:\n\s+0\s+\S+ - (.+)/.exec(log)?.[1];
  const data = /Data: (.+)/.exec(log)?.[1];
  return { type: errorType, message: (trace ?? data ?? log.split("\n")[0] ?? errorType).trim(), frames };
}

export interface DryRunResult {
  data: DryRunData;
  evidence: Evidence[];
}

export async function dryRun(rpc: Rpc, order: OrderData, gas: GasPrice, gasWanted = SIM_GAS): Promise<DryRunResult> {
  const fee = feeFor(gasWanted, gas);
  const tx = unsignedTx([orderMessage(order)], gasWanted, formatCoins([fee]));
  const r = await rpc.abciQuery(".app/simulate", tx);
  if (r.data.length === 0) {
    // The node refused the tx before running it (bad encoding, ante failure).
    const err = parseVmError(r.error ?? "simulate", r.log);
    return {
      data: { ok: false, gasWanted: Number(gasWanted), gasUsed: 0, minFee: 0n, storage: [], events: [], returned: "", error: err },
      evidence: [r.evidence],
    };
  }
  const d = decodeDeliverTx(r.data);
  const evidence = { ...r.evidence, excerpt: d.error ? d.log.slice(0, 400) : `ok, ${d.gasUsed} gas, ${d.events.length} events` };
  return {
    data: {
      ok: d.error === null,
      gasWanted: d.gasWanted,
      gasUsed: d.gasUsed,
      minFee: feeFor(BigInt(d.gasUsed), gas).amount,
      storage: d.storage.map((s) => ({ pkgPath: s.pkgPath, bytes: s.kind === "unlock" ? -Math.abs(s.bytes) : s.bytes, fee: s.fee })),
      events: d.events,
      returned: d.data,
      ...(d.error ? { error: parseVmError(d.error, d.log) } : {}),
    },
    evidence: [evidence],
  };
}
