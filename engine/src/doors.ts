// Stage 7: the three ways a realm can spend what is yours (spikes/RESULTS.md):
// the GNOT you attach, GRC20 allowances you granted to realms on the path,
// and tokens that authorize by the transaction's signer instead of its caller.
import { realmAddress, shortPath } from "./address.js";
import { formatCoins } from "./decode.js";
import { amount, basename } from "./format.js";
import { isRealmPath } from "./parse.js";
import { qeval } from "./qeval.js";
import type { PackageCache } from "./source.js";
import type { Door, DoorsData, Evidence, OrderData, PathData, PlateData, Rpc } from "./types.js";

const MAX_TOKENS = 4;
const MAX_SPENDERS = 6;

export interface DoorsResult {
  data: DoorsData;
  evidence: Evidence[];
}

export async function checkDoors(
  rpc: Rpc,
  cache: PackageCache,
  order: Extract<OrderData, { msg: "call" }>,
  path: PathData,
  plate: PlateData | undefined,
): Promise<DoorsResult> {
  const evidence: Evidence[] = [];
  const doors: Door[] = [];

  // 1. Attached GNOT.
  doors.push(
    order.send.length > 0
      ? {
          door: "attached GNOT",
          open: true,
          detail: `You attach ${formatCoins(order.send)} to ${order.func}; ${shortPath(order.pkgPath)} may keep all of it.`,
        }
      : { door: "attached GNOT", open: false, detail: "Nothing is attached to this call." },
  );

  // 2. Allowances to realms on the path, on tokens the call touches.
  const tokens = new Set<string>();
  for (const e of plate?.entries ?? []) if (isRealmPath(e.asset)) tokens.add(e.asset);
  for (const r of path.realms) {
    const f = await cache.funcs(r);
    if (f?.sigs.some((s) => s.name === "Allowance" && s.params.length === 2)) tokens.add(r);
  }
  const symbolOf = (t: string) => plate?.entries.find((e) => e.asset === t)?.symbol ?? shortPath(t).split("/").pop()!;
  const allowanceDoors: Door[] = [];
  for (const token of [...tokens].slice(0, MAX_TOKENS)) {
    const needed = -(plate?.entries.find((e) => e.asset === token)?.delta ?? 0n);
    for (const spender of path.realms.filter((r) => r !== token).slice(0, MAX_SPENDERS)) {
      const q = await qeval(rpc, token, `Allowance(${JSON.stringify(order.caller)}, ${JSON.stringify(realmAddress(spender))})`);
      evidence.push(q.evidence);
      if (!q.ok || !/^-?\d+$/.test(q.value)) continue;
      const allowed = BigInt(q.value);
      if (allowed <= 0n) continue;
      const need = needed > 0n ? needed : 0n;
      const excess = allowed > need ? allowed - need : 0n;
      allowanceDoors.push({
        door: "allowance",
        open: true,
        detail: `${shortPath(spender)} may take up to ${amount(allowed, symbolOf(token))} of yours; this call needs ${amount(need, symbolOf(token))}.`,
        ...(excess > 0n ? { excess } : {}),
      });
    }
  }
  doors.push(
    ...(allowanceDoors.length
      ? allowanceDoors
      : [{ door: "allowance" as const, open: false, detail: "No realm on the path holds an allowance from you on the tokens it touches." }]),
  );

  // 3. Tokens that trust the signer (unsafe.OriginCaller) instead of the caller.
  const origin: Door[] = [];
  for (const r of new Set([...path.realms, ...tokens])) {
    const pkg = await cache.get(r);
    for (const file of pkg?.files ?? []) {
      const alias = Object.entries(file.imports).find(([, p]) => p === "chain/runtime/unsafe")?.[0];
      if (!alias) continue;
      const use = file.funcs.flatMap((f) => f.calls).find((c) => c.qualifier === alias && c.name === "OriginCaller");
      if (use) {
        origin.push({
          door: "origin-authorized token",
          open: true,
          detail: `${shortPath(r)} trusts the transaction's signer (${basename(file.name)}:${use.line}), so any realm on this path can act as you there.`,
        });
        break;
      }
    }
  }
  doors.push(
    ...(origin.length
      ? origin
      : [{ door: "origin-authorized token" as const, open: false, detail: "No realm on the path authorizes by the transaction's signer." }]),
  );

  return { data: { doors }, evidence };
}
