// taste(input, rpc): an async generator of findings. Every stage is announced
// as pending at once, then re-yielded when it finishes, so a UI can render a
// block per finding as soon as it exists. Independent stages run in parallel;
// a stage that throws becomes an "error" finding and the rest carry on.
import { shortAddress, shortPath } from "./address.js";
import { decodeInput, formatCoins, type Message } from "./decode.js";
import { checkDoors } from "./doors.js";
import { amount, group, list, plural, who } from "./format.js";
import { menuData, readMenu } from "./menus.js";
import { buildOrder, namedAddresses } from "./order.js";
import { goParser, type ParserOptions } from "./parse.js";
import { computePlate, spent } from "./plate.js";
import { ONYX } from "./rpc.js";
import { dryRun, gasPrice } from "./simulate.js";
import { PackageCache, sourceData } from "./source.js";
import { tracePath } from "./trace.js";
import { STAGES, type Evidence, type Finding, type FindingKind, type Level, type OrderData, type PathData, type Rpc } from "./types.js";
import { decide } from "./verdict.js";

export interface TasteOptions {
  /** gnoweb origin for source links. */
  gnoweb?: string;
  /** Tasting Room realm path, for menus a realm lists there. */
  tastingroom?: string;
  /** Caller and coins to use when the input names none. */
  caller?: string;
  send?: string;
  parser?: ParserOptions;
}

type Data<K extends FindingKind> = Extract<Finding, { kind: K }>["data"];

class Channel<T> {
  private items: T[] = [];
  private waiting?: () => void;
  private closed = false;
  push(item: T) {
    this.items.push(item);
    this.waiting?.();
  }
  close() {
    this.closed = true;
    this.waiting?.();
  }
  async *[Symbol.asyncIterator]() {
    for (;;) {
      if (this.items.length) {
        yield this.items.shift()!;
        continue;
      }
      if (this.closed) return;
      await new Promise<void>((r) => (this.waiting = r));
      this.waiting = undefined;
    }
  }
}

const PENDING: Record<FindingKind, string> = {
  order: "Reading the order",
  source: "Fetching the source",
  path: "Tracing the realms it crosses",
  dryrun: "Running it on the chain without committing",
  plate: "Reading what leaves and what arrives",
  menu: "Reading the menu",
  doors: "Checking the doors",
  notes: "Reading tasting notes",
  verdict: "Deciding",
};

export async function* taste(input: string, rpc: Rpc, opts: TasteOptions = {}): AsyncGenerator<Finding> {
  const t0 = Date.now();
  const at = () => Date.now() - t0;
  const out = new Channel<Finding>();

  const emit = <K extends FindingKind>(
    kind: K,
    f: { status: Finding["status"]; headline: string; data?: Data<K>; level?: Level; evidence?: Evidence[]; because?: string[] },
  ) => out.push({ id: kind, kind, evidence: [], ...f, at: at() } as Finding);
  const fail = (kind: FindingKind, e: unknown) =>
    emit(kind, { status: "error", headline: e instanceof Error ? e.message : String(e) });
  const skip = (kind: FindingKind, why: string) => emit(kind, { status: "skipped", headline: why });

  for (const kind of STAGES) emit(kind, { status: "pending", headline: PENDING[kind] });

  const run = (async () => {
    // 1. Order.
    let msgs: Message[];
    try {
      msgs = decodeInput(input, { caller: opts.caller, send: opts.send });
    } catch (e) {
      fail("order", e);
      for (const k of STAGES.slice(1)) skip(k, "Nothing to taste: the input could not be read.");
      return;
    }
    const parser = await goParser(opts.parser);
    const cache = new PackageCache(rpc, parser);
    let order: OrderData;
    try {
      const r = await buildOrder(msgs[0]!, cache, rpc.chainId);
      order = r.data;
      emit("order", { status: "done", level: "neutral", data: order, evidence: r.evidence, headline: orderHeadline(order, msgs.length) });
    } catch (e) {
      fail("order", e);
      for (const k of STAGES.slice(1)) skip(k, "Nothing to taste: the order could not be built.");
      return;
    }

    const missing: { kind: FindingKind; why: string }[] = [];
    const gnoweb = opts.gnoweb ?? ONYX.gnoweb;

    // 2 + 3. Source and path (calls only).
    const pathTask: Promise<PathData | undefined> = (async () => {
      if (order.msg !== "call") {
        const why = order.msg === "send" ? "A plain send runs no realm code." : "A script has no on-chain source to read.";
        skip("source", why);
        skip("path", why);
        return undefined;
      }
      const src = (async () => {
        try {
          const loc = await cache.find(order.pkgPath, order.func);
          if (!loc) throw new Error(`${order.func} is not a top-level function in ${shortPath(order.pkgPath)}.`);
          const d = sourceData(loc, gnoweb);
          const crossing = d.tagged.filter((t) => t.tags.includes("crosses realm")).length;
          const moving = d.tagged.filter((t) => t.tags.includes("moves value")).length;
          emit("source", {
            status: "done",
            level: "neutral",
            data: d,
            evidence: loc.pkg.evidence,
            headline: `${d.func} is ${plural(d.lines.length, "line")} in ${d.file}: ${count(moving, "moves", "move")} value, ${count(crossing, "crosses", "cross")} into another realm.`,
          });
        } catch (e) {
          fail("source", e);
          missing.push({ kind: "source", why: "the source could not be read." });
        }
      })();
      try {
        const { data, evidence } = await tracePath(cache, { pkgPath: order.pkgPath, func: order.func });
        const names = data.realms.map(shortPath);
        emit("path", {
          status: "done",
          level: data.untraceable.length ? "careful" : "neutral",
          data,
          evidence,
          headline:
            data.realms.length === 1
              ? `${order.func} stays inside ${names[0]}${data.untraceable.length ? `, apart from ${plural(data.untraceable.length, "call")} Taster cannot follow` : ""}.`
              : `${order.func} touches ${plural(data.realms.length, "realm")}: ${list(names)}.`,
        });
        await src;
        return data;
      } catch (e) {
        await src;
        fail("path", e);
        missing.push({ kind: "path", why: "the call path could not be traced." });
        return undefined;
      }
    })();

    // 4. Dry run.
    const dryTask = (async () => {
      if (order.msg === "run") {
        const why = "Onyx verifies signatures on MsgRun even in simulation, so a script cannot be dry-run unsigned.";
        skip("dryrun", why);
        missing.push({ kind: "dryrun", why });
        return undefined;
      }
      try {
        const g = await gasPrice(rpc);
        const { data, evidence } = await dryRun(rpc, order, g.price);
        emit("dryrun", {
          status: "done",
          level: data.ok ? "ok" : "fail",
          data,
          evidence: [g.evidence, ...evidence],
          headline: data.ok
            ? `Runs on ${order.chainId}: ${group(data.gasUsed)} gas, minimum fee ${group(data.minFee)} ugnot.`
            : `Fails on ${order.chainId}: ${data.error?.message ?? "the chain refused it"}.`,
        });
        return data;
      } catch (e) {
        fail("dryrun", e);
        missing.push({ kind: "dryrun", why: "the dry run did not complete." });
        return undefined;
      }
    })();

    const [path, dry] = await Promise.all([pathTask, dryTask]);

    // 5. Plate.
    let plate: ReturnType<typeof computePlate> | undefined;
    if (!dry) {
      skip("plate", "No dry run, so nothing to read the plate from.");
      missing.push({ kind: "plate", why: "there was no dry run to read it from." });
    } else {
      try {
        const caller = order.msg === "send" ? order.from : order.caller;
        plate = computePlate({ caller, events: dry.events, path: path ?? emptyPath(order), named: namedAddresses(order) });
        emit("plate", {
          status: "done",
          level: plate.offPath.length ? "stop" : "neutral",
          data: plate,
          evidence: [],
          because: ["dryrun", ...(path ? ["path"] : [])],
          headline: plateHeadline(plate, dry.ok),
        });
      } catch (e) {
        fail("plate", e);
      }
    }

    // 6 + 7. Menu and doors, in parallel.
    const menuTask = (async () => {
      if (order.msg !== "call") {
        skip("menu", "Only realm calls have menus.");
        return undefined;
      }
      try {
        const read = await readMenu(rpc, order.pkgPath, opts.tastingroom);
        const d = menuData(order.pkgPath, read, {
          func: order.func,
          spent: plate ? spent(plate) : [],
          called: path?.realms.slice(1) ?? [],
        });
        const broken = d.published ? d.mismatches.filter((m) => m.kind !== "UNKNOWN_DISH").length : 0;
        emit("menu", {
          status: "done",
          level: !d.published ? "neutral" : broken ? "stop" : d.dish ? "ok" : "careful",
          data: d,
          evidence: read.evidence,
          because: ["plate", "path"],
          headline: !d.published
            ? `${shortPath(order.pkgPath)} publishes no menu${d.invalid ? ` that Taster can read (${d.invalid})` : ""}.`
            : !d.dish
              ? `${shortPath(order.pkgPath)} has a menu (v${d.version}), but ${order.func} is not on it.`
              : broken
                ? `The plate breaks ${shortPath(order.pkgPath)}'s menu ${broken === 1 ? "once" : broken === 2 ? "twice" : `${broken} times`}.`
                : `The plate matches ${shortPath(order.pkgPath)}'s menu (v${d.version}).`,
        });
        return d;
      } catch (e) {
        fail("menu", e);
        missing.push({ kind: "menu", why: "the menu could not be read." });
        return undefined;
      }
    })();

    const doorsTask = (async () => {
      if (order.msg !== "call") {
        skip("doors", "Only realm calls can open spending doors.");
        return undefined;
      }
      try {
        const { data, evidence } = await checkDoors(rpc, cache, order, path ?? emptyPath(order), plate);
        const open = data.doors.filter((d) => d.open);
        const risky = open.some((d) => d.door === "origin-authorized token" || (d.excess ?? 0n) > 0n);
        emit("doors", {
          status: "done",
          level: risky ? "careful" : "neutral",
          data,
          evidence,
          because: ["order", "path", "plate"],
          headline: open.length === 0 ? "Every spending door is shut." : `${plural(open.length, "door")} open: ${list([...new Set(open.map((d) => d.door))])}.`,
        });
        return data;
      } catch (e) {
        fail("doors", e);
        missing.push({ kind: "doors", why: "the spending doors could not be checked." });
        return undefined;
      }
    })();

    skip("notes", "Tasting notes are not part of this build yet.");
    const [menu, doors] = await Promise.all([menuTask, doorsTask]);

    // 9. Verdict.
    try {
      const v = decide({ order, path, dryrun: dry, plate, menu, doors, missing });
      emit("verdict", { status: "done", level: v.data.level, data: v.data, because: v.because, headline: v.data.sentence });
    } catch (e) {
      fail("verdict", e);
    }
  })();

  run.catch((e) => fail("verdict", e)).finally(() => out.close());
  yield* out;
}

/** "1 moves", "2 move", "none move". */
function count(n: number, one: string, many: string): string {
  return n === 0 ? `none ${many}` : `${n} ${n === 1 ? one : many}`;
}

function emptyPath(order: OrderData): PathData {
  return { realms: order.msg === "call" ? [order.pkgPath] : [], edges: [], untraceable: [], maxDepth: 0 };
}

function orderHeadline(o: OrderData, count: number): string {
  const extra = count > 1 ? ` (the first of ${count} messages)` : "";
  if (o.msg === "send") return `Send ${formatCoins(o.amount)} from ${shortAddress(o.from)} to ${shortAddress(o.to)}${extra}.`;
  if (o.msg === "run") return `Run a script as ${shortAddress(o.caller)}${extra}.`;
  const as = o.standIn ? `the stand-in ${shortAddress(o.caller)}` : shortAddress(o.caller);
  const sent = o.send.length ? `attaching ${formatCoins(o.send)}` : "attaching nothing";
  return `Call ${o.func} on ${shortPath(o.pkgPath)} as ${as}, ${sent}${extra}.`;
}

function plateHeadline(p: ReturnType<typeof computePlate>, ok: boolean): string {
  if (!ok) return "Nothing moves: the dry run fails.";
  const give = p.entries.filter((e) => e.delta < 0n).map((e) => amount(e.delta, e.symbol));
  const get = p.entries.filter((e) => e.delta > 0n).map((e) => amount(e.delta, e.symbol));
  if (!give.length && !get.length) return "Nothing leaves your account and nothing arrives.";
  const o = p.offPath[0];
  const sym = o ? (p.entries.find((e) => e.asset === o.asset)?.symbol ?? shortPath(o.asset)) : "";
  const off = o ? ` ${amount(o.amount, sym)} goes to ${who(o.address, o.realm)}, outside the traced path.` : "";
  return `You give ${give.length ? list(give) : "nothing"} and get ${get.length ? list(get) : "nothing"} back.${off}`;
}
