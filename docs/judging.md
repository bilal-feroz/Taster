# Judging map

Claim → evidence → one command. Commands are explained in [VERIFY.md](../VERIFY.md).

| Claim | Evidence | Verify |
| --- | --- | --- |
| Taster shows the exact code a call runs | `engine/src/source.ts` reads `vm/qfile`; the web source block renders those lines with tags from the tree-sitter parse (`engine/src/parse.ts`), never a regex | `node engine/dist/cli.js taste '<call>' --proof` and run the `vm/qfile` curl |
| It finds realms a menu hides | `engine/src/trace.ts`; `sleight.Pour`'s crossing into `backroom` is found from source | `npm test --workspace engine -- trace` |
| Dry runs need no signature | Unsigned `MsgCall`/`MsgSend` through `.app/simulate` (spike S3) | the `.app/simulate` curl printed by `--proof` |
| The menu standard is the same in Gno and TypeScript | 20 parity cases in `gno/p/menu/parity_test.gno`, run by both test suites | `npm test --workspace engine -- parity` and `gno test ./p/menu` |
| Verdicts follow fixed rules | `engine/src/verdict.ts`, rules in the order of BRIEF.md section 7; tests per rule | `npm test --workspace engine -- verdict` |
| Every block carries proof | `Evidence` on every `Finding` (`engine/src/types.ts`); `curl` per call in the web proof toggle and CLI | `--proof` on any tasting |
| Agents can taste before signing | `mcp/src/server.ts`: `taste_transaction`, `read_menu` | `npm test --workspace mcp` |
| Gno packages are tested | 35 tests over `p/menu`, `r/tastingroom` and the four specimens | `gno test ./...` in `gno/` |
| CI is green | `.github/workflows/ci.yml`: engine, mcp, web, gno | the badge in the README |

## What did not work

- **The probe.** Onyx verifies signatures on `MsgRun` even in simulation and
  only one address may submit `MsgRun` (`vm:p:run_submitters`), so the
  balance-snapshot probe cannot run unsigned. The plate is read from events
  and labelled that way (spikes/RESULTS.md, S4).
