# @taster/mcp

An MCP server so an agent tastes a Gno transaction before it signs one.

| Tool | Input | Output |
| --- | --- | --- |
| `taste_transaction` | `input` (realm call, gnoweb link or tx JSON), optional `caller`, `send` | `level`, `title`, `verdict`, `rule`, `couldNotCheck`, every finding with its proof |
| `read_menu` | `realm` | the realm's menu, parsed, or `published: false` |

Both tools only read: Taster dry-runs with `.app/simulate` and never signs or broadcasts.
Tell the agent not to sign when `level` is `stop` or `fail`.

## Run

```sh
npm ci && npm run build --workspace engine && npm run build --workspace mcp
```

Then add it to an MCP client, for example:

```json
{
  "mcpServers": {
    "taster": {
      "command": "node",
      "args": ["/path/to/Taster/mcp/dist/main.js"]
    }
  }
}
```

Environment: `TASTER_RPC` (default `https://rpc.onyx.testnets.gno.land:443`),
`TASTER_CHAIN_ID` (`onyx-1`), `TASTER_GNOWEB`, `TASTER_TASTINGROOM`.

`npm test --workspace mcp` drives the server with a real MCP client over an
in-memory transport, replaying answers recorded on onyx-1.
