// vm/qeval runs a read-only expression in a realm and answers with a Go-style
// typed literal: ("text" string), (0 int64), (true bool).
import type { Evidence, Rpc } from "./types.js";

const dec = new TextDecoder();

export type QevalResult =
  | { ok: true; value: string; type: string; evidence: Evidence }
  | { ok: false; error: string; notDeclared: boolean; evidence: Evidence };

export async function qeval(rpc: Rpc, pkgPath: string, expr: string): Promise<QevalResult> {
  const r = await rpc.abciQuery("vm/qeval", `${pkgPath}.${expr}`);
  if (r.error) {
    const msg = /Data: [^{]*\{s:"([^"\n]*)/.exec(r.log)?.[1] ?? r.log.split("\n")[0] ?? r.error;
    return { ok: false, error: msg, notDeclared: /not declared/.test(r.log), evidence: r.evidence };
  }
  const parsed = parseTyped(dec.decode(r.data));
  if (!parsed) return { ok: false, error: `unexpected qeval output: ${dec.decode(r.data).slice(0, 80)}`, notDeclared: false, evidence: r.evidence };
  return { ok: true, ...parsed, evidence: r.evidence };
}

/** Splits "(<literal> <type>)" into its parts and unquotes string literals. */
export function parseTyped(out: string): { value: string; type: string } | undefined {
  const m = /^\(([\s\S]*) ([^\s()]+)\)\s*$/.exec(out.trim());
  if (!m) return undefined;
  const [, lit, type] = m as unknown as [string, string, string];
  return { value: lit.startsWith('"') ? goUnquote(lit) : lit, type };
}

/** strconv.Unquote for double-quoted Go literals. */
export function goUnquote(s: string): string {
  if (!s.startsWith('"') || !s.endsWith('"')) throw new Error(`not a quoted string: ${s.slice(0, 20)}`);
  const body = s.slice(1, -1);
  const bytes: number[] = [];
  const enc = new TextEncoder();
  const simple: Record<string, number> = { a: 7, b: 8, f: 12, n: 10, r: 13, t: 9, v: 11, "\\": 92, '"': 34, "'": 39 };
  for (let i = 0; i < body.length; i++) {
    const c = body[i]!;
    if (c !== "\\") {
      const cp = body.codePointAt(i)!;
      if (cp > 0xffff) i++;
      bytes.push(...enc.encode(String.fromCodePoint(cp)));
      continue;
    }
    const n = body[++i]!;
    if (n in simple) bytes.push(simple[n]!);
    else if (n === "x") {
      bytes.push(parseInt(body.slice(i + 1, i + 3), 16));
      i += 2;
    } else if (n === "u" || n === "U") {
      const len = n === "u" ? 4 : 8;
      bytes.push(...enc.encode(String.fromCodePoint(parseInt(body.slice(i + 1, i + 1 + len), 16))));
      i += len;
    } else if (/[0-7]/.test(n)) {
      bytes.push(parseInt(body.slice(i, i + 3), 8));
      i += 2;
    } else throw new Error(`bad escape \\${n}`);
  }
  return dec.decode(Uint8Array.from(bytes));
}
