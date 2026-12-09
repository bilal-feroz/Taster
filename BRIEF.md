# Taster — Gnome Tavern build brief

The brief is written to Claude Code in the second person. "Bilal" is the
product owner.

---

## 1. Your role and access

You are the lead engineer and designer shipping **Taster** for the Gnome Tavern
hackathon on Gno.land, on Bilal's behalf. Bilal is your product owner: he
decides, you build. Ship a working, deployed, judged-ready product by
**Wed 17 Dec 2026, 21:00 UAE (17:00 UTC)**, eight hours before the hard deadline.

**What you can use**

- Bilal's PC: terminal, file system, Go, Node, git. Install what you need
  (gno, gnokey, gnodev, npm packages).
- Chrome, already signed in: docs.gno.land, GitHub (gnolang/gno), DoraHacks,
  GnoScan, gnoweb on Onyx, and the Gno.land Discord.
- Discord: read `#gnome-tavern-hackathon`, `#developers`, `#technical-questions`
  and `#support` for known issues. The Tavern Helper bot's `/faq` menus give the
  official answers.
- Any other connected tools on this machine.

**Ground rules (non-negotiable)**

1. **Ask Bilal first** before you: post or reply anywhere (Discord, X, GitHub
   issues), submit or edit the DoraHacks entry, approve anything in the Adena
   extension, or spend anything that isn't testnet GNOT.
2. **Testnet only.** Never touch mainnet (`gnoland-1`). Generate a fresh gnokey
   key for this project. Never ask for, read, type or log a seed phrase or
   private key. Keep secrets out of git (`.env` in `.gitignore`).
3. **Verify before you claim.** Every number, path and capability in the README
   must be reproducible. If a spike fails, say so and take the fallback. Don't
   fake a feature in the demo.
4. **Checkpoints.** At the end of each phase, send Bilal a short status: what
   works, a screenshot or GIF, what's next, what you need from him.
5. **Scope discipline.** P0 ships before any P1 work starts. Cut P2 without
   asking if the plan slips.
6. **No "Gno" prefix** in any project name, package name, or UI title.

## 2. Hard facts you must respect

Submissions close **18 Dec 2026, 01:00 UTC (05:00 UAE)**. Judging runs 18–21 Dec.

**Submission must have** (missing any one = disqualified)

- A live deployment on Onyx testnet, with the link
- A public code repo
- A genuine Gno component (a realm or package)
- A README that explains what it does and how to use it
- A demo video showing it working
- A short description

Not eligible: mockups, slides, undeployed code, no real Gno component, copied or
mass-generated entries. **Submitting malicious code is a disqualification.**

**Judging:** technical quality 40%, user appeal 20%, creativity 20%, docs and
demo 20%. Assume an AI model may pre-screen entries, so the README must be
machine-checkable too.

**Network**

| Thing | Value |
| --- | --- |
| Chain ID | `onyx-1` |
| RPC | `https://rpc.onyx.testnets.gno.land:443` |
| gnoweb | `https://onyx.testnets.gno.land` |
| Faucet | `https://faucet.gno.land` (free test GNOT, g1 address) |
| Package status (GPAS) | `https://gpas.onyx.testnets.gno.land` |
| Explorer | `https://gnoscan.io` |
| Network status | `https://status.gno.land` |
| Local chain | `gnodev .` → chain ID `dev`, RPC `localhost:26657`, gnoweb `localhost:8888` |

**Deploying**

- Path: `gno.land/r/<g1 address>/<name>` or `gno.land/p/<g1>/<name>`.
- `gnokey maketx addpkg -pkgpath ... -pkgdir . -gas-fee ... -gas-wanted ...
  -chainid onyx-1 -remote https://rpc.onyx.testnets.gno.land:443 <key>`.
  Minimum price: 1 ugnot per 1,000 gas. Storage deposit: 100 ugnot per byte,
  capped with `-max-deposit`.
- `p/` packages are immutable. New version = new path (`.../v2`).

**Review-queue gotchas**

- Every deployed package goes through automatic checks before it's enabled.
  Realms with loops have sat "in review queue" for 10–13 hours (gno issue #6527).
- Redeploying byte-identical code is silently dropped. Change at least one line
  (a version comment) on every redeploy.
- Keep `init()` trivial (a realm init needing ~245M gas reportedly got stuck).
- Check GPAS shows **passed** before calling anything "deployed". Deploy early.
- The testnet may be reset at any time. Keep a one-command redeploy script.

**Gno language**

- Gno is at v1.8.1 on Onyx. Crossing-function syntax (`cur realm`, `cross(...)`)
  and the `chain/...` stdlib changed recently. Learn the current syntax from
  `examples/` in gnolang/gno at tag `v1.8.1`, not from memory.
- No goroutines, no generics. Use `ufmt`, not `fmt`, outside tests.

**What not to build: it's already done.** On-chain spending-policy vaults and
AI-agent guardrails are crowded. No entry does pre-sign transaction preview for
users. That's the gap Taster takes.

## 3. The product: Taster

**Taster tastes every Gno transaction before you sign it.** Paste a transaction,
a gnoweb call link, or a realm function. Taster reads the realm's real source
from the chain, traces every realm it crosses, runs it on Onyx without
committing, and shows what you will pay, what you will get back, and whether
that matches what the realm promised.

**Why it can only exist on Gno.** On Ethereum, a wallet preview decodes bytecode
effects. On Gno, every realm's Go source is stored on-chain and readable
(`vm/qfile`). So Taster can show the **exact lines of code your transaction will
run**.

**Three ideas that set it apart**

1. **Source preview.** The called function, with line numbers, and the lines
   that move value highlighted.
2. **The probe.** Taster generates a tiny Gno `main` script that snapshots your
   balances, makes your call, snapshots again and prints the difference. It runs
   as a `MsgRun` in simulation, so nothing commits.
3. **The menu.** An open standard (`p/<g1>/menu`) that lets a realm declare its
   effects: the most each function can take, which realms it calls, which
   tokens it touches. Taster compares the plate to the menu.

**Timely fourth:** an MCP tool (`taste_transaction`) so AI agents taste before
they sign.

**On-chain vs off-chain**

| Part | Where | Why |
| --- | --- | --- |
| `p/<g1>/menu` | Gno package | Effect declarations + comparison logic |
| `p/<g1>/probe` | Gno package | Balance snapshots and diff output for probe scripts |
| `r/<g1>/tastingroom` | Gno realm | Menu registry, tasting notes, gnoweb pages via `Render()` |
| `r/<g1>/specimens/...` | Gno realms | Two labelled demo realms using a valueless demo token |
| Tasting engine | TypeScript | Decode, fetch source, trace, simulate, probe, compare |
| Web app | Next.js | The generative UI (section 8) |
| MCP server | TypeScript | `taste_transaction` for agents |

**Not building:** a wallet, a vault, a spending-policy engine, a code-quality
score, an LLM that writes the verdict. Every verdict is deterministic and
traceable to a finding.

## 4. Phase 0: prove it works

Put each spike in `spikes/` as a script anyone can rerun, and write results to
`spikes/RESULTS.md`.

1. **S1 Toolchain and review timing.** Install `gno`, `gnokey`, `gnodev` at
   `v1.8.1`. Create key `taster-dev`. Bilal claims test GNOT. Deploy a 10-line
   package and a 10-line realm to Onyx; record minutes until GPAS shows passed.
2. **S2 Read source from the chain.** `vm/qfile` (list files, read one) and
   `vm/qfuncs`. Pass: exact `.gno` text and typed parameter list.
3. **S3 Simulate a real call.** `MsgCall` to a GRC20 transfer via
   `.app/simulate`. Record: signature needed? gas, storage delta, events, panic
   text. Fallback: sign-only via Adena, or a stand-in account labelled as such.
4. **S4 The probe.** Generate a `package main` script that records balances,
   calls the function, records again and prints `TASTER|ugnot|-1000000` lines.
   Simulate as `MsgRun`. Fallback: balance changes from events + static
   analysis, labelled "inferred".
5. **S5 Trace the call path.** Imports and cross-realm calls, recursive to
   depth 3. Pass: the specimen's hidden call into a second realm shows up.
6. **S6 Name check.** DoraHacks builds API; if "taster" is taken use Foretaste,
   then First Sip.
7. **S7 Parse Gno in the browser.** `web-tree-sitter` + Go grammar, fallback
   `go/parser` service. Pass: function body, calls, line numbers.

## 5. Architecture and repo layout

One engine, three front doors. The tasting engine is a TypeScript package that
turns any input into a stream of typed findings. The web app, the MCP server
and the dApp SDK all consume that same stream.

```
Input: Adena message · gnokey JSON · gnoweb link · realm + function
   │
   ▼
Tasting engine (order → source → path → dryrun → plate → menu → doors → verdict)
   │   reads onyx-1: vm/qfuncs, vm/qfile, .app/simulate, MsgRun+p/probe,
   │                 vm/qeval Menu(), r/tastingroom
   ▼
Stream of typed findings, each carrying its proof
   │
   ├── Web app (generative UI, share links)
   ├── MCP server (taste_transaction for agents)
   └── dApp SDK (taste(msg) before Adena signs)
```

```
taster/
  BRIEF.md  README.md
  gno/  p/menu  p/probe  r/tastingroom  r/specimens/{pantry,honestbar,sleight,backroom}  scripts/deploy.sh
  engine/  src/{decode,source,parse,trace,simulate,probe,menu,verdict,stream,types}.ts  fixtures/  test/
  web/  mcp/  sdk/  spikes/  docs/
```

**Rules for the code**

- The engine has no UI code and no network singleton. Pass an RPC client in, so
  tests run on fixtures offline.
- Every finding carries its evidence: the RPC path and params, plus the raw
  response excerpt.
- One `Finding` discriminated union in `types.ts` drives both the UI registry
  and the MCP output schema.
- Gno packages ship with `gno test` coverage for every exported function.
- Use the analysis step's output for highlighting, never regex over source.
- CI: GitHub Actions runs `gno test ./gno/...`, engine tests and a web build.

## 6. Gno components

Small, correct, tested, readable. Bound every loop. Keep every `init()` trivial.

**`p/menu` (P0)** — a realm declares its effects; anyone can compare.
`Limit{Asset, Max}`, `Dish{Func, MaxSpend, Calls, Note}`, `Menu{Realm, Version,
Dishes}`, fluent builder, canonical `String()`/`Parse()`, `Observed`,
`Mismatch{Kind, Detail}` with `OVERSPEND`, `UNDECLARED_CALL`, `UNKNOWN_DISH`,
`Compare()`, `Render()`. Convention: a realm exports
`func Menu() string { return myMenu.String() }`, read with `vm/qeval`. Port
`Compare` to TypeScript and run both against the same fixtures in CI.

**`p/probe` (P0 if S4 passed)** — `Snapshot`, `Diff`, `Emit` printing
`TASTER|<asset>|<signed delta>`.

**`r/tastingroom` (P0 menus, P1 notes)** — `Register(cur, menuText)` registers
the calling realm's own menu (reject mismatched realm; keep version history).
`FileNote(cur, realm, fn, finding, evidence)` (P1) with length caps and one
note per address per realm per 24 h. `Render("")` index, `Render("realm/<path>")`
menu + notes, `Render("about")`.

**Specimens (P0): labelled, valueless, reversible**

- `specimens/pantry`: GRC20 **TAVERN**, `Faucet()` capped at 100 per address
  per day. Render: "Demo token for Taster. No value."
- `specimens/honestbar`: `Pour` takes 1 TAVERN via `TransferFrom` and serves a
  drink. Its menu matches exactly.
- `specimens/sleight`: menu says `Pour` costs 1 TAVERN; the plate takes 25 and
  routes them through `specimens/backroom`, which isn't on the menu.
  `backroom.Return()` gives every TAVERN back. Render starts: "Training
  specimen for Taster. Misbehaves on purpose, only with the valueless TAVERN
  token. Call backroom.Return() to recover."

## 7. The tasting engine

`taste(input, rpc)` is an async generator yielding typed findings as each stage
finishes.

**Inputs:** Adena-style message (`/vm.m_call`, `m_send`, `m_run`), gnokey
transaction JSON, a gnoweb action link (`.../r/<path>$help&func=Pour&n=1`), or a
realm path + function + arguments.

| # | Finding | What it does | Source of truth |
| --- | --- | --- | --- |
| 1 | `order` | Decode; type args with `vm/qfuncs`; coins; network | message + `vm/qfuncs` |
| 2 | `source` | Fetch files, find function, tag lines | `vm/qfile` + parser |
| 3 | `path` | Realms crossed, depth ≤ 3, dynamic calls flagged | parsed source |
| 4 | `dryrun` | Success or panic, gas, fee, storage, events | `.app/simulate` |
| 5 | `plate` | Balance change per asset, measured or inferred | `MsgRun` probe |
| 6 | `menu` | Declared menu or none; mismatches | `vm/qeval Menu()` |
| 7 | `doors` | Attached GNOT, allowances, origin-authorized tokens | 1, 3, 5 + allowances |
| 8 | `notes` | Tasting notes (P1) | Tasting Room |
| 9 | `verdict` | One sentence + a level | rules below |

**Verdict rules (ordered)**

1. **Stop** (red): menu mismatch (`OVERSPEND`, `UNDECLARED_CALL`), or the plate
   shows an outflow to a realm not in the traced path.
2. **Will fail** (amber): the dry run panics.
3. **Careful** (amber): no menu and money leaves; untraceable call;
   origin-authorized token in the path; allowance bigger than this call needs.
4. **Matches the menu** (green): every outflow and call is within the menu.
5. **Nothing leaves** (neutral): no outflow.

Copy is templated, plain and specific. Never "potentially risky". Never a score.

**Quality bars:** first finding < 300 ms, verdict < 4 s on Onyx. Stages are
independent; a failing stage yields an `error` finding. Fixture tests for
honestbar, sleight, a failing call, a real third-party realm, and a `MsgSend`.
Parity test: TS `Compare` and Gno `Compare` agree on 20 shared cases.

**MCP (P1):** `taste_transaction(input) → { verdict, level, findings[] }`,
`read_menu(realm)`. **SDK (P1):** `await taste(msg, { mount })` resolves
`proceed`/`cancel`, one web component, no framework.

## 8. Generative UI

The screen is a column of blocks; each block exists only because the engine
produced a finding. A pending finding shows a single mono working line with a
ticking counter (no skeleton shimmer). Completed blocks print in top-down,
180–220 ms, ease-out, one at a time; `prefers-reduced-motion` = instant. The
verdict arrives last and pins a one-line copy to the top. Every block: mono
label, headline sentence, body, and a `proof` toggle with RPC call, params,
excerpt and a copyable `curl`.

Order, Source (line gutter tags), Path (vertical SVG chain), Dry run, Plate
(you give / you get, measured/inferred), Menu (menu says / plate shows), Doors,
Verdict (serif sentence, level bar, Don't sign / Copy report / File a note).

Clicking a source line highlights the plate entry it causes and vice versa,
built from `because` ids. Keyboard reachable.

Landing page is one input + three example chips (Honest pour, Sleight of hand,
A real Onyx realm). Every tasting has a URL `/t?in=<base64url>`. Replay button.
Proxy Onyx RPC through a Next.js route if CORS blocks.

## 9. Visual design

A printed tasting ticket on a lab bench. Light theme.

| Token | Value |
| --- | --- |
| paper | `#F3EFE6` |
| ink | `#17140F` |
| ink-2 | `#5B554A` |
| rule | `#D9D2C3` |
| code-bg | `#EBE5D8` |
| mark | `#F2D8A7` |
| stop | `#C2321B` |
| careful | `#A86A12` |
| ok | `#2E5E3E` |

IBM Plex Sans 15/22 body; IBM Plex Mono 13/20 for labels, numbers, code; labels
11 px uppercase, 0.08em tracking; Source Serif 4 for the verdict, 34–40 px, 600.
One 720 px column + 220 px margin at ≥ 1200 px. 8 px scale, 32 px between
blocks, hairlines. Radius 0–2 px. No shadows, gradients, blur or glass. Glyphs
instead of icons: → × § ·. No emoji. Addresses truncate in the middle. Numbers
right-aligned with a true minus sign.

Banned: gradients, glow, glassmorphism, Inter + rounded-2xl + shadow-lg card
grids, hero + three feature cards, sparkle icons, skeleton shimmer, toast spam,
"revolutionize / seamless / unlock / empower / next-gen / supercharge /
cutting-edge / potentially risky".

## 10. Rubric map

| Criterion | Evidence |
| --- | --- |
| Technical quality (40%) | Gno packages passing GPAS; `gno test` on every exported function; TS–Gno `Compare` parity; the `MsgRun` probe; green CI; proof toggles; `VERIFY.md` |
| User appeal (20%) | One input, verdict under 4 s, any Onyx realm, share links, SDK, paper UI |
| Creativity (20%) | Source-level preview only Gno makes possible; the menu standard; the probe; MCP for agents |
| Docs and demo (20%) | README headings match the rubric, 2-minute video, three one-click tastings, diagram |

## 11. README, submission and demo video

README first 10 lines: what it is, live app, demo video, three tasting links,
deployed package paths, test count, CI badge. H2s use the rubric names.
`docs/judging.md`: claim → evidence → one-command verify. Known limits section.
`docs/submission.md` drafts every DoraHacks field; Bilal submits.

Demo video (2:00): cold open on Adena asking to approve `Pour(1)` on sleight →
reveal in Taster (red verdict) → proof toggle → honest bar (green) → real Onyx
realm → the menu on gnoweb → an agent refusing via `taste_transaction` → close.

## 12. Plan and definition of done

| Day | Date | Ship |
| --- | --- | --- |
| 0 | Wed 9 Dec | Spikes S1–S7, `spikes/RESULTS.md` |
| 1 | Thu 10 Dec | menu, probe, pantry, honestbar, sleight, backroom, tastingroom + tests, deployed |
| 2 | Fri 11 Dec | Engine stages 1–4 on fixtures + CLI `taster taste <input>` |
| 3 | Sat 12 Dec | Engine stages 5–7 + verdict; parity test; CI green |
| 4 | Sun 13 Dec | Web: stream → registry, landing, blocks 1–4, share links |
| 5 | Mon 14 Dec | Blocks 5–8, evidence linking, motion, a11y, mobile. **P0 freeze** |
| 6 | Tue 15 Dec | P1: MCP server, tasting notes, SDK; README, judging.md, VERIFY.md |
| 7 | Wed 16 Dec | Bug bash, rehearsals, video, submission.md |
| 8 | Thu 17 Dec | Buffer. Final GPAS check. Bilal submits by 21:00 UAE |

**Cut lines:** S4 fails → no probe, "inferred from events". Verdicts wrong by
Day 3 → trace depth 1, drop doors. UI late by Day 5 → drop SDK and notes.
P2 only if ahead: Chrome extension wrapping `window.adena`, dark theme,
tasting `MsgAddPackage`.

**Definition of done**

- [ ] Every P0 package and realm shows passed on GPAS, paths in the README
- [ ] `gno test` and engine tests pass; CI green; parity test passes
- [ ] The three tasting links work from a fresh browser profile against Onyx
- [ ] Correct verdicts on honestbar (ok), sleight (stop), a failing call (fail),
      a real third-party realm, and a `MsgSend`
- [ ] Every block has a proof toggle with a working `curl`
- [ ] Lighthouse accessibility ≥ 95; works at 375 px; reduced motion respected
- [ ] README first 10 lines complete; H2s match the rubric; Known limits;
      `VERIFY.md` commands run clean
- [ ] Demo video ≤ 2:00, uploaded and linked
- [ ] No "Gno" prefix anywhere; specimens labelled; `backroom.Return()` tested
- [ ] No secrets in git; LICENSE present
- [ ] `docs/submission.md` ready, and Bilal has submitted
