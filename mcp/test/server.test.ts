// A real MCP client talks to the server over an in-memory transport; the
// server replays answers recorded on onyx-1, so this runs offline.
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { fixtureRpc, type FixtureFile } from "@taster/engine";
import { describe, expect, it } from "vitest";
import { createServer } from "../src/server.js";

const TAVERN = "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1";
const HOLDER = "g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40";
const STRANGER = "g1manfred47kzduec920z88wfr64ylksmdcedlf5";

const fixture = (name: string) =>
  JSON.parse(readFileSync(fileURLToPath(new URL(`../../engine/test/fixtures/${name}.json`, import.meta.url)), "utf8")) as FixtureFile;

async function connect(name: string) {
  const server = createServer(fixtureRpc(fixture(name)));
  const [a, b] = InMemoryTransport.createLinkedPair();
  const client = new Client({ name: "test", version: "0" });
  await Promise.all([server.connect(a), client.connect(b)]);
  return client;
}

describe("taster MCP server", () => {
  it("lists both tools as read-only", async () => {
    const client = await connect("onyx-tavern-transfer");
    const { tools } = await client.listTools();
    expect(tools.map((t) => t.name).sort()).toEqual(["read_menu", "taste_transaction"]);
    expect(tools.every((t) => t.annotations?.readOnlyHint)).toBe(true);
  });

  it("taste_transaction returns the verdict and every finding", async () => {
    const client = await connect("onyx-tavern-transfer");
    const r = await client.callTool({
      name: "taste_transaction",
      arguments: { input: `${TAVERN}.Transfer("${STRANGER}", 1)`, caller: HOLDER },
    });
    const out = r.structuredContent as { level: string; verdict: string; findings: { kind: string; proof: unknown[] }[] };
    expect(out.level).toBe("careful");
    expect(out.verdict).toBe("Transfer takes 1 TAVERN, and r/…/tavern/v1 publishes no menu to check it against.");
    expect(out.findings.map((f) => f.kind)).toEqual(["order", "source", "path", "dryrun", "plate", "menu", "doors", "notes", "verdict"]);
    expect(out.findings.find((f) => f.kind === "dryrun")!.proof).toHaveLength(2);
    expect((r.content as { text: string }[])[0]!.text).toMatch(/^Careful\./);
  });

  it("says fail for a call that panics", async () => {
    const client = await connect("onyx-failing-transferfrom");
    const r = await client.callTool({
      name: "taste_transaction",
      arguments: { input: `${TAVERN}.TransferFrom("${HOLDER}", "${STRANGER}", 5)`, caller: STRANGER },
    });
    expect((r.structuredContent as { level: string }).level).toBe("fail");
  });

  it("tells an agent not to sign the deployed sleight specimen", async () => {
    const NS = "g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k";
    const client = await connect("onyx-sleight-pour");
    const r = await client.callTool({
      name: "taste_transaction",
      arguments: { input: `gno.land/r/${NS}/specimens/sleight.Pour()`, caller: NS },
    });
    expect(r.structuredContent).toMatchObject({ level: "stop", title: "Don't sign" });
    expect((r.content as { text: string }[])[0]!.text).toMatch(/^Don't sign\. Pour takes 25 TAVERN, but its menu allows 1/);
  });

  it("read_menu reports a realm without a menu", async () => {
    const client = await connect("onyx-tavern-transfer");
    const r = await client.callTool({ name: "read_menu", arguments: { realm: TAVERN } });
    expect(r.structuredContent).toEqual({ realm: TAVERN, published: false });
  });
});
