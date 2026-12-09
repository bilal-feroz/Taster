// Copies the two WASM files the parser needs into dist/, so the web app can
// serve them (exports "./go.wasm") without reaching into node_modules.
import { copyFileSync, mkdirSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const require = createRequire(import.meta.url);
const dist = join(dirname(fileURLToPath(import.meta.url)), "..", "dist");
mkdirSync(dist, { recursive: true });
copyFileSync(require.resolve("tree-sitter-go/tree-sitter-go.wasm"), join(dist, "tree-sitter-go.wasm"));
copyFileSync(join(dirname(require.resolve("web-tree-sitter")), "tree-sitter.wasm"), join(dist, "tree-sitter.wasm"));
console.log("copied tree-sitter-go.wasm and tree-sitter.wasm to dist/");
