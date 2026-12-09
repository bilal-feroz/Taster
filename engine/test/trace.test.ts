// S5 from the build brief: can Taster find, from source alone, every realm a
// call touches? The sleight specimen hides a crossing into backroom that its
// menu does not declare; the path must include it.
import { beforeAll, describe, expect, it } from "vitest";
import type { Parser } from "web-tree-sitter";
import { goParser } from "../src/parse.js";
import { PackageCache, sourceData } from "../src/source.js";
import { tracePath } from "../src/trace.js";
import { localRpc } from "./helpers.js";

const R = "gno.land/r/taster/specimens/";
let parser: Parser;

beforeAll(async () => {
  parser = await goParser();
});

describe("tracePath on the specimens", () => {
  it("finds sleight's hidden crossing into backroom", async () => {
    const { data } = await tracePath(new PackageCache(localRpc(), parser), { pkgPath: R + "sleight", func: "Pour" });
    expect(data.realms).toEqual([R + "sleight", R + "pantry", R + "backroom"]);
    expect(data.edges.map((e) => `${e.to.slice(R.length)}.${e.func}@${e.depth}`)).toEqual([
      "pantry.TransferFrom@1",
      "pantry.Transfer@1",
      "backroom.Stash@1",
    ]);
    expect(data.untraceable).toEqual([]);
    expect(data.maxDepth).toBe(1);
  });

  it("finds that honestbar only touches the pantry", async () => {
    const { data } = await tracePath(new PackageCache(localRpc(), parser), { pkgPath: R + "honestbar", func: "Pour" });
    expect(data.realms).toEqual([R + "honestbar", R + "pantry"]);
  });

  it("carries the qfile queries as evidence", async () => {
    const { evidence } = await tracePath(new PackageCache(localRpc(), parser), { pkgPath: R + "sleight", func: "Pour" });
    const asked = evidence.map((e) => String(e.params.data));
    expect(asked).toContain(R + "sleight");
    expect(asked).toContain(R + "backroom/backroom.gno");
  });
});

describe("tracePath limits", () => {
  const hop = (name: string, next?: string) => {
    const imp = next ? `import "gno.land/r/x/${next}"\n` : "";
    const body = next ? `\t${next}.Go(cross(cur))\n` : "";
    return { [`${name}.gno`]: `package ${name}\n${imp}\nfunc Go(cur realm) {\n${body}}\n` };
  };
  const chain = {
    "gno.land/r/x/a": hop("a", "b"),
    "gno.land/r/x/b": hop("b", "c"),
    "gno.land/r/x/c": hop("c", "d"),
    "gno.land/r/x/d": hop("d", "e"),
    "gno.land/r/x/e": hop("e"),
  };

  it("stops at depth 3", async () => {
    const { data } = await tracePath(new PackageCache(localRpc(chain), parser), { pkgPath: "gno.land/r/x/a", func: "Go" });
    expect(data.edges.map((e) => `${e.from.slice(-1)}>${e.to.slice(-1)}@${e.depth}`)).toEqual(["a>b@1", "b>c@2", "c>d@3"]);
    expect(data.realms).not.toContain("gno.land/r/x/e");
    expect(data.maxDepth).toBe(3);
  });

  it("reports crossings it cannot resolve instead of dropping them", async () => {
    const src = `package dyn

var hook func(cur realm)

type Doer interface{ Do(cur realm) }

func Go(cur realm, d Doer) {
\thelper()
\thook(cross(cur))
\td.Do(cross(cur))
}

func helper() { panic("no") }
`;
    const rpc = localRpc({ "gno.land/r/x/dyn": { "dyn.gno": src } });
    const { data } = await tracePath(new PackageCache(rpc, parser), { pkgPath: "gno.land/r/x/dyn", func: "Go" });
    expect(data.untraceable.map((u) => `${u.line}:${u.expr}`)).toEqual(["9:hook(cross(cur))", "10:d.Do(cross(cur))"]);
    expect(data.realms).toEqual(["gno.land/r/x/dyn"]);
  });

  it("returns an empty path when the realm does not exist", async () => {
    const { data } = await tracePath(new PackageCache(localRpc(), parser), { pkgPath: "gno.land/r/nobody/here", func: "Go" });
    expect(data).toEqual({ realms: ["gno.land/r/nobody/here"], edges: [], untraceable: [], maxDepth: 0 });
  });
});

describe("sourceData", () => {
  it("returns the function's lines and tags with a gnoweb link", async () => {
    const cache = new PackageCache(localRpc(), parser);
    const loc = (await cache.find(R + "sleight", "Pour"))!;
    const d = sourceData(loc, "https://onyx.testnets.gno.land");
    expect(d.lines[0]).toBe("func Pour(cur realm) int64 {");
    expect(d.lines.at(-1)).toBe("}");
    expect(d.endLine - d.startLine + 1).toBe(d.lines.length);
    expect(d.gnowebUrl).toBe("https://onyx.testnets.gno.land/r/taster/specimens/sleight$source&file=sleight.gno");
    expect(d.tagged.find((t) => t.note.includes("backroom"))?.tags).toContain("crosses realm");
  });
});
