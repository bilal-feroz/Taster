# Phase 0 results

Run on 9 Dec 2026 against `onyx-1` (`https://rpc.onyx.testnets.gno.land:443`).
Every row is reproducible with the script named in it (`cd spikes && npm ci`).

| # | Spike | Result | Script |
| --- | --- | --- | --- |
| S1 | Toolchain and review timing | **Pass.** `gno`, `gnokey`, `gnodev` built from tag `v1.8.1` with Go 1.25.9. All six packages deployed under `g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k` and GPAS passed each one automatically 4–15 s after its block (table below). | `gno/scripts/deploy.sh` |
| S2 | Read source from the chain | **Pass.** `vm/qfile` lists files and returns exact `.gno` text; `vm/qfuncs` returns typed params. 200–700 ms per call. | `s2-read-source.mjs` |
| S3 | Simulate a real call | **Pass, no signature needed.** Unsigned `MsgCall` and `MsgSend` simulate. GRC20 transfers emit `Transfer{token,from,to,value}`; bank moves emit `/bank.TransferEvent{from,to,coins}`; failures return the panic text with `file.gno:line` frames. 200–730 ms. | `s3-simulate.mjs` |
| S4 | The probe (`MsgRun`) | **Fail on Onyx.** `vm:p:run_submitters` lists one address, and `.app/simulate` verifies signatures for `MsgRun`, so an unsigned probe is refused: `signature verification failed`. | `s4-probe.mjs` |
| S5 | Trace the call path | **Pass on repo source.** From `sleight.Pour` the tracer lists `sleight → pantry` (TransferFrom, Transfer) and the hidden `sleight → backroom` (Stash), all at depth 1; a synthetic 5-hop chain stops at depth 3; function-value and interface crossings come back as untraceable. **Pass on Onyx** too: tasting the deployed `sleight.Pour()` reads its source with `vm/qfile` and lists the same three realms. | `engine/test/trace.test.ts` |
| S6 | Name check | **Blocked.** The DoraHacks API answers scripts with a human-verification page (HTTP 405). Bilal checks the BUIDL gallery by hand for "taster". | `s6-name-check.mjs` |
| S7 | Parse Gno | **Pass.** `web-tree-sitter` 0.25 + `tree-sitter-go` 0.25 WASM parse v1.8.1 Gno (`cur realm`, `cross(cur)`) with no errors in ~10 ms; functions, calls and line numbers come out of the tree. Runs in Node and the browser. | `s7-parse.mjs` |

## Architecture variant taken

**Simulate + events.** The engine dry-runs every transaction with an unsigned
`.app/simulate` and reads balance changes from the events it returns. No
probe on Onyx (S4 cut line). The plate is labelled **from events**: it is what
the VM itself logged, not a guess, but it only covers value that moves through
`/bank.TransferEvent` and GRC20 `Transfer` events.

## What the spikes taught us about Onyx

- Onyx reports `vm.version=v1.8.1-rc.1`, and its genesis copy of
  `gno.land/p/nt/grc20/v0` has files the `v1.8.1` tag doesn't. Idioms are
  learned from the chain's own source (`vm/qfile`), not the tag.
- `vm:p:code_submission_policy = "inert"`: every `addpkg` is parked until one
  of the `pkg_approvers` sends `MsgEnablePackage`. That is the review queue.
- `.app/simulate` verifies signatures for `MsgAddPackage` too (`signature
  verification failed`, and `InvalidPubKeyError` for an account that has never
  signed), so a deploy cannot be rehearsed unsigned. The first real check of a
  package upload is its broadcast.
- Storage price is `100ugnot` per byte; `default_deposit` is `100000000ugnot`.
- A `MsgCall` that attaches coins to a function that never reads the send
  envelope fails with `/vm.UnobservedSendError`. Taster reports that as a
  failing call, with the reason.
- Simulation is metered: `gas_wanted` must cover the run (10M was too low for
  a GRC20 transfer; the chain reports 15.6M used).

## The three spending doors, checked in v1.8.1 source

1. **Attached GNOT.** The `send` envelope is credited to the called realm.
   Only the realm the user called directly may build a
   `BankerTypeOriginSend` banker (`rlm.Previous().IsUserCall()`), and that
   banker cannot outlive the message (`gnovm/stdlibs/chain/banker/banker.gno`).
   Open exactly when `send` is non-empty, capped at the attached amount.
2. **GRC20 allowances.** A realm you `Approve`d can move up to the allowance
   with `RealmTeller().TransferFrom`. Open when any realm in the traced path
   holds an allowance from the caller.
3. **Origin-authorized tokens.** The canonical `p/nt/grc20/v0` `CallerTeller`
   resolves `rlm.Previous()` and refuses to work outside the token's own realm
   (`guardHome`), so canonical tokens keep this door shut. A token that
   authorizes with `chain/runtime/unsafe.OriginCaller()` opens it: any realm
   the user calls can act as the user against that token
   (`gnovm/stdlibs/chain/runtime/unsafe/unsafe.gno`). Taster finds that call
   in the token's source.

## Deploy on Onyx (S1)

Deployed with `gno/scripts/deploy.sh` on 9 Dec 2026, one `addpkg` each, gas
wanted 80M. "Passed" is the GPAS verdict time at
`https://gpas.onyx.testnets.gno.land`; Onyx's policy is now automatic
("Packages that pass the checks are enabled automatically").

| Package | Height | Block time (UTC) | Gas used | Stored | Deposit | Passed |
| --- | --- | --- | --- | --- | --- | --- |
| `p/…/menu` | 1735749 | 13:41:56 | 17,338,714 | 10,005 B | 1.0005 GNOT | 13:42:02 |
| `r/…/tastingroom` | 1735756 | 13:42:21 | 11,132,325 | 12,736 B | 1.2736 GNOT | 13:42:26 |
| `r/…/specimens/pantry` | 1735786 | 13:44:19 | 7,599,522 | 24,448 B | 2.4448 GNOT | 13:44:23 |
| `r/…/specimens/backroom` | 1735790 | 13:44:32 | 5,689,292 | 7,082 B | 0.7082 GNOT | 13:44:47 |
| `r/…/specimens/honestbar` | 1735794 | 13:44:45 | 5,684,265 | 12,010 B | 1.2010 GNOT | 13:44:50 |
| `r/…/specimens/sleight` | 1735825 | 13:46:47 | 6,635,468 | 11,613 B | 1.1613 GNOT | 13:46:53 |

- A realm can be uploaded while a package it imports is still waiting for
  review: `tastingroom` imports `menu` and deployed fine either way.
- Packages are readable (`vm/qfile`, `vm/qeval`, `vm/qrender`) and callable
  in simulation as soon as their block commits.
- **Windows and Claude desktop:** Claude desktop is an MSIX app, so a
  `gnokey add` run from its own shell writes the key into the app's private
  `AppData` (`%LOCALAPPDATA%\Packages\Claude_<id>\LocalCache\Roaming\gno`).
  Terminals outside that view see no key; point them at it with
  `$env:GNOHOME = "<that folder>"`.

## Still needed from Bilal

1. Check the DoraHacks BUIDL gallery for "taster" (S6).
2. Decide whether to post the specimen heads-up in `#gnome-tavern-hackathon`
   (draft in `docs/discord-heads-up.md`).
