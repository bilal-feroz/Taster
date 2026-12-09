// TypeScript port of gno.land/p/taster/menu. Parse, String and Compare must
// agree with the Gno package byte for byte; test/parity.test.ts runs the
// parity cases from gno/p/menu/parity_test.gno through this file.

export const HEADER = "menu v1";

export const OVERSPEND = "OVERSPEND";
export const UNDECLARED_CALL = "UNDECLARED_CALL";
export const UNKNOWN_DISH = "UNKNOWN_DISH";

export const MAX_DISHES = 24;
export const MAX_LIMITS = 4;
export const MAX_CALLS = 6;
export const MAX_NOTE_LEN = 160;
export const MAX_TEXT_LEN = 16384;
const MAX_FIELD = 256;
const INT64_MAX = (1n << 63n) - 1n;

export interface Limit {
  asset: string;
  max: bigint;
}

export interface Dish {
  func: string;
  maxSpend: Limit[];
  calls: string[];
  note: string;
}

export interface Menu {
  realm: string;
  version: string;
  dishes: Dish[];
}

export interface Observed {
  func: string;
  spent: Limit[];
  called: string[];
}

export type MismatchKind = typeof OVERSPEND | typeof UNDECLARED_CALL | typeof UNKNOWN_DISH;

export interface Mismatch {
  kind: MismatchKind;
  detail: string;
}

export class MenuError extends Error {}

const byteLen = (s: string) => new TextEncoder().encode(s).length;
const q = (s: string) => JSON.stringify(s);

export function findDish(m: Menu, fn: string): Dish | undefined {
  return m.dishes.find((d) => d.func === fn);
}

export function dishMax(d: Dish, asset: string): bigint | undefined {
  return d.maxSpend.find((l) => l.asset === asset)?.max;
}

export function mismatchString(mm: Mismatch): string {
  return `${mm.kind}|${mm.detail}`;
}

/** Same order and wording as menu.Compare in Gno. */
export function compare(m: Menu, o: Observed): Mismatch[] {
  const d = findDish(m, o.func);
  if (!d) return [{ kind: UNKNOWN_DISH, detail: `${o.func} is not on the menu` }];
  const out: Mismatch[] = [];
  for (const s of o.spent) {
    if (s.max <= 0n) continue;
    const max = dishMax(d, s.asset);
    if (s.max > (max ?? 0n)) {
      out.push({
        kind: OVERSPEND,
        detail:
          max === undefined
            ? `${o.func} takes ${s.max} ${s.asset}; the menu declares none`
            : `${o.func} takes ${s.max} ${s.asset}; the menu allows ${max}`,
      });
    }
  }
  for (const c of o.called) {
    if (c === m.realm || d.calls.includes(c)) continue;
    out.push({ kind: UNDECLARED_CALL, detail: `${o.func} calls ${c}, which is not on the menu` });
  }
  return out;
}

export function menuString(m: Menu): string {
  let b = `${HEADER}\nrealm ${m.realm}\nversion ${m.version}\n`;
  for (const d of m.dishes) {
    b += `dish ${d.func}\n`;
    for (const l of d.maxSpend) b += `  spend ${l.asset} ${l.max}\n`;
    for (const c of d.calls) b += `  call ${c}\n`;
    if (d.note !== "") b += `  note ${d.note}\n`;
  }
  return b;
}

function cut(s: string, sep: string): [string, string, boolean] {
  const i = s.indexOf(sep);
  return i < 0 ? [s, "", false] : [s.slice(0, i), s.slice(i + sep.length), true];
}

function parseInt64(s: string): bigint | undefined {
  if (!/^[+-]?\d+$/.test(s)) return undefined;
  const n = BigInt(s);
  return n > INT64_MAX || n < -INT64_MAX - 1n ? undefined : n;
}

/** Same rules and messages as menu.Parse in Gno. */
export function parseMenu(s: string): Menu {
  const err = (msg: string) => new MenuError(msg);
  const size = byteLen(s);
  if (size > MAX_TEXT_LEN) throw err(`menu is ${size} bytes; the limit is ${MAX_TEXT_LEN}`);
  const lines = s.replace(/\n+$/, "").split("\n");
  if (lines.length < 3 || lines[0] !== HEADER) throw err(`menu must start with ${q(HEADER)}`);

  const m: Menu = { realm: "", version: "", dishes: [] };
  let d: Dish | undefined;
  for (let i = 1; i < lines.length; i++) {
    const line = lines[i]!;
    const n = i + 1;
    const indented = line.startsWith("  ");
    const [key, val, ok] = cut(indented ? line.slice(2) : line, " ");
    if (!ok || val === "") throw err(`line ${n}: expected "<key> <value>"`);
    if (indented !== (key === "spend" || key === "call" || key === "note")) {
      throw err(`line ${n}: ${q(key)} has the wrong indentation`);
    }
    if (indented && !d) throw err(`line ${n}: ${q(key)} before any dish`);
    switch (key) {
      case "realm":
        if (m.realm !== "" || n !== 2) throw err(`line ${n}: realm must be line 2, once`);
        m.realm = val;
        break;
      case "version":
        if (m.version !== "" || n !== 3) throw err(`line ${n}: version must be line 3, once`);
        m.version = val;
        break;
      case "dish":
        if (m.dishes.length === MAX_DISHES) throw err(`line ${n}: more than ${MAX_DISHES} dishes`);
        if (findDish(m, val)) throw err(`line ${n}: dish ${val} declared twice`);
        d = { func: val, maxSpend: [], calls: [], note: "" };
        m.dishes.push(d);
        break;
      case "spend": {
        const [asset, amt, ok2] = cut(val, " ");
        const max = parseInt64(amt);
        if (!ok2 || max === undefined || max < 0n) {
          throw err(`line ${n}: spend needs an asset and a non-negative amount`);
        }
        if (dishMax(d!, asset) !== undefined) throw err(`line ${n}: ${d!.func} spends ${asset} twice`);
        if (d!.maxSpend.length === MAX_LIMITS) throw err(`line ${n}: more than ${MAX_LIMITS} limits`);
        d!.maxSpend.push({ asset, max });
        break;
      }
      case "call":
        if (d!.calls.length === MAX_CALLS) throw err(`line ${n}: more than ${MAX_CALLS} calls`);
        if (d!.calls.includes(val)) throw err(`line ${n}: ${d!.func} calls ${val} twice`);
        d!.calls.push(val);
        break;
      case "note":
        if (d!.note !== "") throw err(`line ${n}: ${d!.func} has two notes`);
        d!.note = val;
        break;
      default:
        throw err(`line ${n}: unknown key ${q(key)}`);
    }
  }
  validateMenu(m);
  return m;
}

export function validateMenu(m: Menu): void {
  const err = (msg: string) => new MenuError(msg);
  if (!isToken(m.realm) || !m.realm.includes("/r/")) throw err(`realm ${q(m.realm)} must be a realm path`);
  if (!isToken(m.version)) throw err(`version ${q(m.version)} must be one word`);
  if (m.dishes.length > MAX_DISHES) throw err(`more than ${MAX_DISHES} dishes`);
  for (const d of m.dishes) {
    if (!isToken(d.func)) throw err(`dish ${q(d.func)} must be a function name`);
    if (d.maxSpend.length > MAX_LIMITS || d.calls.length > MAX_CALLS) {
      throw err(`dish ${d.func} has too many limits or calls`);
    }
    for (const l of d.maxSpend) {
      if (!isToken(l.asset) || l.max < 0n) throw err(`dish ${d.func}: bad limit ${l.asset} ${l.max}`);
    }
    for (const c of d.calls) if (!isToken(c)) throw err(`dish ${d.func}: bad call ${q(c)}`);
    if (byteLen(d.note) > MAX_NOTE_LEN || d.note.includes("\n")) {
      throw err(`dish ${d.func}: note must be one line of at most ${MAX_NOTE_LEN} bytes`);
    }
  }
}

function isToken(s: string): boolean {
  if (s === "" || byteLen(s) > MAX_FIELD) return false;
  for (let i = 0; i < s.length; i++) {
    const c = s.charCodeAt(i);
    if (c <= 0x20 || c > 0x7e) return false;
  }
  return true;
}
