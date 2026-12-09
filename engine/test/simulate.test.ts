import { describe, expect, it } from "vitest";
import { feeFor, orderMessage, parseVmError } from "../src/simulate.js";
import type { OrderData } from "../src/types.js";

// Recorded from onyx-1 on 9 Dec 2026: an unsigned TransferFrom without an allowance.
const PANIC_LOG = `msg:0,success:false,log:--= Error =--
Data: errors.FmtError{format:"insufficient allowance", args:[]interface {}(nil)}
Msg Traces:
    0  /gnoroot/tm2/pkg/errors/errors.go:103 - VM panic: insufficient allowance
Stacktrace:
panic: insufficient allowance
checkErr at gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1/tavern.gno:75
TransferFrom at gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1/tavern.gno:51


Stack Trace:
    0  /gnoroot/tm2/pkg/errors/errors.go:88
... 29 more lines elided,events:[]`;

describe("parseVmError", () => {
  it("reads the panic text and Gno frames", () => {
    const e = parseVmError("/abci.StringError", PANIC_LOG);
    expect(e.type).toBe("panic");
    expect(e.message).toBe("insufficient allowance");
    expect(e.frames).toEqual([
      { func: "checkErr", file: "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1/tavern.gno", line: 75 },
      { func: "TransferFrom", file: "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1/tavern.gno", line: 51 },
    ]);
  });

  it("falls back to the message trace for non-panic errors", () => {
    // Recorded from onyx-1: 1ugnot attached to a function that never reads it.
    const log = `msg:0,success:false,log:--= Error =--
Data: vm.UnobservedSendError{abciError:vm.abciError{}}
Msg Traces:
    0  /gnoroot/gno.land/pkg/sdk/vm/errors.go:121 - 1ugnot sent to gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1.Faucet, which never read the send-envelope
Stack Trace:
    0  /gnoroot/tm2/pkg/errors/errors.go:93
... 19 more lines elided,events:[]`;
    expect(parseVmError("/vm.UnobservedSendError", log)).toEqual({
      type: "/vm.UnobservedSendError",
      message:
        "1ugnot sent to gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1.Faucet, which never read the send-envelope",
      frames: [],
    });
  });
});

describe("feeFor", () => {
  const price = { gas: 1000n, price: { denom: "ugnot", amount: 1n } };
  it("rounds up to the chain's price", () => {
    expect(feeFor(15_593_484n, price)).toEqual({ denom: "ugnot", amount: 15_594n });
    expect(feeFor(1000n, price).amount).toBe(1n);
    expect(feeFor(0n, price).amount).toBe(0n);
  });
});

describe("orderMessage", () => {
  it("encodes a call with its typed arguments in order", () => {
    const order: OrderData = {
      msg: "call",
      caller: "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5",
      send: [{ denom: "ugnot", amount: 5n }],
      pkgPath: "gno.land/r/demo/bar",
      func: "Pour",
      args: [
        { name: "to", type: "address", value: "g1x" },
        { name: "n", type: "int64", value: "2" },
      ],
      chainId: "onyx-1",
      standIn: false,
    };
    const m = orderMessage(order);
    expect(m.typeUrl).toBe("/vm.m_call");
    const text = new TextDecoder().decode(m.value);
    expect(text).toContain("5ugnot");
    expect(text.indexOf("g1x")).toBeLessThan(text.lastIndexOf("2"));
  });

  it("refuses MsgRun, which Onyx will not simulate unsigned", () => {
    expect(() => orderMessage({ msg: "run", caller: "g1x", chainId: "onyx-1", files: [] })).toThrow(/verifies signatures/);
  });
});
