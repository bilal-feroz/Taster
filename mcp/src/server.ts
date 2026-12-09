// MCP tools for agents: taste a transaction before signing it, and read a
// realm's menu. The RPC client is passed in, so tests run on fixtures.
import { McpServer } from "@modelcontextprotocol/sdk/server/mcp.js";
import { jsonReplacer, parseMenu, readMenu, STAGES, taste, type Finding, type Rpc } from "@taster/engine";
import { z } from "zod";

export interface ServerOptions {
  tastingroom?: string;
  gnoweb?: string;
}

const LEVELS = ["stop", "fail", "careful", "ok", "neutral"] as const;

const tasteOutput = {
  level: z.enum(LEVELS).describe("stop = do not sign; fail = will fail; careful; ok = matches the menu; neutral = nothing leaves"),
  title: z.string(),
  verdict: z.string().describe("One plain sentence that decides it"),
  rule: z.string(),
  couldNotCheck: z.array(z.string()),
  findings: z.array(
    z.object({
      kind: z.enum(STAGES as unknown as [string, ...string[]]),
      status: z.enum(["pending", "done", "skipped", "error"]),
      level: z.enum(LEVELS).optional(),
      headline: z.string(),
      data: z.unknown().optional(),
      proof: z.array(z.object({ rpc: z.string(), params: z.record(z.string(), z.unknown()) })),
    }),
  ),
};

const menuOutput = {
  realm: z.string(),
  published: z.boolean(),
  source: z.enum(["Menu()", "tastingroom"]).optional(),
  version: z.string().optional(),
  text: z.string().optional(),
  dishes: z
    .array(
      z.object({
        func: z.string(),
        maxSpend: z.array(z.object({ asset: z.string(), max: z.string() })),
        calls: z.array(z.string()),
        note: z.string(),
      }),
    )
    .optional(),
  error: z.string().optional(),
};

/** Runs a whole tasting and keeps the last state of every finding. */
export async function tasteToEnd(input: string, rpc: Rpc, opts: ServerOptions & { caller?: string; send?: string } = {}) {
  const last = new Map<Finding["kind"], Finding>();
  for await (const f of taste(input, rpc, opts)) last.set(f.kind, f);
  return STAGES.map((k) => last.get(k)).filter((f): f is Finding => !!f);
}

export function createServer(rpc: Rpc, opts: ServerOptions = {}): McpServer {
  const server = new McpServer({ name: "taster", version: "0.1.0" });

  server.registerTool(
    "taste_transaction",
    {
      title: "Taste a Gno transaction",
      description:
        "Before signing a Gno transaction, run it through Taster. Accepts a realm call like " +
        'gno.land/r/demo/bar.Pour(1), a gnoweb $help link, or the transaction JSON (Adena message or gnokey). ' +
        "Taster reads the realm's on-chain source, traces the realms it crosses, dry-runs it on " +
        `${rpc.chainId} without committing, and compares what leaves the caller's account with the realm's menu. ` +
        'Do not sign when level is "stop" or "fail".',
      inputSchema: {
        input: z.string().min(1).max(16384).describe("The transaction, gnoweb link or realm call"),
        caller: z.string().optional().describe("The g1 address that will sign; without it a public stand-in address is used"),
        send: z.string().optional().describe("Coins attached to the call, e.g. 1000ugnot"),
      },
      outputSchema: tasteOutput,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ input, caller, send }) => {
      const findings = await tasteToEnd(input, rpc, { ...opts, caller, send });
      const v = findings.find((f) => f.kind === "verdict");
      const vd = v?.kind === "verdict" ? v.data : undefined;
      const out = {
        level: vd?.level ?? "fail",
        title: vd?.title ?? "Could not taste",
        verdict: vd?.sentence ?? v?.headline ?? findings.find((f) => f.status === "error")?.headline ?? "The tasting did not finish.",
        rule: vd?.rule ?? "No verdict: a stage failed before one could be reached.",
        couldNotCheck: vd?.couldNotCheck ?? [],
        findings: findings.map((f) => ({
          kind: f.kind,
          status: f.status,
          ...(f.level ? { level: f.level } : {}),
          headline: f.headline,
          ...(f.data !== undefined && f.kind !== "source" ? { data: JSON.parse(JSON.stringify(f.data, jsonReplacer)) as unknown } : {}),
          proof: f.evidence.map((e) => ({ rpc: e.rpc, params: { path: e.params.path, data: e.params.data } })),
        })),
      };
      const text = [`${out.title}. ${out.verdict}`, "", ...findings.map((f) => `${f.kind}: ${f.headline}`)].join("\n");
      return { content: [{ type: "text", text }], structuredContent: out };
    },
  );

  server.registerTool(
    "read_menu",
    {
      title: "Read a realm's menu",
      description:
        "Reads the menu a Gno realm publishes (its Menu() function or its Tasting Room listing): the most each " +
        "function may take from the caller and which realms it may call.",
      inputSchema: { realm: z.string().regex(/^gno\.land\/r\//).describe("Realm path, e.g. gno.land/r/demo/bar") },
      outputSchema: menuOutput,
      annotations: { readOnlyHint: true, openWorldHint: true },
    },
    async ({ realm }) => {
      const read = await readMenu(rpc, realm, opts.tastingroom);
      let out: z.infer<z.ZodObject<typeof menuOutput>> = { realm, published: false };
      if (read.text) {
        try {
          const m = parseMenu(read.text);
          out = {
            realm,
            published: true,
            source: read.source,
            version: m.version,
            text: read.text,
            dishes: m.dishes.map((d) => ({
              func: d.func,
              maxSpend: d.maxSpend.map((l) => ({ asset: l.asset, max: l.max.toString() })),
              calls: d.calls,
              note: d.note,
            })),
          };
        } catch (e) {
          out = { realm, published: false, text: read.text, error: e instanceof Error ? e.message : String(e) };
        }
      }
      const text = out.published ? read.text! : `${realm} publishes no menu${out.error ? ` that parses (${out.error})` : ""}.`;
      return { content: [{ type: "text", text }], structuredContent: out };
    },
  );

  return server;
}
