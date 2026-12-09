// S2: read a realm's source and typed signatures straight from the chain.
// Usage: node s2-read-source.mjs [pkgpath]
import { abciQuery, text } from "./lib.mjs";

const pkg = process.argv[2] ?? "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1";

const list = await abciQuery("vm/qfile", pkg);
console.log(`vm/qfile ${pkg}  (${list.ms} ms)`);
if (!list.ok) { console.log("error:", list.error); process.exit(1); }
const files = text(list).split("\n").filter(Boolean);
console.log(files.map((f) => "  " + f).join("\n"));

const first = files.find((f) => f.endsWith(".gno") && !f.endsWith("_test.gno"));
const file = await abciQuery("vm/qfile", `${pkg}/${first}`);
const src = text(file);
console.log(`\nvm/qfile ${pkg}/${first}  (${file.ms} ms, ${src.split("\n").length} lines)`);
console.log(src.split("\n").slice(0, 12).map((l, i) => `${String(i + 1).padStart(3)}  ${l}`).join("\n"));

const funcs = await abciQuery("vm/qfuncs", pkg);
console.log(`\nvm/qfuncs ${pkg}  (${funcs.ms} ms)`);
for (const f of JSON.parse(text(funcs))) {
  const params = (f.Params ?? []).map((p) => `${p.Name} ${p.Type.startsWith("interface {.seal") ? "realm" : p.Type}`);
  console.log(`  ${f.FuncName}(${params.join(", ")})`);
}
