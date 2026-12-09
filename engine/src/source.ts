// Stage 2: read a realm's source from the chain (vm/qfile), parse it once per
// tasting, and build the "source" finding for the called function.
import type { Parser } from "web-tree-sitter";
import { shortPath } from "./address.js";
import { parseGnoFile, tagLines, type FuncDecl, type GnoFile } from "./parse.js";
import type { Evidence, Rpc, SourceData } from "./types.js";

const dec = new TextDecoder();

export interface FuncSig {
  name: string;
  /** Parameters without the leading cur realm. */
  params: { name: string; type: string }[];
  crossing: boolean;
  results: string[];
}

export interface Package {
  pkgPath: string;
  files: GnoFile[];
  evidence: Evidence[];
}

export interface Located {
  pkg: Package;
  file: GnoFile;
  decl: FuncDecl;
}

/** The realm parameter shows up in vm/qfuncs as an expanded interface type. */
export const isRealmType = (t: string) => t === "realm" || t.startsWith("interface {.seal");

const isSourceFile = (f: string) => f.endsWith(".gno") && !f.endsWith("_test.gno") && !f.endsWith("_filetest.gno");

/** Per-tasting cache: every package is fetched and parsed at most once. */
export class PackageCache {
  private pkgs = new Map<string, Promise<Package | null>>();
  private sigs = new Map<string, Promise<{ sigs: FuncSig[]; evidence: Evidence } | null>>();

  constructor(
    readonly rpc: Rpc,
    private parser: Parser,
  ) {}

  /** The parsed package, or null when the chain has no package at that path. */
  get(pkgPath: string): Promise<Package | null> {
    let p = this.pkgs.get(pkgPath);
    if (!p) this.pkgs.set(pkgPath, (p = this.load(pkgPath)));
    return p;
  }

  private async load(pkgPath: string): Promise<Package | null> {
    const list = await this.rpc.abciQuery("vm/qfile", pkgPath);
    if (list.error) return null;
    const evidence = [list.evidence];
    const names = dec.decode(list.data).split("\n").filter(isSourceFile);
    const files = await Promise.all(
      names.map(async (name) => {
        const r = await this.rpc.abciQuery("vm/qfile", `${pkgPath}/${name}`);
        if (r.error) throw new Error(`vm/qfile ${pkgPath}/${name}: ${r.error}`);
        evidence.push(r.evidence);
        return parseGnoFile(this.parser, name, dec.decode(r.data));
      }),
    );
    return { pkgPath, files, evidence };
  }

  /** Finds a top-level function (not a method) by name. */
  async find(pkgPath: string, func: string): Promise<Located | null> {
    const pkg = await this.get(pkgPath);
    if (!pkg) return null;
    for (const file of pkg.files) {
      const decl = file.funcs.find((f) => f.name === func && !f.receiver);
      if (decl) return { pkg, file, decl };
    }
    return null;
  }

  /** Exported function signatures from vm/qfuncs. */
  funcs(pkgPath: string): Promise<{ sigs: FuncSig[]; evidence: Evidence } | null> {
    let p = this.sigs.get(pkgPath);
    if (!p) {
      p = (async () => {
        const r = await this.rpc.abciQuery("vm/qfuncs", pkgPath);
        if (r.error) return null;
        type Raw = { FuncName: string; Params: { Name: string; Type: string }[] | null; Results: { Type: string }[] | null };
        const raw = JSON.parse(dec.decode(r.data)) as Raw[];
        const sigs = raw.map((f) => {
          const params = f.Params ?? [];
          const crossing = params.length > 0 && isRealmType(params[0]!.Type);
          return {
            name: f.FuncName,
            params: (crossing ? params.slice(1) : params).map((p) => ({ name: p.Name, type: p.Type })),
            crossing,
            results: (f.Results ?? []).map((x) => x.Type),
          };
        });
        return { sigs, evidence: r.evidence };
      })();
      this.sigs.set(pkgPath, p);
    }
    return p;
  }
}

export function gnowebSourceUrl(gnoweb: string, pkgPath: string, file: string): string {
  return `${gnoweb}${pkgPath.replace(/^gno\.land/, "")}$source&file=${encodeURIComponent(file)}`;
}

/** The "source" finding's data for a located function. */
export function sourceData(loc: Located, gnoweb: string): SourceData {
  const { file, decl, pkg } = loc;
  return {
    pkgPath: pkg.pkgPath,
    file: file.name,
    func: decl.name,
    startLine: decl.startLine,
    endLine: decl.endLine,
    lines: file.lines.slice(decl.startLine - 1, decl.endLine),
    tagged: tagLines(decl, shortPath),
    gnowebUrl: gnowebSourceUrl(gnoweb, pkg.pkgPath, file.name),
  };
}
