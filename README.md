# Taster

Taste every Gno transaction before you sign it.

> Work in progress for the Gnome Tavern hackathon. Links, deployed paths and
> test counts below are filled in only once they are real and reproducible.

Live app: _not deployed yet_ · Demo: _not recorded yet_ · CI: _pending_

## What it does

Paste a transaction, a gnoweb call link, or a realm function. Taster reads the
realm's real source from the chain, traces every realm it crosses, dry-runs it
on Onyx without committing, and shows what you will pay, what you will get
back, and whether that matches what the realm promised on its menu.

On Gno, every realm's source is stored on-chain and readable, so Taster can show
the exact lines of code your transaction will run.

## Repo map

| Path | What |
| --- | --- |
| `BRIEF.md` | build brief |
| `gno/` | Gno packages and realms (`p/menu`, `p/probe`, `r/tastingroom`, `r/specimens/*`) |
| `engine/` | TypeScript tasting engine: input → stream of typed findings |
| `web/` | Next.js app, the generative UI |
| `mcp/` | MCP server exposing `taste_transaction` |
| `spikes/` | Phase 0 spike scripts + `RESULTS.md` |
| `docs/` | architecture, demo script, judging map |

## License

MIT — see [LICENSE](LICENSE).
