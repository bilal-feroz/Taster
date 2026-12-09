// Stage 9: one sentence and a level, from fixed rules in a fixed order
// (BRIEF.md section 7). No scores, no model: every verdict names the finding
// that decided it.
import { shortAddress, shortPath } from "./address.js";
import { amount, basename, group, list, plural, who } from "./format.js";
import { hasOutflow } from "./plate.js";
import { MAX_DEPTH } from "./trace.js";
import type { DoorsData, DryRunData, FindingKind, Level, MenuData, OrderData, PathData, PlateData, VerdictData } from "./types.js";

export interface VerdictInput {
  order: OrderData;
  path?: PathData;
  dryrun?: DryRunData;
  plate?: PlateData;
  menu?: MenuData;
  doors?: DoorsData;
  /** Stages that errored or were skipped, with why. */
  missing: { kind: FindingKind; why: string }[];
}

export interface Verdict {
  data: VerdictData;
  because: FindingKind[];
}

const TITLES: Record<Level, string> = {
  stop: "Don't sign",
  fail: "Will fail",
  careful: "Careful",
  ok: "Matches the menu",
  neutral: "Nothing leaves",
};

function symbolFor(plate: PlateData | undefined, asset: string): string {
  return plate?.entries.find((e) => e.asset === asset)?.symbol ?? (asset === "ugnot" ? "ugnot" : shortPath(asset));
}

function takes(plate: PlateData | undefined): string[] {
  return (plate?.entries ?? []).filter((e) => e.delta < 0n).map((e) => amount(e.delta, e.symbol));
}

export function decide(v: VerdictInput): Verdict {
  const { order, path, dryrun, plate, menu, doors } = v;
  const fn = order.msg === "call" ? order.func : order.msg === "send" ? "This send" : "This script";
  const couldNotCheck = couldNot(v);
  const make = (level: Level, sentence: string, rule: string, because: FindingKind[]): Verdict => ({
    data: { level, title: TITLES[level], sentence, rule, couldNotCheck },
    because,
  });

  // 1. Stop: the plate breaks the menu, or value leaves the traced path.
  const broken = menu?.published ? menu.mismatches.filter((m) => m.kind !== "UNKNOWN_DISH") : [];
  if (menu?.published && broken.length > 0) {
    const parts: string[] = [];
    for (const s of plate?.entries.filter((e) => e.delta < 0n) ?? []) {
      const max = menu.dish?.maxSpend.find((l) => l.asset === s.asset)?.max;
      if (max === undefined) parts.push(`takes ${amount(s.delta, s.symbol)}, which its menu does not declare`);
      else if (-s.delta > max) parts.push(`takes ${amount(s.delta, s.symbol)}, but its menu allows ${group(max)}`);
    }
    for (const m of broken.filter((x) => x.kind === "UNDECLARED_CALL")) {
      const realm = /calls (\S+), which/.exec(m.detail)?.[1] ?? m.detail;
      parts.push(`calls ${shortPath(realm)}, which its menu does not list`);
    }
    return make("stop", `${fn} ${list(parts)}.`, "Stop: the plate breaks the menu.", ["menu", "plate", "path"]);
  }
  if (plate && plate.offPath.length > 0) {
    const o = plate.offPath[0]!;
    const more = plate.offPath.length > 1 ? ` (and ${plural(plate.offPath.length - 1, "more transfer")})` : "";
    return make(
      "stop",
      `${amount(o.amount, symbolFor(plate, o.asset))} goes to ${who(o.address, o.realm)}, which is outside the realms this call was traced through${more}.`,
      "Stop: value leaves the traced path.",
      ["plate", "path"],
    );
  }

  // 2. Will fail.
  if (dryrun && !dryrun.ok) {
    const e = dryrun.error;
    const frame = e?.frames[0];
    const where = frame ? ` (${basename(frame.file)}:${frame.line})` : "";
    return make(
      "fail",
      `This call fails on ${order.chainId}: ${e?.message ?? "the chain refused it"}${where}. Signing it would spend the fee and change nothing else.`,
      "Will fail: the dry run does not succeed.",
      ["dryrun"],
    );
  }

  // 3. Careful.
  const reasons: { text: string; because: FindingKind[] }[] = [];
  const outflow = plate ? hasOutflow(plate) : false;
  const realmName = order.msg === "call" ? shortPath(order.pkgPath) : "";
  if (order.msg === "call" && outflow && (!menu?.published || !menu.dish)) {
    const why = menu?.published ? "its menu does not list this function" : `${realmName} publishes no menu to check it against`;
    reasons.push({ text: `${fn} takes ${list(takes(plate))}, and ${why}`, because: ["plate", "menu"] });
  }
  if (path && path.untraceable.length > 0) {
    const u = path.untraceable[0]!;
    reasons.push({
      text: `${fn} makes ${plural(path.untraceable.length, "call")} Taster cannot follow from source (${u.file}:${u.line})`,
      because: ["path"],
    });
  }
  for (const d of doors?.doors ?? []) {
    if (d.open && d.door === "origin-authorized token") reasons.push({ text: d.detail.replace(/\.$/, ""), because: ["doors"] });
  }
  for (const d of doors?.doors ?? []) {
    if (d.open && d.door === "allowance" && d.excess && d.excess > 0n) reasons.push({ text: d.detail.replace(/\.$/, ""), because: ["doors"] });
  }
  if (reasons.length > 0) {
    const shown = reasons.slice(0, 2);
    return make(
      "careful",
      shown.map((r) => r.text).join("; ") + (reasons.length > 2 ? `; and ${plural(reasons.length - 2, "more thing")} below` : "") + ".",
      "Careful: " + list(reasons.map((r) => ruleName(r.because[0]!, r.text))) + ".",
      [...new Set(reasons.flatMap((r) => r.because))],
    );
  }

  // 4. Matches the menu.
  if (menu?.published && menu.dish) {
    const t = takes(plate);
    const called = (path?.realms.slice(1) ?? []).map(shortPath);
    return make(
      "ok",
      `${fn} takes ${t.length ? list(t) : "nothing"} and calls ${called.length ? list(called) : "no other realm"}, as its menu says.`,
      "Matches the menu: every outflow and call is within it.",
      ["menu", "plate", "path"],
    );
  }

  // 5. Nothing leaves.
  if (!outflow) {
    const fee = dryrun && dryrun.minFee > 0n ? ` of about ${group(dryrun.minFee)} ugnot` : "";
    return make("neutral", `Nothing leaves your account except the fee${fee}.`, "Nothing leaves: no outflow on the plate.", ["plate"]);
  }

  // A send with an outflow the user chose themselves.
  const sent = make(
    "neutral",
    `${fn} moves ${list(takes(plate))} to the address you chose, and nothing else.`,
    "Nothing leaves beyond what you sent.",
    ["plate"],
  );
  sent.data.title = "Only what you send";
  return sent;
}

function ruleName(kind: FindingKind, text: string): string {
  if (kind === "path") return "an untraceable call";
  if (kind === "doors") return /signer/.test(text) ? "an origin-authorized token" : "an allowance bigger than this call needs";
  return "no menu and money leaves";
}

function couldNot(v: VerdictInput): string[] {
  const out = ["Value that moves without an event: the plate is read from the dry run's events, because Onyx refuses the probe."];
  if (v.order.msg === "call" && v.order.standIn) {
    out.push(`Your own balances and allowances: the dry run used the stand-in caller ${shortAddress(v.order.caller)}.`);
  }
  if (v.path?.edges.some((e) => e.depth === MAX_DEPTH)) out.push(`Calls deeper than ${MAX_DEPTH} realms.`);
  for (const u of v.path?.untraceable ?? []) out.push(`The dynamic call ${u.expr} at ${u.file}:${u.line}.`);
  if (v.order.msg === "call") out.push("Signer checks inside p/ packages the path imports.");
  for (const m of v.missing) out.push(`${m.kind}: ${m.why}`);
  return out;
}
