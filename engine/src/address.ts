// Realm addresses, derived the way gno.land does it:
// bech32("g", sha256("pkgPath:" + path)[:20])   (gnovm/pkg/gnolang/misc.go)
import { sha256 } from "@noble/hashes/sha256";
import { bech32 } from "@scure/base";

const enc = new TextEncoder();

export function realmAddress(pkgPath: string): string {
  const digest = sha256(enc.encode("pkgPath:" + pkgPath)).subarray(0, 20);
  return bech32.encode("g", bech32.toWords(digest));
}

export function isAddress(s: string): boolean {
  if (!/^g1[02-9ac-hj-np-z]{38}$/.test(s)) return false;
  try {
    bech32.decode(s as `${string}1${string}`);
    return true;
  } catch {
    return false;
  }
}

/** g1lv…8g7e: first 4 and last 4 characters after the prefix. */
export function shortAddress(a: string): string {
  return a.length > 12 ? `${a.slice(0, 4)}…${a.slice(-4)}` : a;
}

/** gno.land/r/g1abc…/specimens/sleight → r/…/specimens/sleight */
export function shortPath(p: string): string {
  const m = /^gno\.land\/([pr])\/(g1[0-9a-z]{38})\/(.+)$/.exec(p);
  if (m) return `${m[1]}/…/${m[3]}`;
  return p.replace(/^gno\.land\//, "");
}
