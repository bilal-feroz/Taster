#!/usr/bin/env node
// stdio entry point. Configure with TASTER_RPC, TASTER_CHAIN_ID,
// TASTER_GNOWEB and TASTER_TASTINGROOM; defaults point at onyx-1.
import { StdioServerTransport } from "@modelcontextprotocol/sdk/server/stdio.js";
import { httpRpc, ONYX } from "@taster/engine";
import { createServer } from "./server.js";

const chainId = process.env.TASTER_CHAIN_ID ?? ONYX.chainId;
const rpc = httpRpc(process.env.TASTER_RPC ?? ONYX.remote, chainId);
const server = createServer(rpc, {
  gnoweb: process.env.TASTER_GNOWEB ?? ONYX.gnoweb,
  tastingroom: process.env.TASTER_TASTINGROOM || (chainId === ONYX.chainId ? ONYX.tastingroom : undefined),
});
await server.connect(new StdioServerTransport());
