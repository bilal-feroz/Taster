# Taster

[![ci](https://github.com/bilal-feroz/Taster/actions/workflows/ci.yml/badge.svg)](https://github.com/bilal-feroz/Taster/actions/workflows/ci.yml)

**Taste every Gno transaction before you sign it.** Taster reads the realm's source from the chain, traces every realm the call crosses, dry-runs it on Onyx without committing, and tells you in one sentence whether what leaves your account matches what the realm promised.

- Live app: **[taster-five.vercel.app](https://taster-five.vercel.app)** (Vercel, reads onyx-1) · Demo video: _not recorded yet_
- Deployed on onyx-1 under [`g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k`](https://onyx.testnets.gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/tastingroom): [`p/…/menu`](https://onyx.testnets.gno.land/p/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/menu), [`r/…/tastingroom`](https://onyx.testnets.gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/tastingroom), [`specimens/pantry`](https://onyx.testnets.gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/pantry), [`backroom`](https://onyx.testnets.gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/backroom), [`honestbar`](https://onyx.testnets.gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/honestbar), [`sleight`](https://onyx.testnets.gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/sleight); all six passed GPAS ([timings](spikes/RESULTS.md#deploy-on-onyx-s1))
- Tastings, all live on Onyx: _Honest pour_ says Matches the menu (takes 1 TAVERN, as declared); _Sleight of hand_ says Don't sign (takes 25 against a menu of 1, through an undeclared realm); _A real Onyx realm_ says Careful (a token someone else deployed, with no menu)
- Tests: 35 `gno test` tests across 6 packages, 93 engine tests (including 20 TS–Gno parity cases and both deployed specimens replayed from Onyx), 5 MCP tests; all run in CI ([VERIFY.md](VERIFY.md))

## What it does

Paste a transaction (Adena message or gnokey JSON), a gnoweb `$help` link, or a call like `gno.land/r/demo/bar.Pour(1)`. Taster streams nine findings, each with the RPC calls that prove it:

| Finding | What you see | Read from |
| --- | --- | --- |
| order | the call, its typed arguments, who it runs as, what you attach | `vm/qfuncs` |
| source | the function's lines as stored on chain, with value moves and realm crossings tagged | `vm/qfile` + tree-sitter |
| path | every realm the call can cross into, up to 3 hops; calls it cannot follow are listed | parsed source |
| dryrun | succeeds or the exact panic and line, gas, minimum fee, storage deposits, events | `.app/simulate` |
| plate | what leaves and what arrives, per asset, and anything that leaves the traced path | the dry run's events |
| menu | what the realm declared it may take and call, against the plate | `vm/qeval <realm>.Menu()` |
| doors | GNOT you attach, allowances realms on the path hold, tokens that trust the signer | source + `vm/qeval` |
| verdict | Don't sign · Will fail · Careful · Matches the menu · Nothing leaves | fixed rules, in order |

On Gno every realm's source is on chain, so the preview is the code your transaction will run, not a decoded guess.

## Run it

```sh
npm ci
npm run build --workspace engine
node engine/dist/cli.js taste 'gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1.Transfer("g1manfred47kzduec920z88wfr64ylksmdcedlf5", 1)' \
  --caller g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40 --proof
npm run dev --workspace web    # http://localhost:3000
```

That tastes a token someone else deployed on Onyx: `Careful. Transfer takes 1 TAVERN, and r/…/tavern/v1 publishes no menu to check it against.` Every finding prints the `curl` that reproduces it with `--proof`.

## Technical quality

- **One engine, typed findings.** `engine/src/types.ts` holds the single `Finding` union the web app renders. `taste(input, rpc)` is an async generator; the RPC client is passed in, so tests replay answers recorded on `onyx-1` with no network (`engine/test/fixtures/`).
- **The menu standard, twice.** `gno/p/menu` (Gno) and `engine/src/menu.ts` (TypeScript) parse, print and compare menus identically: `engine/test/parity.test.ts` reads the 20 cases straight out of `gno/p/menu/parity_test.gno` and both test suites run them.
- **Proof on every block.** Each finding carries the ABCI path, params and a response excerpt; the web app turns each into a copyable `curl`.
- **Phase 0 spikes are written down.** `spikes/RESULTS.md` records what was proven on Onyx and what failed, including the probe (S4), which Onyx refuses.

## User appeal

One input, one sentence at the top, then the evidence. A tasting has a share link (`/t?in=…`), works at 375 px, prints its blocks one at a time and respects reduced motion. Clicking a tagged source line lights up the plate entry it causes, and the reverse.

## Creativity

- A **source-level** preview that only Gno makes possible.
- **Menus**: a small open format (`gno.land/p/<ns>/menu`) a realm uses to declare the most each function may take and which realms it calls, so a wallet can check the plate against a promise instead of a reputation.
- **An MCP tool for agents**: `taste_transaction` returns the verdict and every finding, so an agent can refuse to sign ([mcp/](mcp/README.md)).
- Two labelled **specimens** on a valueless token: `honestbar` keeps its menu; `sleight` takes 25 TAVERN where its menu says 1 and routes 24 through `backroom`, which `backroom.Return()` gives back.

## Docs and demo

[VERIFY.md](VERIFY.md) has a command for every claim here; [docs/judging.md](docs/judging.md) maps claims to evidence. `BRIEF.md` is the build brief and `spikes/RESULTS.md` the Phase 0 record. The demo video comes with the deployment.

## Known limits

- **The plate is read from events.** Onyx verifies signatures on `MsgRun` even in simulation, so the balance-snapshot probe cannot run unsigned (spike S4). Value that moves without a `Transfer` or bank event is not shown, and every tasting says so.
- **Trace depth 3, static calls only.** Crossings through function values or interfaces are listed as untraceable, not followed.
- **Stand-in caller.** If the input names no caller, the dry run uses gno's public test1 address and the order says so; your own balances and allowances are not checked.
- **Multi-message transactions** are tasted on their first message.
- **Tasting notes** (filing a note against a realm) are not built.

## Repo map

| Path | What |
| --- | --- |
| `gno/p/menu` | the menu format: builder, `Parse`, `String`, `Compare`, `Render` |
| `gno/r/tastingroom` | menu registry with version history, gnoweb pages |
| `gno/r/specimens/*` | `pantry` (TAVERN), `honestbar`, `sleight`, `backroom` |
| `gno/scripts/deploy.sh` | deploys everything under one namespace, in dependency order |
| `engine/` | the tasting engine and the `taster` CLI |
| `web/` | the Next.js app |
| `mcp/` | the MCP server for agents |
| `spikes/` | Phase 0 scripts and `RESULTS.md` |
| `docs/` | drafts for Bilal |

## License

MIT, see [LICENSE](LICENSE).
