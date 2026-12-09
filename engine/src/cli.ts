#!/usr/bin/env node
// taster taste <input> [--caller g1…] [--send 1000ugnot] [--rpc URL] [--chain-id ID]
//                      [--tastingroom PATH] [--json] [--record FILE]
import { writeFileSync } from "node:fs";
import { curlFor, httpRpc, jsonReplacer, ONYX, recordingRpc, taste, type Finding } from "./index.js";

const USAGE = `usage: taster taste <input> [options]

  <input>               a transaction JSON, a gnoweb $help link, or a call
                        like gno.land/r/demo/bar.Pour(1)
  --caller g1…          caller to taste as (default: a stand-in address)
  --send 1000ugnot      coins to attach when the input names none
  --rpc URL             RPC endpoint (default ${ONYX.remote})
  --chain-id ID         chain id (default ${ONYX.chainId})
  --tastingroom PATH    Tasting Room realm, for menus listed there (default on onyx-1: Taster's own)
  --json                print one JSON finding per line
  --proof               print the curl behind each finding
  --record FILE         save every RPC answer as a fixture file
`;

const MARK: Record<string, string> = { stop: "■ STOP", fail: "■ FAIL", careful: "▲ CAREFUL", ok: "● OK", neutral: "○" };

function parseArgs(argv: string[]) {
  const flags: Record<string, string | true> = {};
  const rest: string[] = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]!;
    if (!a.startsWith("--")) rest.push(a);
    else if (["json", "proof", "help"].includes(a.slice(2))) flags[a.slice(2)] = true;
    else flags[a.slice(2)] = argv[++i] ?? "";
  }
  return { flags, rest };
}

async function main() {
  const { flags, rest } = parseArgs(process.argv.slice(2));
  if (flags.help || rest[0] !== "taste" || rest.length < 2) {
    process.stdout.write(USAGE);
    process.exit(flags.help ? 0 : 2);
  }
  const chainId = String(flags["chain-id"] ?? ONYX.chainId);
  const live = httpRpc(String(flags.rpc ?? ONYX.remote), chainId);
  const recorder = flags.record ? recordingRpc(live) : undefined;
  const rpc = recorder ?? live;
  const str = (k: string) => (typeof flags[k] === "string" ? (flags[k] as string) : undefined);

  let verdict: Finding | undefined;
  for await (const f of taste(rest.slice(1).join(" "), rpc, {
    caller: str("caller"),
    send: str("send"),
    tastingroom: str("tastingroom") ?? (chainId === ONYX.chainId ? ONYX.tastingroom : undefined),
  })) {
    if (flags.json) {
      process.stdout.write(JSON.stringify(f, jsonReplacer) + "\n");
    } else if (f.status !== "pending") {
      const mark = f.status === "done" ? (MARK[f.level ?? "neutral"] ?? "○") : f.status === "error" ? "✗ ERROR" : "– skipped";
      process.stdout.write(`${f.kind.padEnd(8)} ${mark.padEnd(10)} ${f.at.toString().padStart(5)} ms  ${f.headline}\n`);
      if (flags.proof) for (const ev of f.evidence) process.stdout.write(`         ${curlFor(rpc.remote, ev)}\n`);
    }
    if (f.kind === "verdict" && f.status !== "pending") verdict = f;
  }
  if (recorder) {
    const file = recorder.dump();
    writeFileSync(String(flags.record), JSON.stringify(file, null, 1) + "\n");
    process.stderr.write(`recorded ${file.entries.length} answers to ${flags.record}\n`);
  }
  if (!flags.json && verdict?.kind === "verdict" && verdict.data) {
    process.stdout.write(`\n${verdict.data.title}. ${verdict.data.sentence}\n`);
    for (const c of verdict.data.couldNotCheck) process.stdout.write(`  not checked: ${c}\n`);
  }
  process.exit(verdict?.level === "stop" ? 3 : verdict?.level === "fail" ? 4 : 0);
}

main().catch((e) => {
  process.stderr.write(`${e instanceof Error ? e.message : String(e)}\n`);
  process.exit(1);
});
