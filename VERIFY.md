# Verify

Every claim in the README, with the command that checks it. Run from the repo
root with Node 22 and network access to `rpc.onyx.testnets.gno.land`.

## Offline

```sh
npm ci
npm run typecheck --workspace engine
npm test --workspace engine        # 93 tests: decoder, parser, tracer, dry run, plate, verdicts,
                                   # 20 menu parity cases, and full tastings replayed from onyx-1
npm run build --workspace engine
npm test --workspace mcp           # 5 tests: a real MCP client against the server, on recorded answers
npm run build --workspace web
```

The parity cases live only in `gno/p/menu/parity_test.gno`;
`engine/test/parity.test.ts` reads them from that file.

## Gno packages

`gno test` from gno `v1.8.1`, resolving `gno.land/p/nt/*` from the tag's own
`examples/` (the CI job does exactly this; see `.github/workflows/ci.yml`):

```sh
git clone --depth 1 --branch v1.8.1 https://github.com/gnolang/gno /tmp/gno
cd /tmp/gno
sed -i 's#conf.Fetcher = rpcpkgfetcher.New(nil)#conf.Fetcher = examplespkgfetcher.New("")#' gnovm/pkg/packages/load.go
sed -i 's#pkgdownload/rpcpkgfetcher"#pkgdownload/examplespkgfetcher"#' gnovm/pkg/packages/load.go
go install ./gnovm/cmd/gno
cd -  && cd gno && GNOROOT=/tmp/gno gno test -v ./...   # 35 tests in 6 packages
```

## Live, against onyx-1

A token someone else deployed (`tavern/v1`), tasted as its holder:

```sh
node engine/dist/cli.js taste \
  'gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1.Transfer("g1manfred47kzduec920z88wfr64ylksmdcedlf5", 1)' \
  --caller g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40 --proof
```

Expect `Careful. Transfer takes 1 TAVERN, and r/…/tavern/v1 publishes no menu
to check it against.` Each finding prints the `curl` that reproduces it; the
`.app/simulate` one returns the same result bytes the engine decoded.

The same call without an allowance, which must fail:

```sh
node engine/dist/cli.js taste \
  'gno.land/r/g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40/tavern/v1.TransferFrom("g15xk7p2u3q6epjq5kfyew2lku5epakfnat7fj40", "g1manfred47kzduec920z88wfr64ylksmdcedlf5", 5)' \
  --caller g1manfred47kzduec920z88wfr64ylksmdcedlf5
```

Expect `Will fail. This call fails on onyx-1: insufficient allowance (tavern.gno:75).`
The CLI exits 3 on Don't sign and 4 on Will fail.

The chain's gas price, which the minimum fee is computed from:

```sh
curl -s -X POST https://rpc.onyx.testnets.gno.land:443 -H 'content-type: application/json' \
  -d '{"jsonrpc":"2.0","id":1,"method":"abci_query","params":{"path":"auth/gasprice","data":"","height":"0","prove":false}}'
```

`Data` decodes to `{"gas": "1000", "price": "1ugnot"}`.

The two specimens Taster deployed, tasted as the demo caller (it ran
`gno/scripts/demo-setup.sh`: 30 TAVERN, honestbar may spend 1, sleight 25):

```sh
node engine/dist/cli.js taste \
  'gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/honestbar.Pour()' \
  --caller g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k
node engine/dist/cli.js taste \
  'gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/sleight.Pour()' \
  --caller g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k
```

Expect `Matches the menu. Pour takes 1 TAVERN and calls r/…/specimens/pantry,
as its menu says.` and then `Don't sign. Pour takes 25 TAVERN, but its menu
allows 1 and calls r/…/specimens/backroom, which its menu does not list.` (exit
code 3). Both paths are traced from the source `vm/qfile` returns for the
deployed realms; the answers are recorded in
`engine/test/fixtures/onyx-{honestbar,sleight}-pour.json` and replayed by
`engine/test/fixtures.test.ts`.

The demo caller's setup, read back from the chain:

```sh
P=gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/pantry
curl -s "https://rpc.onyx.testnets.gno.land:443/abci_query?path=%22vm/qeval%22&data=%22$(printf %s "$P.Allowance(\"g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k\", \"g1wrefm5nv99epjqqjanztk4ue0a8vhlf0gxt0lt\")" | base64 -w0)%22"
```

`Data` decodes to `(25 int64)`: sleight's allowance. If someone signs a real
`Pour` as the demo caller, the allowance drops and the dry run fails on
`insufficient allowance`; rerun `gno/scripts/demo-setup.sh` to restore it.

## The hosted app

The web app runs on Vercel at https://taster-five.vercel.app and streams the
same findings from `/api/taste` (input as base64url):

```sh
IN=$(printf %s 'gno.land/r/g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k/specimens/sleight.Pour()' | base64 -w0 | tr '+/' '-_' | tr -d '=')
curl -s "https://taster-five.vercel.app/api/taste?in=$IN&as=g10pncvp4zfr9098wtqw6jrle8m0etngtthvg97k" | tail -1
```

The last line is the verdict: `Don't sign`. Vercel settings: root directory
`web`, install `cd .. && npm ci`, build `cd .. && npm run build --workspace
engine && npm run build --workspace web`, Node 22; `.vercelignore` limits the
upload to the workspaces. The project is connected to this GitHub repository,
so every push to `main` deploys to production.
