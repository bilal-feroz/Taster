// Runs the Gno parity cases through the TypeScript port. The cases live in
// gno/p/menu/parity_test.gno and nowhere else, so the ports cannot drift.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { compare, menuString, mismatchString, parseMenu, type Observed } from "../src/menu.js";

const gnoFile = fileURLToPath(new URL("../../gno/p/menu/parity_test.gno", import.meta.url));
const source = readFileSync(gnoFile, "utf8");
const raw = /const parityCases = `([\s\S]*?)`/.exec(source)?.[1];

interface Case {
  name: string;
  menu: string;
  obs: Observed;
  want: string[];
}

function parseCases(text: string): Case[] {
  return text
    .split("=== ")
    .slice(1)
    .map((chunk) => {
      const nl = chunk.indexOf("\n");
      const name = chunk.slice(0, nl);
      const rest = chunk.slice(nl + 1);
      const [menu, afterMenu] = rest.split("--- observed\n") as [string, string];
      const [obsText, wantText] = afterMenu.split("--- want\n") as [string, string];
      const obs: Observed = { func: "", spent: [], called: [] };
      for (const line of obsText.trim().split("\n")) {
        const [key, ...vals] = line.split(" ");
        const val = vals.join(" ");
        if (key === "func") obs.func = val;
        if (key === "spent") obs.spent.push({ asset: vals[0]!, max: BigInt(vals[1]!) });
        if (key === "called") obs.called.push(val);
      }
      const want = wantText
        .trim()
        .split("\n")
        .filter((l) => l !== "none");
      return { name, menu, obs, want };
    });
}

describe("menu parity with gno/p/menu", () => {
  it("finds the shared cases", () => {
    expect(raw, "parityCases constant not found").toBeDefined();
    expect(parseCases(raw!)).toHaveLength(20);
  });

  for (const c of raw ? parseCases(raw) : []) {
    it(c.name, () => {
      const m = parseMenu(c.menu);
      expect(menuString(m)).toBe(c.menu.replace(/\n*$/, "\n"));
      expect(compare(m, c.obs).map(mismatchString)).toEqual(c.want);
    });
  }
});
