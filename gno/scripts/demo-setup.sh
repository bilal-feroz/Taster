#!/usr/bin/env bash
# Prepares the demo caller for the two specimen tastings, so their dry runs
# show a real plate instead of "insufficient balance":
#
#   1. takes TAVERN from the pantry faucet until it holds 26 (10 per call)
#   2. approves specimens/honestbar to spend 1 TAVERN (what its menu says)
#   3. approves specimens/sleight to spend 25 TAVERN (what it really takes)
#
#   gno/scripts/demo-setup.sh <g1-address>
#
# Each step is skipped when the chain shows it is already done. Taster only
# dry-runs Pour, so the approvals are never used up by tastings. TAVERN has no
# value; anything sleight takes beyond its menu waits in specimens/backroom,
# and backroom.Return() gives it back.
#
# gnokey asks for the key's password for every transaction. This script never
# reads or stores a mnemonic or password.
#
# Environment (all optional): TASTER_KEY (default taster-dev), TASTER_NS
# (namespace of the specimens, default the address), TASTER_REMOTE,
# TASTER_CHAINID, GNOKEY, GNOHOME (where gnokey keeps its keys).
set -euo pipefail

ADDR=${1:?usage: demo-setup.sh <g1-address>}
[[ $ADDR =~ ^g1[0-9a-z]{38}$ ]] || { echo "not a g1 address: $ADDR" >&2; exit 2; }

KEY=${TASTER_KEY:-taster-dev}
NS=${TASTER_NS:-$ADDR}
REMOTE=${TASTER_REMOTE:-https://rpc.onyx.testnets.gno.land:443}
CHAINID=${TASTER_CHAINID:-onyx-1}
GAS=30000000
FEE="$(( (GAS + 999) / 1000 ))ugnot"
GNOKEY=${GNOKEY:-$(command -v gnokey || echo "$HOME/go/bin/gnokey")}
ROOT=$(cd "$(dirname "$0")/../.." && pwd)

PANTRY=gno.land/r/$NS/specimens/pantry
HONEST=gno.land/r/$NS/specimens/honestbar
SLEIGHT=gno.land/r/$NS/specimens/sleight
NEED=26 # 1 for an honest pour plus 25 for sleight's

realm_addr() { # the address of a realm, derived the way the chain does
  node -e 'const { pathToFileURL } = require("node:url");
    import(pathToFileURL(process.argv[1]).href).then((m) => console.log(m.realmAddress(process.argv[2])));' \
    "$ROOT/engine/dist/index.js" "$1"
}

pantry_int() { # evaluates an int64 expression in the pantry realm
  local data
  data=$(printf '%s' "$PANTRY.$1" | base64 | tr -d '\n')
  curl -s -m 20 "$REMOTE/abci_query?path=%22vm/qeval%22&data=%22$data%22" |
    sed -n 's/.*"Data": "\([^"]*\)".*/\1/p' | base64 -d | sed -nE 's/^\((-?[0-9]+) int64\).*/\1/p'
}

call() { # signs and broadcasts one pantry call
  "$GNOKEY" maketx call -pkgpath "$PANTRY" -func "$1" "${@:2}" \
    -gas-wanted "$GAS" -gas-fee "$FEE" \
    -broadcast -chainid "$CHAINID" -remote "$REMOTE" "$KEY"
}

[[ -f $ROOT/engine/dist/index.js ]] || { echo "build the engine first: npm run build --workspace engine" >&2; exit 2; }
signer=$("$GNOKEY" list | sed -nE "s/^[0-9]+\. $KEY \([a-z]+\) - addr: (g1[0-9a-z]{38}).*/\1/p")
[[ $signer == "$ADDR" ]] || {
  echo "key $KEY is ${signer:-not in gnokey list}; it cannot sign for $ADDR (set GNOHOME to where the key is)" >&2
  exit 2
}

honest_addr=$(realm_addr "$HONEST")
sleight_addr=$(realm_addr "$SLEIGHT")

balance=$(pantry_int "BalanceOf(\"$ADDR\")")
[[ -n $balance ]] || { echo "cannot read TAVERN balance from $PANTRY" >&2; exit 1; }
while ((balance < NEED)); do
  echo "faucet    $balance TAVERN, taking 10 more"
  call Faucet
  balance=$(pantry_int "BalanceOf(\"$ADDR\")")
done
echo "balance   $balance TAVERN"

approve() { # approve <name> <spender> <amount>
  local now
  now=$(pantry_int "Allowance(\"$ADDR\", \"$2\")")
  if ((${now:-0} >= $3)); then
    echo "skip      $1 may already spend $now TAVERN"
    return
  fi
  echo "approve   $1 ($2) for $3 TAVERN"
  call Approve -args "$2" -args "$3"
}
approve honestbar "$honest_addr" 1
approve sleight "$sleight_addr" 25

echo
echo "Demo caller ready. Taste with --caller $ADDR:"
echo "  $HONEST.Pour()"
echo "  $SLEIGHT.Pour()"
