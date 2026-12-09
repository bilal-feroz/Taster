// Mirrors TestParseRejectsMalformedInput and TestMaxSizes in gno/p/menu so the
// two parsers reject the same inputs with the same words.
import { describe, expect, it } from "vitest";
import { MAX_TEXT_LEN, MenuError, parseMenu } from "../src/menu.js";

const bar = "gno.land/r/t/bar";
const pantry = "gno.land/r/t/pantry";
const head = `menu v1\nrealm ${bar}\nversion 1\n`;

const cases: [string, string, string][] = [
  ["empty", "", "must start with"],
  ["wrong header", `menu v2\nrealm ${bar}\nversion 1\n`, "must start with"],
  ["realm not a realm", "menu v1\nrealm gno.land/p/x/y\nversion 1\n", "must be a realm path"],
  ["realm out of place", `menu v1\nversion 1\nrealm ${bar}\n`, "version must be line 3"],
  ["missing value", head + "dish\n", "expected"],
  ["unknown key", head + "flavour sweet\n", "unknown key"],
  ["spend before dish", head + "  spend ugnot 1\n", "before any dish"],
  ["unindented spend", head + "dish Pour\nspend ugnot 1\n", "wrong indentation"],
  ["negative spend", head + "dish Pour\n  spend ugnot -1\n", "non-negative"],
  ["spend no amount", head + "dish Pour\n  spend ugnot\n", "non-negative"],
  ["duplicate dish", head + "dish Pour\ndish Pour\n", "declared twice"],
  ["duplicate spend", head + "dish Pour\n  spend ugnot 1\n  spend ugnot 2\n", "twice"],
  ["duplicate call", head + `dish Pour\n  call ${pantry}\n  call ${pantry}\n`, "twice"],
  ["two notes", head + "dish Pour\n  note a\n  note b\n", "two notes"],
  ["bad func name", head + "dish Po\tur\n", "must be a function name"],
];

describe("parseMenu rejects what the Gno parser rejects", () => {
  for (const [name, text, want] of cases) {
    it(name, () => {
      expect(() => parseMenu(text)).toThrow(MenuError);
      expect(() => parseMenu(text)).toThrow(want);
    });
  }

  it("rejects text over the size limit", () => {
    expect(() => parseMenu(head + "x".repeat(MAX_TEXT_LEN))).toThrow("the limit is");
  });

  it("accepts a menu without a trailing newline", () => {
    expect(parseMenu(head + "dish Pour").dishes).toHaveLength(1);
  });

  it("reads limits as bigints", () => {
    const m = parseMenu(head + "dish Pour\n  spend ugnot 9223372036854775807\n");
    expect(m.dishes[0]!.maxSpend[0]!.max).toBe(9223372036854775807n);
    expect(() => parseMenu(head + "dish Pour\n  spend ugnot 9223372036854775808\n")).toThrow("non-negative");
  });
});
