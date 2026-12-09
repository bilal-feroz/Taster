# Phase 0 results

Run on 9 Dec 2026 against `onyx-1` (`https://rpc.onyx.testnets.gno.land:443`).
Every row is reproducible with the script named in it (`cd spikes && npm ci`).

| # | Spike | Result | Script |
| --- | --- | --- | --- |
| S1 | Toolchain and review timing | **Partial.** `gno`, `gnokey`, `gnodev` built from tag `v1.8.1` with Go 1.25.9. Key creation, faucet and the timed deploy need Bilal (see below). | — |
| S2 | Read source from the chain | **Pass.** `vm/qfile` lists files and returns exact `.gno` text; `vm/qfuncs` returns typed params. 200–700 ms per call. | `s2-read-source.mjs` |
| S3 | Simulate a real call | **Pass, no signature needed.** Unsigned `MsgCall` and `MsgSend` simulate. GRC20 transfers emit `Transfer{token,from,to,value}`; bank moves emit `/bank.TransferEvent{from,to,coins}`; failures return the panic text with `file.gno:line` frames. 200–730 ms. | `s3-simulate.mjs` |
| S4 | The probe (`MsgRun`) | **Fail on Onyx.** `vm:p:run_submitters` lists one address, and `.app/simulate` verifies signatures for `MsgRun`, so an unsigned probe is refused: `signature verification failed`. | `s4-probe.mjs` |
| S5 | Trace the call path | **Pass on repo source.** From `sleight.Pour` the tracer lists `sleight → pantry` (TransferFrom, Transfer) and the hidden `sleight → backroom` (Stash), all at depth 1; a synthetic 5-hop chain stops at depth 3; function-value and interface crossings come back as untraceable. The same code reads `vm/qfile`, so it re-runs against Onyx once the specimens are deployed. | `engine/test/trace.test.ts` |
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

## Needed from Bilal

1. Create the deploy key yourself (it prints a mnemonic, which I must never
   see): `gnokey add taster-dev`, then send me only the `g1...` address.
2. Claim test GNOT for that address at `https://faucet.gno.land`.
3. Check the DoraHacks BUIDL gallery for "taster" (S6).
4. Post the specimen heads-up in `#gnome-tavern-hackathon` (draft in
   `docs/discord-heads-up.md`).
