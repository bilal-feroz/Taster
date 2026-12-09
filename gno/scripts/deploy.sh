#!/usr/bin/env bash
# One-command deploy of every Taster package to Onyx (or any gno.land chain).
#
#   gno/scripts/deploy.sh <g1-address> [package ...]
#
# Sources use the placeholder namespace gno.land/{p,r}/taster/...; this script
# copies each package (tests excluded), rewrites the namespace to the deployer's
# address, appends a deploy stamp (byte-identical redeploys are silently dropped
# by the chain) and runs `gnokey maketx addpkg` in dependency order.
#
# Gno paths are immutable once deployed, so packages already on chain are
# skipped. After a testnet reset, rerun the script as is. To ship a changed
# package that is already deployed, give it a new path (e.g. .../menu/v2).
#
# The key is signed for by gnokey, which asks for its password itself. This
# script never reads or stores a mnemonic or password.
#
# Environment (all optional):
#   TASTER_KEY        gnokey key name               (default taster-dev)
#   TASTER_REMOTE     RPC endpoint                  (default Onyx)
#   TASTER_CHAINID    chain id                      (default onyx-1)
#   TASTER_GAS        gas wanted per package        (default 80000000)
#   TASTER_DEPOSIT    max storage deposit           (default 30000000ugnot)
#   TASTER_PREPARE=1  only write the rewritten packages and print their paths
#   GNOKEY            gnokey binary  (default: gnokey on PATH, else ~/go/bin/gnokey)
set -euo pipefail

ADDR=${1:?usage: deploy.sh <g1-address> [package ...]}
shift || true
[[ $ADDR =~ ^g1[0-9a-z]{38}$ ]] || { echo "not a g1 address: $ADDR" >&2; exit 2; }

KEY=${TASTER_KEY:-taster-dev}
REMOTE=${TASTER_REMOTE:-https://rpc.onyx.testnets.gno.land:443}
CHAINID=${TASTER_CHAINID:-onyx-1}
GAS=${TASTER_GAS:-80000000}
DEPOSIT=${TASTER_DEPOSIT:-30000000ugnot}
FEE="$(( (GAS + 999) / 1000 ))ugnot" # minimum price: 1 ugnot per 1,000 gas
STAMP=$(date -u +%Y-%m-%dT%H:%M:%SZ)
GNOKEY=${GNOKEY:-$(command -v gnokey || echo "$HOME/go/bin/gnokey")}

ROOT=$(cd "$(dirname "$0")/.." && pwd)
OUT=$(mktemp -d "${TMPDIR:-/tmp}/taster-deploy.XXXXXX")

# Dependency order: each package only imports packages above it.
ALL=(p/menu r/tastingroom r/specimens/pantry r/specimens/backroom r/specimens/honestbar r/specimens/sleight)
if [[ $# -gt 0 ]]; then PKGS=("$@"); else PKGS=("${ALL[@]}"); fi

pkgpath() { # p/menu -> gno.land/p/<addr>/menu
  local kind=${1%%/*} rest=${1#*/}
  echo "gno.land/$kind/$ADDR/$rest"
}

on_chain() { # true if the package already has files on chain
  local data
  data=$(printf '%s' "$1" | base64 | tr -d '\n')
  curl -s -m 20 "$REMOTE/abci_query?path=%22vm/qfile%22&data=%22$data%22" |
    grep -q '"Error": null'
}

prepare() { # copy one package, rewrite its namespace, stamp it
  local rel=$1 dst="$OUT/$1" f first=""
  mkdir -p "$dst"
  for f in "$ROOT/$rel"/*.gno "$ROOT/$rel"/gnomod.toml; do
    case $f in *_test.gno | *_filetest.gno) continue ;; esac
    cp "$f" "$dst/"
    [[ -z $first && $f == *.gno ]] && first=$(basename "$f")
  done
  sed -i -E "s#(gno\.land)?/([pr])/taster/#\1/\2/$ADDR/#g" "$dst"/*
  printf '\n// deployed by gno/scripts/deploy.sh at %s\n' "$STAMP" >>"$dst/$first"
  echo "$dst"
}

key_addr() { # the address of key $1, from `gnokey list` (public data only)
  "$GNOKEY" list | sed -nE "s/^[0-9]+\. $1 \([a-z]+\) - addr: (g1[0-9a-z]{38}).*/\1/p"
}

if [[ ${TASTER_PREPARE:-0} != 1 ]]; then
  # A namespace only takes packages from its own address: stop before any
  # password prompt if the key would sign for a different one.
  signer=$(key_addr "$KEY")
  [[ $signer == "$ADDR" ]] || {
    echo "key $KEY is ${signer:-not in gnokey list}; it cannot deploy under $ADDR" >&2
    echo "$GNOKEY list shows (public keys cut):" >&2
    "$GNOKEY" list 2>&1 | sed -E 's/ pub: .*//' >&2 || true
    exit 2
  }
fi

for rel in "${PKGS[@]}"; do
  path=$(pkgpath "$rel")
  dir=$(prepare "$rel")
  if [[ ${TASTER_PREPARE:-0} == 1 ]]; then
    echo "prepared  $path  ->  $dir"
    continue
  fi
  if on_chain "$path"; then
    echo "skip      $path (already on chain)"
    continue
  fi
  echo "deploy    $path"
  "$GNOKEY" maketx addpkg \
    -pkgpath "$path" -pkgdir "$dir" \
    -gas-wanted "$GAS" -gas-fee "$FEE" -max-deposit "$DEPOSIT" \
    -broadcast -chainid "$CHAINID" -remote "$REMOTE" \
    "$KEY"
done

[[ ${TASTER_PREPARE:-0} == 1 ]] && exit 0
echo
echo "Submitted. Onyx parks new packages for review; check each path at"
echo "  https://gpas.onyx.testnets.gno.land"
echo "and only call a package deployed once GPAS shows it as passed."
