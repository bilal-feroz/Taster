// Stage 5: what leaves and what arrives, read from the dry run's events.
// Onyx refuses an unsigned MsgRun (spike S4), so there is no probe: every
// entry is labelled basis "events". Value that moves without an event is
// invisible here, and the verdict says so.
import { realmAddress } from "./address.js";
import { parseCoins } from "./decode.js";
import { isRealmPath } from "./parse.js";
import type { ChainEvent, PathData, PlateData, PlateEntry } from "./types.js";

export interface Movement {
  asset: string;
  symbol: string;
  from: string;
  to: string;
  amount: bigint;
}

/** "gno.land/r/x/pantry.TAVERN.0000000" → realm path and symbol. */
export function parseTokenId(id: string): { realm: string; symbol: string } | undefined {
  const m = /^(.+)\.([^.]+)\.(\d+)$/.exec(id) ?? /^(gno\.land\/r\/.+)\.([^./]+)$/.exec(id);
  return m ? { realm: m[1]!, symbol: m[2]! } : undefined;
}

export function movements(events: ChainEvent[]): Movement[] {
  const out: Movement[] = [];
  for (const e of events) {
    if (e.type === "BankTransfer") {
      for (const c of parseCoins(e.attrs.coins ?? "")) {
        out.push({ asset: c.denom, symbol: c.denom === "ugnot" ? "ugnot" : c.denom, from: e.attrs.from!, to: e.attrs.to!, amount: c.amount });
      }
    } else if (e.type === "Transfer" && e.attrs.token && e.attrs.value && /^\d+$/.test(e.attrs.value)) {
      const tok = parseTokenId(e.attrs.token);
      if (!tok) continue;
      out.push({ asset: tok.realm, symbol: tok.symbol, from: e.attrs.from ?? "", to: e.attrs.to ?? "", amount: BigInt(e.attrs.value) });
    }
  }
  return out;
}

export interface PlateInput {
  caller: string;
  events: ChainEvent[];
  path: PathData;
  /** Addresses the user named in the call (recipients they chose). */
  named: string[];
}

export function computePlate({ caller, events, path, named }: PlateInput): PlateData {
  const moves = movements(events);
  const realmOf = new Map<string, string>();
  const known = new Set<string>([...path.realms, ...moves.map((m) => m.asset).filter(isRealmPath)]);
  for (const r of known) realmOf.set(realmAddress(r), r);
  const pathAddrs = new Set(path.realms.map(realmAddress));
  const okRecipients = new Set([caller, ...named, ...pathAddrs]);

  const entries = new Map<string, PlateEntry>();
  const entry = (m: Movement) => {
    let e = entries.get(m.asset);
    if (!e) entries.set(m.asset, (e = { asset: m.asset, symbol: m.symbol, delta: 0n, counterparties: [], basis: "events" }));
    return e;
  };
  for (const m of moves) {
    if (m.from === caller && m.to === caller) continue;
    if (m.from === caller) {
      const e = entry(m);
      e.delta -= m.amount;
      const cp = e.counterparties.find((c) => c.address === m.to);
      if (cp) cp.amount += m.amount;
      else e.counterparties.push({ address: m.to, realm: realmOf.get(m.to), amount: m.amount });
    } else if (m.to === caller) {
      entry(m).delta += m.amount;
    }
  }

  const offPath: PlateData["offPath"] = [];
  for (const m of moves) {
    if (okRecipients.has(m.to) || m.to === "") continue;
    offPath.push({ address: m.to, realm: realmOf.get(m.to), asset: m.asset, amount: m.amount });
  }
  return { entries: [...entries.values()], offPath };
}

/** Per-asset totals taken from the caller, for menu.Compare. */
export function spent(plate: PlateData): { asset: string; max: bigint }[] {
  return plate.entries.filter((e) => e.delta < 0n).map((e) => ({ asset: e.asset, max: -e.delta }));
}

export const hasOutflow = (plate: PlateData) => plate.entries.some((e) => e.delta < 0n);
