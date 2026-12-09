// Stage 3: follow realm crossings from source, up to maxDepth hops, to list
// every realm a call can touch. Helpers inside the same realm are followed at
// the same depth. Crossings Taster cannot resolve statically (a function value,
// an interface method) are reported as untraceable, never silently dropped.
import { isRealmPath } from "./parse.js";
import type { PackageCache } from "./source.js";
import type { Evidence, PathData, PathEdge } from "./types.js";

export const MAX_DEPTH = 3;

export interface TraceResult {
  data: PathData;
  evidence: Evidence[];
}

export async function tracePath(
  cache: PackageCache,
  start: { pkgPath: string; func: string },
  maxDepth = MAX_DEPTH,
): Promise<TraceResult> {
  const realms: string[] = [start.pkgPath];
  const edges: PathEdge[] = [];
  const untraceable: PathData["untraceable"] = [];
  const evidence = new Map<string, Evidence>();
  const visited = new Set<string>();
  const queue: { pkgPath: string; func: string; depth: number }[] = [{ ...start, depth: 0 }];
  let deepest = 0;

  while (queue.length > 0) {
    const { pkgPath, func, depth } = queue.shift()!;
    const key = `${pkgPath}.${func}`;
    if (visited.has(key)) continue;
    visited.add(key);

    const loc = await cache.find(pkgPath, func);
    const pkg = loc?.pkg ?? (await cache.get(pkgPath));
    for (const ev of pkg?.evidence ?? []) evidence.set(`${ev.rpc} ${String(ev.params.data)}`, ev);
    if (!loc) continue;

    for (const call of loc.decl.calls) {
      if (call.qualifier === undefined && !call.crossing) {
        // A helper in the same package: follow it at the same depth.
        if (loc.pkg.files.some((f) => f.funcs.some((d) => d.name === call.name && !d.receiver))) {
          queue.push({ pkgPath, func: call.name, depth });
        }
        continue;
      }
      if (!call.crossing) continue;
      if (!isRealmPath(call.importPath)) {
        untraceable.push({ realm: pkgPath, file: loc.file.name, line: call.line, expr: `${call.callee}${call.args}` });
        continue;
      }
      const to = call.importPath;
      edges.push({ from: pkgPath, to, func: call.name, file: loc.file.name, line: call.line, depth: depth + 1 });
      deepest = Math.max(deepest, depth + 1);
      if (!realms.includes(to)) realms.push(to);
      if (depth + 1 < maxDepth) queue.push({ pkgPath: to, func: call.name, depth: depth + 1 });
    }
  }

  return { data: { realms, edges, untraceable, maxDepth: deepest }, evidence: [...evidence.values()] };
}

/** Realms the call crossed into, excluding the called realm itself. */
export function crossedRealms(path: PathData): string[] {
  return path.realms.slice(1);
}
