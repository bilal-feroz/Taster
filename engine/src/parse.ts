// Reads Gno source with tree-sitter's stock Go grammar. Gno 0.9 syntax
// (cur realm, cross(cur)) is valid Go, so the grammar needs no changes.
import { Language, Parser, type Node } from "web-tree-sitter";
import type { LineTag, TaggedLine } from "./types.js";

export interface ParserOptions {
  /** The Go grammar: a path (Node) or the wasm bytes (browser). */
  goWasm?: string | Uint8Array;
  /** Where web-tree-sitter finds its own tree-sitter.wasm, for bundlers. */
  locateFile?: (file: string, dir: string) => string;
}

let shared: Promise<Parser> | undefined;

/** One parser per process; it holds no chain state, only the grammar. */
export function goParser(opts: ParserOptions = {}): Promise<Parser> {
  shared ??= (async () => {
    await Parser.init(opts.locateFile ? { locateFile: opts.locateFile } : undefined);
    const lang = await Language.load(opts.goWasm ?? (await defaultGoWasm()));
    const p = new Parser();
    p.setLanguage(lang);
    return p;
  })();
  return shared;
}

async function defaultGoWasm(): Promise<string> {
  const { createRequire } = await import(/* webpackIgnore: true */ "node:module");
  return createRequire(import.meta.url).resolve("tree-sitter-go/tree-sitter-go.wasm");
}

export interface CallSite {
  line: number;
  /** Callee as written, e.g. "pantry.TransferFrom" or "panic". */
  callee: string;
  /** "pantry" in pantry.TransferFrom; undefined for a bare call. */
  qualifier?: string;
  name: string;
  /** Set when the qualifier is an import. */
  importPath?: string;
  /** First argument is cross(...). */
  crossing: boolean;
  args: string;
}

export interface FuncDecl {
  name: string;
  receiver?: string;
  startLine: number;
  endLine: number;
  params: string;
  /** Takes cur realm as its first parameter. */
  crossing: boolean;
  calls: CallSite[];
  /** Writes to package-level variables. */
  writes: { line: number; target: string }[];
}

export interface GnoFile {
  name: string;
  lines: string[];
  imports: Record<string, string>;
  globals: string[];
  funcs: FuncDecl[];
  hasError: boolean;
}

const MUTATORS = /^(Set|Remove|Delete|Mint|Burn|Append|Push|Insert|Put|Add|Inc|Dec|Pop|Clear)/;
const VALUE_MOVERS = /^(Transfer|TransferFrom|SendCoins|Send|Mint|Burn|Withdraw|Deposit|Pay|Refund)$/;

/** The name an import is used by when it has no explicit alias. */
export function importName(path: string): string {
  const parts = path.split("/").filter((s) => !/^v\d+$/.test(s));
  return parts[parts.length - 1] ?? path;
}

const nodes = (list: (Node | null)[]) => list.filter((n): n is Node => n !== null);

export function parseGnoFile(parser: Parser, name: string, source: string): GnoFile {
  const tree = parser.parse(source);
  if (!tree) throw new Error(`tree-sitter could not parse ${name}`);
  const root = tree.rootNode;

  const imports: Record<string, string> = {};
  for (const spec of nodes(root.descendantsOfType("import_spec"))) {
    const path = spec.childForFieldName("path")?.text.slice(1, -1) ?? "";
    const alias = spec.childForFieldName("name")?.text;
    if (alias === "_" || alias === ".") continue;
    imports[alias ?? importName(path)] = path;
  }

  const globals: string[] = [];
  for (const decl of nodes(root.namedChildren).filter((n) => n.type === "var_declaration")) {
    for (const spec of nodes(decl.descendantsOfType("var_spec"))) {
      for (const n of nodes(spec.childrenForFieldName("name"))) globals.push(n.text);
    }
  }

  const funcs: FuncDecl[] = [];
  for (const decl of nodes(root.namedChildren)) {
    if (decl.type !== "function_declaration" && decl.type !== "method_declaration") continue;
    const params = decl.childForFieldName("parameters");
    const first = params ? nodes(params.namedChildren)[0] : undefined;
    funcs.push({
      name: decl.childForFieldName("name")?.text ?? "",
      receiver: decl.childForFieldName("receiver")?.text,
      startLine: decl.startPosition.row + 1,
      endLine: decl.endPosition.row + 1,
      params: params?.text ?? "()",
      crossing: first?.childForFieldName("type")?.text === "realm",
      calls: callsIn(decl, imports),
      writes: writesIn(decl, globals),
    });
  }

  return { name, lines: source.split("\n"), imports, globals, funcs, hasError: root.hasError };
}

function callsIn(decl: Node, imports: Record<string, string>): CallSite[] {
  const out: CallSite[] = [];
  for (const call of nodes(decl.descendantsOfType("call_expression"))) {
    const fn = call.childForFieldName("function");
    const args = call.childForFieldName("arguments");
    if (!fn || !args) continue;
    let qualifier: string | undefined;
    let name = fn.text;
    if (fn.type === "selector_expression") {
      qualifier = fn.childForFieldName("operand")?.text;
      name = fn.childForFieldName("field")?.text ?? name;
    }
    const firstArg = nodes(args.namedChildren)[0];
    const crossing =
      firstArg?.type === "call_expression" && firstArg.childForFieldName("function")?.text === "cross";
    out.push({
      line: call.startPosition.row + 1,
      callee: fn.text,
      qualifier,
      name,
      importPath: qualifier !== undefined ? imports[qualifier] : undefined,
      crossing,
      args: args.text,
    });
  }
  return out.sort((a, b) => a.line - b.line);
}

function rootIdent(n: Node | null): string | undefined {
  while (n && (n.type === "selector_expression" || n.type === "index_expression" || n.type === "parenthesized_expression")) {
    n = n.childForFieldName("operand") ?? n.namedChildren[0] ?? null;
  }
  return n?.type === "identifier" ? n.text : undefined;
}

function writesIn(decl: Node, globals: string[]): { line: number; target: string }[] {
  if (globals.length === 0) return [];
  const g = new Set(globals);
  const out: { line: number; target: string }[] = [];
  const add = (n: Node, target: string | undefined) => {
    if (target && g.has(target)) out.push({ line: n.startPosition.row + 1, target });
  };
  for (const st of nodes(decl.descendantsOfType(["assignment_statement", "inc_statement", "dec_statement"]))) {
    const left = st.childForFieldName("left") ?? st.namedChildren[0] ?? null;
    const targets = left?.type === "expression_list" ? nodes(left.namedChildren) : left ? [left] : [];
    for (const t of targets) add(st, rootIdent(t));
  }
  for (const call of nodes(decl.descendantsOfType("call_expression"))) {
    const fn = call.childForFieldName("function");
    if (fn?.type !== "selector_expression") continue;
    if (!MUTATORS.test(fn.childForFieldName("field")?.text ?? "")) continue;
    add(call, rootIdent(fn.childForFieldName("operand")));
  }
  return out;
}

export const isRealmPath = (p: string | undefined): p is string => !!p && /^gno\.land\/r\//.test(p);

/** Margin tags for each interesting line of a function. */
export function tagLines(fn: FuncDecl, shortName: (path: string) => string = importName): TaggedLine[] {
  const byLine = new Map<number, { tags: Set<LineTag>; notes: string[]; realms: Set<string> }>();
  const at = (line: number) => {
    let e = byLine.get(line);
    if (!e) byLine.set(line, (e = { tags: new Set(), notes: [], realms: new Set() }));
    return e;
  };
  for (const c of fn.calls) {
    if (c.callee === "panic") at(c.line).tags.add("panics");
    if (c.name === "Emit") at(c.line).tags.add("emits");
    if (VALUE_MOVERS.test(c.name)) {
      const e = at(c.line);
      e.tags.add("moves value");
      e.notes.push(`${c.name}`);
    }
    if (c.crossing && isRealmPath(c.importPath)) {
      const e = at(c.line);
      e.tags.add("crosses realm");
      e.notes.push(`crosses into ${shortName(c.importPath)}`);
      e.realms.add(c.importPath);
    }
  }
  for (const w of fn.writes) {
    const e = at(w.line);
    e.tags.add("writes state");
    e.notes.push(`writes ${w.target}`);
  }
  return [...byLine.entries()]
    .sort(([a], [b]) => a - b)
    .map(([line, e]) => ({ line, tags: [...e.tags], note: [...new Set(e.notes)].join("; "), realms: [...e.realms] }));
}
