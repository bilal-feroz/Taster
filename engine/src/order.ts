// Stage 1: turn a decoded message into a typed order. Arguments are matched
// to the function's real parameters from vm/qfuncs, so a link with named args
// and a pasted call produce the same transaction.
import { isAddress, shortPath } from "./address.js";
import { DecodeError, parseCoins, type Message } from "./decode.js";
import type { FuncSig, PackageCache } from "./source.js";
import type { Evidence, OrderData } from "./types.js";

/**
 * Caller for a dry run when the input names none: gno's well-known test1
 * address. Its balances are public and small, so the dry run says what
 * happens for an ordinary account, and the order is labelled "stand-in".
 */
export const STAND_IN = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

export interface OrderResult {
  data: OrderData;
  evidence: Evidence[];
  sig?: FuncSig;
}

function needAddress(a: string, what: string): string {
  if (!isAddress(a)) throw new DecodeError(`The ${what} "${a}" is not a g1 address.`);
  return a;
}

export async function buildOrder(msg: Message, cache: PackageCache, chainId: string): Promise<OrderResult> {
  if (msg.msg === "send") {
    return {
      data: {
        msg: "send",
        from: needAddress(msg.from, "sender"),
        to: needAddress(msg.to, "recipient"),
        amount: parseCoins(msg.amount),
        chainId,
      },
      evidence: [],
    };
  }
  if (msg.msg === "run") {
    return { data: { msg: "run", caller: msg.caller || STAND_IN, chainId, files: msg.files }, evidence: [] };
  }

  const funcs = await cache.funcs(msg.pkgPath);
  if (!funcs) throw new DecodeError(`There is no package at ${msg.pkgPath} on ${chainId}.`);
  const sig = funcs.sigs.find((s) => s.name === msg.func);
  if (!sig) {
    const names = funcs.sigs.map((s) => s.name).filter((n) => n !== "Render");
    throw new DecodeError(
      `${shortPath(msg.pkgPath)} has no exported function ${msg.func}.` + (names.length ? ` It has ${names.join(", ")}.` : ""),
    );
  }

  let values = msg.args;
  if (msg.namedArgs && msg.args.length === 0) {
    const named = msg.namedArgs;
    const missing = sig.params.filter((p) => !(p.name in named)).map((p) => p.name);
    if (missing.length) throw new DecodeError(`The link leaves out ${missing.join(", ")} for ${msg.func}.`);
    values = sig.params.map((p) => named[p.name]!);
  }

  if (values.length !== sig.params.length) {
    const want = sig.params.map((p) => `${p.name} ${p.type}`).join(", ");
    throw new DecodeError(`${msg.func} takes ${sig.params.length} argument${sig.params.length === 1 ? "" : "s"} (${want}); got ${values.length}.`);
  }

  const standIn = !msg.caller;
  return {
    data: {
      msg: "call",
      caller: needAddress(msg.caller || STAND_IN, "caller"),
      send: parseCoins(msg.send),
      pkgPath: msg.pkgPath,
      func: msg.func,
      args: sig.params.map((p, i) => ({ name: p.name, type: p.type, value: values[i]! })),
      chainId,
      standIn,
    },
    evidence: [funcs.evidence],
    sig,
  };
}

/** Addresses the user named themselves: recipients they chose are not leaks. */
export function namedAddresses(order: OrderData): string[] {
  if (order.msg === "send") return [order.to];
  if (order.msg === "call") return order.args.map((a) => a.value).filter(isAddress);
  return [];
}
