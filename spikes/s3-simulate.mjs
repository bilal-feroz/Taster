// S3: simulate real calls on Onyx without a signature.
// Usage: node s3-simulate.mjs
import { msgCall, msgSend, unsignedTx, simulateDecoded } from "./lib.mjs";

// A third-party GRC20 on Onyx (listed in r/nt/grc20reg/v0) whose deployer
// holds a balance. Nothing here is signed or broadcast.
const TOKEN = "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1";
const HOLDER = "g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40";
const STRANGER = "g1manfred47kzduec920z88wfr64ylksmdcedlf5";
const EMPTY = "g1jg8mtutu9khhfwc4nxmuhcpftf0pajdhfvsqf5"; // test1 dev address, no TAVERN here

const cases = [
  ["grc20 transfer (holder → stranger, 1)", msgCall({ caller: HOLDER, pkgPath: TOKEN, func: "Transfer", args: [STRANGER, "1"] })],
  ["grc20 transfer that must fail (no balance)", msgCall({ caller: EMPTY, pkgPath: TOKEN, func: "Transfer", args: [STRANGER, "5"] })],
  ["call that attaches GNOT (send 1ugnot to Faucet)", msgCall({ caller: HOLDER, send: "1ugnot", pkgPath: TOKEN, func: "Faucet" })],
  ["bank MsgSend 1ugnot", msgSend({ from: HOLDER, to: STRANGER, amount: "1ugnot" })],
];

for (const [name, msg] of cases) {
  const r = await simulateDecoded(unsignedTx([msg]));
  console.log(`\n## ${name}  (${r.ms} ms)`);
  console.log(JSON.stringify({ ...r, log: r.log?.slice(0, 600) }, null, 2));
}
