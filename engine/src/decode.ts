// Stage 1 input decoding: every shape a user might paste becomes one Message.
//
//   Adena-style    {"type":"/vm.m_call","value":{"caller":…,"send":…,"pkg_path":…,"func":…,"args":[…]}}
//                  also {"messages":[…]} and a bare array of those
//   gnokey JSON    {"msg":[{"@type":"/vm.m_call","caller":…,…}],"fee":…,"signatures":…}
//   gnoweb link    https://onyx.testnets.gno.land/r/demo/bar$help&func=Pour&n=1
//   call text      gno.land/r/demo/bar.Pour("g1…", 25)   (caller and send given separately)
import type { Coin } from "./types.js";

export type Message =
  | { msg: "call"; caller?: string; send: string; pkgPath: string; func: string; args: string[]; namedArgs?: Record<string, string> }
  | { msg: "send"; from: string; to: string; amount: string }
  | { msg: "run"; caller: string; files: string[] };

export interface DecodeOptions {
  /** Caller to use when the input names none. */
  caller?: string;
  /** Coins to attach when the input names none, e.g. "1000ugnot". */
  send?: string;
}

export class DecodeError extends Error {}

export function decodeInput(raw: string, opts: DecodeOptions = {}): Message[] {
  const input = raw.trim();
  if (input === "") throw new DecodeError("Paste a transaction, a gnoweb link, or a realm call.");

  let msgs: Message[];
  if (input.startsWith("{") || input.startsWith("[")) msgs = fromJson(input);
  else if (/^https?:\/\//.test(input)) msgs = [fromGnowebLink(input)];
  else msgs = [fromCallText(input)];

  return msgs.map((m) => {
    if (m.msg !== "call") return m;
    return { ...m, caller: m.caller || opts.caller, send: m.send || opts.send || "" };
  });
}

// ---- JSON ------------------------------------------------------------------

type Json = Record<string, unknown>;

function fromJson(input: string): Message[] {
  let parsed: unknown;
  try {
    parsed = JSON.parse(input);
  } catch (e) {
    throw new DecodeError(`That looks like JSON but does not parse: ${(e as Error).message}`);
  }
  const list: unknown[] = Array.isArray(parsed)
    ? parsed
    : Array.isArray((parsed as Json).msg)
      ? ((parsed as Json).msg as unknown[])
      : Array.isArray((parsed as Json).messages)
        ? ((parsed as Json).messages as unknown[])
        : [parsed];
  if (list.length === 0) throw new DecodeError("The transaction has no messages.");
  return list.map((m) => fromJsonMsg(m as Json));
}

function fromJsonMsg(m: Json): Message {
  // Adena wraps fields in value; gnokey flattens them next to @type.
  const type = String(m.type ?? m["@type"] ?? m.typeUrl ?? "");
  const v = (m.value && typeof m.value === "object" ? m.value : m) as Json;
  const s = (k: string) => (v[k] === undefined || v[k] === null ? "" : String(v[k]));

  switch (type) {
    case "/vm.m_call":
      return {
        msg: "call",
        caller: s("caller"),
        send: s("send"),
        pkgPath: normalizePath(s("pkg_path")),
        func: s("func"),
        args: Array.isArray(v.args) ? v.args.map(String) : [],
      };
    case "/bank.MsgSend":
      return { msg: "send", from: s("from_address"), to: s("to_address"), amount: s("amount") };
    case "/vm.m_run": {
      const pkg = (v.package ?? {}) as Json;
      const files = Array.isArray(pkg.files) ? (pkg.files as Json[]).map((f) => String(f.name ?? "")) : [];
      return { msg: "run", caller: s("caller"), files };
    }
    default:
      throw new DecodeError(`Taster reads /vm.m_call, /bank.MsgSend and /vm.m_run messages, not "${type || "untyped"}".`);
  }
}

// ---- gnoweb links ----------------------------------------------------------

function fromGnowebLink(input: string): Message {
  let url: URL;
  try {
    url = new URL(input);
  } catch {
    throw new DecodeError("That link does not parse as a URL.");
  }
  // gnoweb puts the help marker in the path: /r/demo/bar$help&func=Pour&n=1.
  // Browsers may percent-encode the $, and some links use ?func= instead.
  const rest = decodeURIComponent(input.slice(url.origin.length)).replace(/#.*$/, "");
  const cut = rest.search(/[$?]/);
  const path = cut < 0 ? rest : rest.slice(0, cut);
  const query = cut < 0 ? "" : rest.slice(cut + 1).replace(/^help/, "").replace(/^[&?]/, "");
  if (!/^\/[pr]\//.test(path)) throw new DecodeError("A gnoweb link should point at a realm, like /r/demo/bar$help&func=Pour.");
  const params = new URLSearchParams(query.replace(/\?/g, "&"));
  const func = params.get("func");
  if (!func) throw new DecodeError("The link names no function. Open the realm's $help page and pick one.");
  params.delete("func");
  const namedArgs: Record<string, string> = {};
  for (const [k, val] of params) namedArgs[k] = val;
  return { msg: "call", send: "", pkgPath: "gno.land" + path, func, args: [], namedArgs };
}

// ---- call text -------------------------------------------------------------

function fromCallText(input: string): Message {
  const m = /^([\w.\-/]+)\.([A-Za-z_]\w*)\s*(?:\((.*)\))?\s*$/s.exec(input);
  if (!m) {
    throw new DecodeError('Write a realm call as gno.land/r/demo/bar.Pour(1), or paste a transaction or gnoweb link.');
  }
  return { msg: "call", send: "", pkgPath: normalizePath(m[1]!), func: m[2]!, args: splitArgs(m[3] ?? "") };
}

/** Splits Go-ish literal arguments: "quoted strings", numbers, bare words. */
export function splitArgs(s: string): string[] {
  const out: string[] = [];
  let i = 0;
  const skip = () => {
    while (i < s.length && /[\s,]/.test(s[i]!)) i++;
  };
  skip();
  while (i < s.length) {
    if (s[i] === '"' || s[i] === "`") {
      const q = s[i]!;
      let j = i + 1;
      let val = "";
      while (j < s.length && s[j] !== q) {
        if (q === '"' && s[j] === "\\" && j + 1 < s.length) {
          const n = s[j + 1]!;
          val += n === "n" ? "\n" : n === "t" ? "\t" : n;
          j += 2;
        } else val += s[j++];
      }
      if (j >= s.length) throw new DecodeError("An argument has an unclosed quote.");
      out.push(val);
      i = j + 1;
    } else {
      let j = i;
      while (j < s.length && s[j] !== ",") j++;
      out.push(s.slice(i, j).trim());
      i = j;
    }
    skip();
  }
  return out;
}

export function normalizePath(p: string): string {
  const t = p.trim().replace(/^https?:\/\/[^/]+/, "");
  if (t.startsWith("gno.land/")) return t;
  if (/^\/?[pr]\//.test(t)) return "gno.land/" + t.replace(/^\//, "");
  return t;
}

// ---- coins -----------------------------------------------------------------

/** Parses "1000ugnot,5foo" into coins. Throws on anything else. */
export function parseCoins(s: string): Coin[] {
  if (s.trim() === "") return [];
  return s.split(",").map((part) => {
    const m = /^\s*(\d+)\s*([a-z][a-z0-9/:._-]{0,127})\s*$/i.exec(part);
    if (!m) throw new DecodeError(`"${part}" is not an amount like 1000ugnot.`);
    return { amount: BigInt(m[1]!), denom: m[2]! };
  });
}

export function formatCoins(coins: Coin[]): string {
  return coins.map((c) => `${c.amount}${c.denom}`).join(",");
}
