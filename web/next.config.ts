import path from "node:path";
import type { NextConfig } from "next";

const config: NextConfig = {
  // The engine loads tree-sitter's WASM from node_modules at runtime, so it
  // runs as a plain Node package on the server instead of being bundled.
  serverExternalPackages: ["@taster/engine", "web-tree-sitter", "tree-sitter-go"],
  outputFileTracingRoot: path.resolve(process.cwd(), ".."),
  outputFileTracingIncludes: {
    "/api/taste": ["../node_modules/tree-sitter-go/*.wasm", "../node_modules/web-tree-sitter/*.wasm"],
  },
  poweredByHeader: false,
};

export default config;
