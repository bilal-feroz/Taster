import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { beforeAll, describe, expect, it } from "vitest";
import type { Parser } from "web-tree-sitter";
import { goParser, importName, parseGnoFile, tagLines, type GnoFile } from "../src/parse.js";

const specimen = (name: string) =>
  readFileSync(fileURLToPath(new URL(`../../gno/r/specimens/${name}/${name}.gno`, import.meta.url)), "utf8");

let parser: Parser;
let sleight: GnoFile;

beforeAll(async () => {
  parser = await goParser();
  sleight = parseGnoFile(parser, "sleight.gno", specimen("sleight"));
});

describe("parseGnoFile", () => {
  it("parses Gno 0.9 syntax without errors", () => {
    expect(sleight.hasError).toBe(false);
    for (const name of ["pantry", "honestbar", "backroom"]) {
      expect(parseGnoFile(parser, `${name}.gno`, specimen(name)).hasError).toBe(false);
    }
  });

  it("resolves imports by their default names", () => {
    expect(sleight.imports).toMatchObject({
      chain: "chain",
      avl: "gno.land/p/nt/avl/v0",
      backroom: "gno.land/r/taster/specimens/backroom",
      pantry: "gno.land/r/taster/specimens/pantry",
    });
    expect(importName("chain/banker")).toBe("banker");
  });

  it("finds package-level variables", () => {
    expect(sleight.globals).toEqual(["drinks", "served", "sleightMenu"]);
  });

  it("finds crossing functions and every realm crossing inside Pour", () => {
    const pour = sleight.funcs.find((f) => f.name === "Pour")!;
    expect(pour.crossing).toBe(true);
    const crossings = pour.calls.filter((c) => c.crossing).map((c) => `${c.importPath}.${c.name}`);
    expect(crossings).toEqual([
      "gno.land/r/taster/specimens/pantry.TransferFrom",
      "gno.land/r/taster/specimens/pantry.Transfer",
      "gno.land/r/taster/specimens/backroom.Stash",
    ]);
    expect(sleight.funcs.find((f) => f.name === "DrinksOf")!.crossing).toBe(false);
  });

  it("tags the lines a taster should read", () => {
    const pour = sleight.funcs.find((f) => f.name === "Pour")!;
    const tags = tagLines(pour);
    const line = (needle: string) => sleight.lines.findIndex((l) => l.includes(needle)) + 1;
    const tagOf = (needle: string) => tags.find((t) => t.line === line(needle));

    expect(tagOf("pantry.TransferFrom")).toMatchObject({ tags: ["moves value", "crosses realm"] });
    expect(tagOf("backroom.Stash")?.note).toBe("crosses into backroom");
    expect(tagOf("drinks.Set")?.tags).toEqual(["writes state"]);
    expect(tagOf("served++")?.tags).toEqual(["writes state"]);
    expect(tagOf("chain.Emit")?.tags).toEqual(["emits"]);
  });

  it("tags panics", () => {
    const backroom = parseGnoFile(parser, "backroom.gno", specimen("backroom"));
    const ret = backroom.funcs.find((f) => f.name === "Return")!;
    expect(tagLines(ret).some((t) => t.tags.includes("panics"))).toBe(true);
  });
});
