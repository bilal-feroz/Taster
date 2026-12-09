// S6: is "taster" already used by another BUIDL in the hackathon?
// Usage: node s6-name-check.mjs
// The DoraHacks API sits behind a human-verification wall for scripts; when it
// answers with HTML this script says so instead of guessing.
const URL = "https://dorahacks.io/api/v1/hub/hackathons/2470/buidls?page=1&page_size=100";
const NAMES = ["taster", "foretaste", "first sip"];

const res = await fetch(URL, { headers: { accept: "application/json" } });
const body = await res.text();
if (!body.trim().startsWith("{")) {
  console.log(`BLOCKED: ${URL} returned HTML (${res.status}), likely a human-verification page.`);
  console.log("Check the BUIDL gallery by hand for:", NAMES.join(", "));
  process.exit(2);
}
const json = JSON.parse(body);
const titles = (json.results ?? json.data ?? []).map((b) => (b.name ?? b.title ?? "").toLowerCase());
for (const n of NAMES) console.log(`${n.padEnd(10)} ${titles.some((t) => t.includes(n)) ? "TAKEN" : "free"}`);
