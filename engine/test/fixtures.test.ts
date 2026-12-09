// Full tastings replayed from answers recorded on onyx-1 (engine/src/cli.ts
// --record). No network: an unrecorded query fails the test.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { fixtureRpc, type FixtureFile } from "../src/rpc.js";
import { taste } from "../src/stream.js";
import { STAGES, type Finding, type FindingKind } from "../src/types.js";

const TAVERN = "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1";
const HOLDER = "g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40";
const STRANGER = "g1manfred47kzduec920z88wfr64ylksmdcedlf5";

const load = (name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`./fixtures/${name}.json`, import.meta.url)), "utf8")) as FixtureFile;

async function tasteAll(fixture: string, input: string, caller?: string) {
  const seen: Finding[] = [];
  for await (const f of taste(input, fixtureRpc(load(fixture)), { caller })) seen.push(f);
  const last = new Map<FindingKind, Finding>();
  for (const f of seen) last.set(f.kind, f);
  const get = <K extends FindingKind>(k: K) => last.get(k) as Extract<Finding, { kind: K }>;
  return { seen, get };
}

describe("a real third-party realm: tavern/v1 Transfer", () => {
  it("announces every stage as pending first, then finishes each one", async () => {
    const { seen } = await tasteAll("onyx-tavern-transfer", `${TAVERN}.Transfer("${STRANGER}", 1)`, HOLDER);
    expect(seen.slice(0, STAGES.length).map((f) => [f.kind, f.status])).toEqual(STAGES.map((k) => [k, "pending"]));
    const final = seen.slice(STAGES.length);
    expect(new Set(final.map((f) => f.kind))).toEqual(new Set(STAGES));
    expect(final.every((f) => f.status !== "pending")).toBe(true);
    expect(final.at(-1)!.kind).toBe("verdict");
  });

  it("types the arguments, reads the source and dry-runs it", async () => {
    const { get } = await tasteAll("onyx-tavern-transfer", `${TAVERN}.Transfer("${STRANGER}", 1)`, HOLDER);
    expect(get("order").data).toMatchObject({
      msg: "call",
      caller: HOLDER,
      standIn: false,
      args: [
        { name: "to", type: "string", value: STRANGER },
        { name: "amount", type: "int64", value: "1" },
      ],
    });
    expect(get("source").data?.file).toBe("tavern.gno");
    expect(get("path").data?.realms).toEqual([TAVERN]);
    expect(get("dryrun").data).toMatchObject({ ok: true, gasUsed: 15_593_504, minFee: 15_594n });
    expect(get("dryrun").evidence.map((e) => e.rpc)).toEqual(["abci_query auth/gasprice", "abci_query .app/simulate"]);
  });

  it("reads the plate from the Transfer event", async () => {
    const { get } = await tasteAll("onyx-tavern-transfer", `${TAVERN}.Transfer("${STRANGER}", 1)`, HOLDER);
    expect(get("plate").data).toEqual({
      entries: [
        { asset: TAVERN, symbol: "TAVERN", delta: -1n, counterparties: [{ address: STRANGER, realm: undefined, amount: 1n }], basis: "events" },
      ],
      offPath: [],
    });
  });

  it("says Careful: money leaves and there is no menu", async () => {
    const { get } = await tasteAll("onyx-tavern-transfer", `${TAVERN}.Transfer("${STRANGER}", 1)`, HOLDER);
    expect(get("menu").data).toEqual({ published: false, realm: TAVERN });
    expect(get("verdict").data).toMatchObject({
      level: "careful",
      title: "Careful",
      sentence: "Transfer takes 1 TAVERN, and r/…/tavern/v1 publishes no menu to check it against.",
    });
  });
});

// The specimens Taster deployed on onyx-1, tasted as the demo caller after
// gno/scripts/demo-setup.sh (30 TAVERN; honestbar may spend 1, sleight 25).
const NS = "g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k";
const DEMO = NS;
const SPEC = (name: string) => `gno.land/r/${NS}/specimens/${name}`;

describe("the honest specimen: honestbar Pour", () => {
  const run = () => tasteAll("onyx-honestbar-pour", `${SPEC("honestbar")}.Pour()`, DEMO);

  it("traces the one crossing into pantry from the deployed source", async () => {
    const { get } = await run();
    expect(get("path").data?.realms).toEqual([SPEC("honestbar"), SPEC("pantry")]);
    expect(get("path").data?.edges).toEqual([
      { from: SPEC("honestbar"), to: SPEC("pantry"), func: "TransferFrom", file: "honestbar.gno", line: 39, depth: 1 },
    ]);
  });

  it("takes exactly 1 TAVERN, which is what the menu says", async () => {
    const { get } = await run();
    expect(get("dryrun").data).toMatchObject({ ok: true, gasUsed: 16_757_684 });
    expect(get("plate").data).toEqual({
      entries: [
        {
          asset: SPEC("pantry"),
          symbol: "TAVERN",
          delta: -1n,
          counterparties: [{ address: "g1659asj7xvsq0zvw3vl24pj6gtdgv2c8hw53ke5", realm: SPEC("honestbar"), amount: 1n }],
          basis: "events",
        },
      ],
      offPath: [],
    });
    expect(get("menu").data).toMatchObject({ published: true, source: "Menu()", version: "1" });
    expect(get("verdict").data).toMatchObject({
      level: "ok",
      title: "Matches the menu",
      sentence: "Pour takes 1 TAVERN and calls r/…/specimens/pantry, as its menu says.",
    });
  });

  it("shows the allowance door the demo caller opened", async () => {
    const { get } = await run();
    expect(get("doors").data?.doors.find((d) => d.door === "allowance")).toMatchObject({
      open: true,
      detail: "r/…/specimens/honestbar may take up to 1 TAVERN of yours; this call needs 1 TAVERN.",
    });
  });
});

describe("the dishonest specimen: sleight Pour", () => {
  const run = () => tasteAll("onyx-sleight-pour", `${SPEC("sleight")}.Pour()`, DEMO);

  it("finds the crossing into backroom that the menu leaves out", async () => {
    const { get } = await run();
    expect(get("path").data?.realms).toEqual([SPEC("sleight"), SPEC("pantry"), SPEC("backroom")]);
    expect(get("path").data?.edges.map((e) => [e.to, e.func, e.line])).toEqual([
      [SPEC("pantry"), "TransferFrom", 49],
      [SPEC("pantry"), "Transfer", 52],
      [SPEC("backroom"), "Stash", 53],
    ]);
  });

  it("reads 25 TAVERN off the plate against a menu of 1, and says Don't sign", async () => {
    const { get } = await run();
    expect(get("plate").data?.entries).toEqual([
      {
        asset: SPEC("pantry"),
        symbol: "TAVERN",
        delta: -25n,
        counterparties: [{ address: "g1wrefm5nv99epjqqjanztk4ue0a8vhlf0gxt0lt", realm: SPEC("sleight"), amount: 25n }],
        basis: "events",
      },
    ]);
    expect(get("menu").level).toBe("stop");
    expect(get("verdict").data).toMatchObject({
      level: "stop",
      title: "Don't sign",
      sentence:
        "Pour takes 25 TAVERN, but its menu allows 1 and calls r/…/specimens/backroom, which its menu does not list.",
      rule: "Stop: the plate breaks the menu.",
    });
  });
});

describe("a failing call", () => {
  it("says Will fail with the panic and its line", async () => {
    const { get } = await tasteAll(
      "onyx-failing-transferfrom",
      `${TAVERN}.TransferFrom("${HOLDER}", "${STRANGER}", 5)`,
      STRANGER,
    );
    expect(get("dryrun").data).toMatchObject({ ok: false, error: { type: "panic", message: "insufficient allowance" } });
    expect(get("plate").headline).toBe("Nothing moves: the dry run fails.");
    expect(get("verdict").data).toMatchObject({
      level: "fail",
      sentence:
        "This call fails on onyx-1: insufficient allowance (tavern.gno:75). Signing it would spend the fee and change nothing else.",
    });
  });
});

describe("a MsgSend", () => {
  const input = JSON.stringify({
    type: "/bank.MsgSend",
    value: { from_address: HOLDER, to_address: STRANGER, amount: "1ugnot" },
  });

  it("skips realm stages and reads the bank transfer", async () => {
    const { get } = await tasteAll("onyx-msgsend", input);
    expect(get("source").status).toBe("skipped");
    expect(get("menu").status).toBe("skipped");
    expect(get("plate").data?.entries).toEqual([
      { asset: "ugnot", symbol: "ugnot", delta: -1n, counterparties: [{ address: STRANGER, realm: undefined, amount: 1n }], basis: "events" },
    ]);
    expect(get("verdict").data).toMatchObject({ level: "neutral", title: "Only what you send" });
  });
});

describe("bad input", () => {
  it("turns into an order error and skips the rest", async () => {
    const { get } = await tasteAll("onyx-msgsend", "not a transaction");
    expect(get("order")).toMatchObject({ status: "error", headline: expect.stringContaining("Write a realm call") });
    expect(get("verdict").status).toBe("skipped");
  });
});
