// Test-only Rpc that serves vm/qfile from this repo's gno/ tree (paths under
// gno.land/{p,r}/taster/...) plus any in-memory packages a test adds. It
// answers unknown packages the way Onyx does: /vm.InvalidPackageError.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import type { AbciResult, Rpc } from "../src/types.js";

const gnoRoot = fileURLToPath(new URL("../../gno/", import.meta.url));
const enc = new TextEncoder();
const dec = new TextDecoder();

export type MemPackages = Record<string, Record<string, string>>;

function localDir(pkgPath: string): string | undefined {
  const m = /^gno\.land\/([pr])\/taster\/(.+)$/.exec(pkgPath);
  if (!m) return undefined;
  const dir = join(gnoRoot, m[1]!, m[2]!);
  try {
    return statSync(dir).isDirectory() ? dir : undefined;
  } catch {
    return undefined;
  }
}

export function localRpc(mem: MemPackages = {}): Rpc & { queries: string[] } {
  const queries: string[] = [];
  const answer = (path: string, data: string, body: string | null): AbciResult => ({
    error: body === null ? "/vm.InvalidPackageError" : null,
    log: body === null ? `package "${data}" is not available` : "",
    data: enc.encode(body ?? ""),
    evidence: { rpc: `abci_query ${path}`, params: { path, data }, excerpt: (body ?? "not available").slice(0, 80) },
  });

  return {
    chainId: "local",
    remote: "local",
    queries,
    async abciQuery(path, d) {
      const data = typeof d === "string" ? d : dec.decode(d);
      queries.push(`${path} ${data}`);
      if (path !== "vm/qfile") return answer(path, data, null);

      const files = (pkg: string): Record<string, string> | undefined => {
        if (mem[pkg]) return mem[pkg];
        const dir = localDir(pkg);
        if (!dir) return undefined;
        const out: Record<string, string> = {};
        for (const f of readdirSync(dir)) out[f] = readFileSync(join(dir, f), "utf8");
        return out;
      };

      const listing = files(data);
      if (listing) return answer(path, data, Object.keys(listing).sort().join("\n"));
      const slash = data.lastIndexOf("/");
      const file = files(data.slice(0, slash))?.[data.slice(slash + 1)];
      return answer(path, data, file ?? null);
    },
  };
}
