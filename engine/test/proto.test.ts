import { describe, expect, it } from "vitest";
import { hex } from "@scure/base";
import { decodeDeliverTx, msgCall, msgSend, unsignedTx } from "../src/proto.js";
import { realmAddress, shortAddress, shortPath, isAddress } from "../src/address.js";

// Golden bytes produced by the official encoders (@gnolang/gno-js-client 4.1.0,
// @gnolang/tm2-js-client 4.0.0) for the same inputs.
const GOLDEN_CALL =
  "0a8c010a0a2f766d2e6d5f63616c6c127e0a28673135786b3770327533713665706a71356b66796577326c6b75356570616b666e617437666a343012063175676e6f742211676e6f2e6c616e642f722f64656d6f2f782a085472616e73666572322867316d616e6672656434376b7a647565633932307a38387766723634796c6b736d646365646c66353200320131121108808ece1c120a333030303075676e6f741a00";
const GOLDEN_SEND =
  "0a6d0a0d2f62616e6b2e4d736753656e64125c0a28673135786b3770327533713665706a71356b66796577326c6b75356570616b666e617437666a3430122867316d616e6672656434376b7a647565633932307a38387766723634796c6b736d646365646c66351a063775676e6f74121108808ece1c120a333030303075676e6f741a00";

const A = "g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40";
const B = "g1manfred47kzduec920z88wfr64ylksmdcedlf5";

describe("proto encoder", () => {
  it("matches the official MsgCall encoding, empty args included", () => {
    const m = msgCall({ caller: A, send: "1ugnot", pkgPath: "gno.land/r/demo/x", func: "Transfer", args: [B, "", "1"] });
    expect(hex.encode(unsignedTx([m], 30_000_000n, "30000ugnot"))).toBe(GOLDEN_CALL);
  });

  it("matches the official MsgSend encoding", () => {
    const m = msgSend({ from: A, to: B, amount: "7ugnot" });
    expect(hex.encode(unsignedTx([m], 30_000_000n, "30000ugnot"))).toBe(GOLDEN_SEND);
  });
});

describe("proto decoder", () => {
  it("decodes a recorded Onyx simulate result", () => {
    // .app/simulate Value for a GRC20 Transfer on onyx-1 (spikes/s3-simulate.mjs).
    const value =
      "CosDEgIKChr1AQoJL3RtLkV2ZW50EucBCghUcmFuc2ZlchJVCgV0b2tlbhJMZ25vLmxhbmQvci9nMTV4azdwMnUzcTZlcGpxNWtmeWV3MmxrdTVlcGFrZm5hdDdmajQwL3RhdmVybi92MS5UQVZFUk4uMDAwMDAwMBIwCgRmcm9tEihnMTV4azdwMnUzcTZlcGpxNWtmeWV3MmxrdTVlcGFrZm5hdDdmajQwEi4KAnRvEihnMW1hbmZyZWQ0N2t6ZHVlYzkyMHo4OHdmcjY0eWxrc21kY2VkbGY1EgoKBXZhbHVlEgExGhZnbm8ubGFuZC9wL250L2dyYzIwL3YwGmoKFy90bS5TdG9yYWdlRGVwb3NpdEV2ZW50Ek8IliASCzIwNTkwMHVnbm90Gj1nbm8ubGFuZC9yL2cxNXhrN3AydTNxNmVwanE1a2Z5ZXcybGt1NWVwYWtmbmF0N2ZqNDAvdGF2ZXJuL3YxIiFtc2c6MCxzdWNjZXNzOnRydWUsbG9nOixldmVudHM6W10QgNrECRiM4LcH";
    const r = decodeDeliverTx(Uint8Array.from(Buffer.from(value, "base64")));
    expect(r.error).toBeNull();
    expect(r.gasUsed).toBe(15593484);
    expect(r.events).toEqual([
      {
        type: "Transfer",
        pkgPath: "gno.land/p/nt/grc20/v0",
        attrs: {
          token: "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1.TAVERN.0000000",
          from: A,
          to: B,
          value: "1",
        },
      },
    ]);
    expect(r.storage).toEqual([
      { kind: "deposit", bytes: 4118, fee: "205900ugnot", pkgPath: "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1" },
    ]);
  });
});

describe("addresses", () => {
  it("derives realm addresses like gno.land", () => {
    // Reference values printed by chain.PackageAddress under `gno run` (v1.8.1).
    expect(realmAddress("gno.land/r/demo/defi/foo20")).toBe("g19e0wtdkmfs4zyq6h9uy326anntu59dxxfcjfqw");
    expect(realmAddress("gno.land/r/taster/specimens/backroom")).toBe("g1pwt4lvk2vkfk45twlc8wk7r6r522w66u4fd3ws");
    expect(isAddress(realmAddress("gno.land/r/x/y"))).toBe(true);
    expect(isAddress("g1notanaddress")).toBe(false);
  });

  it("shortens for display", () => {
    expect(shortAddress(A)).toBe("g15x…fj40");
    expect(shortPath(`gno.land/r/${A}/specimens/sleight`)).toBe("r/…/specimens/sleight");
    expect(shortPath("gno.land/r/nt/grc20reg/v0")).toBe("r/nt/grc20reg/v0");
  });
});
