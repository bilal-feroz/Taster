// S7: parse Gno v1.8.1 source (cur realm, cross(cur)) with web-tree-sitter and
// the stock Go grammar. Finds a function, its body lines and every call in it.
// Usage: node s7-parse.mjs [pkgpath] [func]
import { createRequire } from "node:module";
import { Parser, Language } from "web-tree-sitter";
import { abciQuery, text } from "./lib.mjs";

const require = createRequire(import.meta.url);
const pkg = process.argv[2] ?? "gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1";
const fn = process.argv[3] ?? "Transfer";

await Parser.init();
const Go = await Language.load(require.resolve("tree-sitter-go/tree-sitter-go.wasm"));
const parser = new Parser();
parser.setLanguage(Go);

const files = text(await abciQuery("vm/qfile", pkg)).split("\n").filter((f) => f.endsWith(".gno") && !f.endsWith("_test.gno"));
for (const f of files) {
  const src = text(await abciQuery("vm/qfile", `${pkg}/${f}`));
  const t0 = performance.now();
  const tree = parser.parse(src);
  const ms = (performance.now() - t0).toFixed(1);
  console.log(`${f}: parsed in ${ms} ms, hasError=${tree.rootNode.hasError}`);

  // imports: local name -> path
  const imports = {};
  for (const spec of tree.rootNode.descendantsOfType("import_spec")) {
    const path = spec.childForFieldName("path").text.slice(1, -1);
    const name = spec.childForFieldName("name")?.text ?? path.split("/").filter((s) => !/^v\d+$/.test(s)).pop();
    imports[name] = path;
  }
  console.log("imports:", imports);

  for (const decl of tree.rootNode.descendantsOfType("function_declaration")) {
    if (decl.childForFieldName("name").text !== fn) continue;
    const params = decl.childForFieldName("parameters").text;
    console.log(`\nfunc ${fn}${params}  lines ${decl.startPosition.row + 1}-${decl.endPosition.row + 1}`);
    for (const call of decl.descendantsOfType("call_expression")) {
      const callee = call.childForFieldName("function").text;
      const args = call.childForFieldName("arguments").text;
      const crossing = /^\(cross\(/.test(args) ? "  [crossing]" : "";
      console.log(`  L${call.startPosition.row + 1}  ${callee}${args.length > 60 ? args.slice(0, 57) + "...)" : args}${crossing}`);
    }
  }
}
