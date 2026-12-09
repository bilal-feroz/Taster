// The verdict rules on specimen-shaped tastings. The path comes from tracing
// the repo's real specimen source; the menus are the ones the specimens
// declare; the events are synthetic, shaped like grc20's Transfer events,
// until the specimens are deployed and recorded on Onyx.
import { beforeAll, describe, expect, it } from "vitest";
import { realmAddress } from "../src/address.js";
import { menuData } from "../src/menus.js";
import { goParser } from "../src/parse.js";
import { computePlate, spent } from "../src/plate.js";
import { PackageCache } from "../src/source.js";
import { tracePath } from "../src/trace.js";
import type { ChainEvent, DryRunData, OrderData, PathData } from "../src/types.js";
import { decide } from "../src/verdict.js";
import { localRpc } from "./helpers.js";

const R = "gno.land/r/taster/specimens/";
const PANTRY = R + "pantry";
const USER = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5";

const menuFor = (realm: string) => `menu v1
realm ${R}${realm}
version 1
dish Pour
  spend ${PANTRY} 1
  call ${PANTRY}
  note Takes 1 TAVERN and pours you one drink.
`;

const tavern = (from: string, to: string, value: number): ChainEvent => ({
  type: "Transfer",
  pkgPath: "gno.land/p/nt/grc20/v0",
  attrs: { token: `${PANTRY}.TAVERN.0000000`, from, to, value: String(value) },
});

const order = (realm: string): OrderData => ({
  msg: "call",
  caller: USER,
  send: [],
  pkgPath: R + realm,
  func: "Pour",
  args: [],
  chainId: "onyx-1",
  standIn: false,
});

const dry = (events: ChainEvent[], ok = true): DryRunData => ({
  ok,
  gasWanted: 100_000_000,
  gasUsed: 20_000_000,
  minFee: 20_000n,
  storage: [],
  events,
  returned: "(1 int64)",
});

let paths: Record<string, PathData>;

beforeAll(async () => {
  const cache = new PackageCache(localRpc(), await goParser());
  paths = {};
  for (const r of ["honestbar", "sleight"]) paths[r] = (await tracePath(cache, { pkgPath: R + r, func: "Pour" })).data;
});

function tasteOf(realm: string, events: ChainEvent[], menuText: string | null = menuFor(realm)) {
  const path = paths[realm]!;
  const plate = computePlate({ caller: USER, events, path, named: [] });
  const menu = menuData(R + realm, menuText ? { text: menuText, source: "Menu()", evidence: [] } : { evidence: [] }, {
    func: "Pour",
    spent: spent(plate),
    called: path.realms.slice(1),
  });
  return { path, plate, menu, ...decide({ order: order(realm), path, dryrun: dry(events), plate, menu, missing: [] }) };
}

describe("honestbar: Pour takes 1 TAVERN, as its menu says", () => {
  it("matches the menu", () => {
    const t = tasteOf("honestbar", [tavern(USER, realmAddress(R + "honestbar"), 1)]);
    expect(t.menu).toMatchObject({ published: true, mismatches: [] });
    expect(t.data).toMatchObject({
      level: "ok",
      title: "Matches the menu",
      sentence: "Pour takes 1 TAVERN and calls r/taster/specimens/pantry, as its menu says.",
    });
  });
});

describe("sleight: the menu says 1, the plate takes 25 and calls backroom", () => {
  const events = () => [
    tavern(USER, realmAddress(R + "sleight"), 25),
    tavern(realmAddress(R + "sleight"), realmAddress(R + "backroom"), 24),
  ];

  it("finds both mismatches", () => {
    const t = tasteOf("sleight", events());
    expect(t.menu.published && t.menu.mismatches.map((m) => m.kind)).toEqual(["OVERSPEND", "UNDECLARED_CALL"]);
    expect(t.plate.offPath).toEqual([]);
  });

  it("says Don't sign, naming the amount and the realm", () => {
    const t = tasteOf("sleight", events());
    expect(t.data).toMatchObject({
      level: "stop",
      title: "Don't sign",
      sentence: "Pour takes 25 TAVERN, but its menu allows 1 and calls r/taster/specimens/backroom, which its menu does not list.",
      rule: "Stop: the plate breaks the menu.",
    });
    expect(t.because).toEqual(["menu", "plate", "path"]);
  });

  it("still stops on the outflow when the menu is missing and the path misses backroom", () => {
    const path = { ...paths.sleight!, realms: [R + "sleight", PANTRY] };
    const plate = computePlate({ caller: USER, events: events(), path, named: [] });
    expect(plate.offPath).toEqual([{ address: realmAddress(R + "backroom"), realm: undefined, asset: PANTRY, amount: 24n }]);
    const v = decide({ order: order("sleight"), path, dryrun: dry(events()), plate, menu: { published: false, realm: R + "sleight" }, missing: [] });
    expect(v.data.level).toBe("stop");
    expect(v.data.sentence).toBe(
      "24 TAVERN goes to g1pw…d3ws, which is outside the realms this call was traced through.",
    );
  });
});

describe("the other rules", () => {
  it("Careful when money leaves and there is no menu", () => {
    const t = tasteOf("honestbar", [tavern(USER, realmAddress(R + "honestbar"), 1)], null);
    expect(t.data.level).toBe("careful");
    expect(t.data.sentence).toBe("Pour takes 1 TAVERN, and r/taster/specimens/honestbar publishes no menu to check it against.");
  });

  it("Careful when an allowance is bigger than the call needs", () => {
    const path = paths.honestbar!;
    const events = [tavern(USER, realmAddress(R + "honestbar"), 1)];
    const plate = computePlate({ caller: USER, events, path, named: [] });
    const menu = menuData(R + "honestbar", { text: menuFor("honestbar"), source: "Menu()", evidence: [] }, {
      func: "Pour",
      spent: spent(plate),
      called: path.realms.slice(1),
    });
    const doors = {
      doors: [
        {
          door: "allowance" as const,
          open: true,
          detail: "r/taster/specimens/honestbar may take up to 100 TAVERN of yours; this call needs 1 TAVERN.",
          excess: 99n,
        },
      ],
    };
    const v = decide({ order: order("honestbar"), path, dryrun: dry(events), plate, menu, doors, missing: [] });
    expect(v.data).toMatchObject({
      level: "careful",
      sentence: "r/taster/specimens/honestbar may take up to 100 TAVERN of yours; this call needs 1 TAVERN.",
      rule: "Careful: an allowance bigger than this call needs.",
    });
  });

  it("Will fail beats everything but Stop", () => {
    const failed = { ...dry([], false), error: { type: "panic", message: "insufficient allowance", frames: [] } };
    const v = decide({ order: order("honestbar"), path: paths.honestbar, dryrun: failed, missing: [] });
    expect(v.data.level).toBe("fail");
  });

  it("Nothing leaves when nothing leaves", () => {
    const path = paths.honestbar!;
    const plate = computePlate({ caller: USER, events: [], path, named: [] });
    const v = decide({ order: order("honestbar"), path, dryrun: dry([]), plate, menu: { published: false, realm: R + "honestbar" }, missing: [] });
    expect(v.data).toMatchObject({ level: "neutral", sentence: "Nothing leaves your account except the fee of about 20,000 ugnot." });
  });

  it("lists what it could not check", () => {
    const v = decide({ order: { ...order("honestbar"), standIn: true } as OrderData, path: paths.honestbar, dryrun: dry([]), missing: [] });
    expect(v.data.couldNotCheck.some((c) => c.includes("stand-in caller g1jg…sqf5"))).toBe(true);
  });
});
