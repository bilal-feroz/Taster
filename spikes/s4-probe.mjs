// S4: can a generated `package main` probe run as a MsgRun in simulation on Onyx?
// Usage: node s4-probe.mjs
// Two independent checks: the chain's run policy (params) and an actual
// unsigned MsgRun simulate. Nothing is signed or broadcast.
import { MsgRun } from "@gnolang/gno-js-client";
import { abciQuery, text, unsignedTx, simulateDecoded } from "./lib.mjs";

const TOKEN = "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1";
const HOLDER = "g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40";

const runSubmitters = await abciQuery("params/vm:p:run_submitters");
console.log("vm:p:run_submitters =", text(runSubmitters));

// The probe Taster would generate: snapshot, call, snapshot, print the diff.
const probe = `package main

import (
	"chain/runtime"
	tok "${TOKEN}"
)

func main() {
	me := runtime.OriginCaller()
	before := tok.BalanceOf(me)
	tok.Transfer(cross, "g1manfred47kzduec920z88wfr64ylksmdcedlf5", 1)
	after := tok.BalanceOf(me)
	println("TASTER|TAVERN|", after-before)
}
`;

const msg = {
  type_url: "/vm.m_run",
  value: MsgRun.encode({
    caller: HOLDER,
    send: "",
    max_deposit: "",
    max_send: "",
    package: { name: "main", path: "", files: [{ name: "probe.gno", body: probe }] },
  }).finish(),
};
const r = await simulateDecoded(unsignedTx([msg]));
console.log(`\nunsigned MsgRun simulate (${r.ms} ms):`);
console.log(JSON.stringify({ error: r.error ?? r.queryError, log: (r.log ?? "").split("\n").slice(0, 4).join(" | ") }, null, 2));
