import { describe, expect, it } from "vitest";
import { DecodeError, decodeInput, normalizePath, parseCoins, splitArgs } from "../src/decode.js";

const SLEIGHT = "gno.land/r/taster/specimens/sleight";
const ALICE = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

describe("decodeInput", () => {
  it("reads an Adena-style message", () => {
    const [m] = decodeInput(
      JSON.stringify({
        type: "/vm.m_call",
        value: { caller: ALICE, send: "", pkg_path: SLEIGHT, func: "Pour", args: null },
      }),
    );
    expect(m).toEqual({ msg: "call", caller: ALICE, send: "", pkgPath: SLEIGHT, func: "Pour", args: [] });
  });

  it("reads gnokey's printed tx JSON with several messages", () => {
    const tx = {
      msg: [
        { "@type": "/vm.m_call", caller: ALICE, send: "5ugnot", pkg_path: SLEIGHT, func: "Pour", args: ["1", "x"] },
        { "@type": "/bank.MsgSend", from_address: ALICE, to_address: ALICE, amount: "7ugnot" },
      ],
      fee: { gas_wanted: "2000000", gas_fee: "2000ugnot" },
      signatures: null,
      memo: "",
    };
    const msgs = decodeInput(JSON.stringify(tx));
    expect(msgs).toHaveLength(2);
    expect(msgs[0]).toMatchObject({ msg: "call", send: "5ugnot", args: ["1", "x"] });
    expect(msgs[1]).toEqual({ msg: "send", from: ALICE, to: ALICE, amount: "7ugnot" });
  });

  it("reads a gnoweb $help link with named args", () => {
    const [m] = decodeInput("https://onyx.testnets.gno.land/r/taster/specimens/sleight$help&func=Pour&note=hi%20there");
    expect(m).toEqual({
      msg: "call",
      send: "",
      caller: undefined,
      pkgPath: SLEIGHT,
      func: "Pour",
      args: [],
      namedArgs: { note: "hi there" },
    });
  });

  it("accepts a percent-encoded $ in a link", () => {
    const [m] = decodeInput("https://onyx.testnets.gno.land/r/demo/bar%24help&func=Pour");
    expect(m).toMatchObject({ pkgPath: "gno.land/r/demo/bar", func: "Pour" });
  });

  it("reads call text and applies the default caller and send", () => {
    const [m] = decodeInput('r/demo/bar.Pour("a, b", 25, true)', { caller: ALICE, send: "1ugnot" });
    expect(m).toEqual({
      msg: "call",
      caller: ALICE,
      send: "1ugnot",
      pkgPath: "gno.land/r/demo/bar",
      func: "Pour",
      args: ["a, b", "25", "true"],
    });
  });

  it("reads call text without parentheses", () => {
    const [m] = decodeInput("gno.land/r/demo/bar.Served");
    expect(m).toMatchObject({ func: "Served", args: [] });
  });

  it("explains what it cannot read", () => {
    expect(() => decodeInput("")).toThrow(DecodeError);
    expect(() => decodeInput("{nope")).toThrow(/does not parse/);
    expect(() => decodeInput('{"type":"/vm.m_addpkg","value":{}}')).toThrow(/not "\/vm.m_addpkg"/);
    expect(() => decodeInput("https://onyx.testnets.gno.land/r/demo/bar")).toThrow(/names no function/);
    expect(() => decodeInput("just words")).toThrow(/Write a realm call/);
    expect(() => decodeInput('r/demo/bar.Pour("open)')).toThrow(/unclosed quote/);
  });
});

describe("helpers", () => {
  it("splits Go-ish arguments", () => {
    expect(splitArgs('"x\\"y", `raw\\n`,  -3 ')).toEqual(['x"y', "raw\\n", "-3"]);
    expect(splitArgs("")).toEqual([]);
  });

  it("normalizes realm paths", () => {
    expect(normalizePath("/r/demo/bar")).toBe("gno.land/r/demo/bar");
    expect(normalizePath("https://onyx.testnets.gno.land/r/demo/bar")).toBe("gno.land/r/demo/bar");
    expect(normalizePath("gno.land/p/nt/avl/v0")).toBe("gno.land/p/nt/avl/v0");
  });

  it("parses coins", () => {
    expect(parseCoins("1000ugnot,5foo")).toEqual([
      { amount: 1000n, denom: "ugnot" },
      { amount: 5n, denom: "foo" },
    ]);
    expect(parseCoins("")).toEqual([]);
    expect(() => parseCoins("ten ugnot")).toThrow(/not an amount/);
  });
});
