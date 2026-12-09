// Plain number and name formatting for headlines and verdict copy.
import { shortAddress, shortPath } from "./address.js";

export function group(n: bigint | number): string {
  const s = (typeof n === "bigint" ? n : BigInt(Math.round(n))).toString();
  const neg = s.startsWith("-");
  const digits = neg ? s.slice(1) : s;
  return (neg ? "-" : "") + digits.replace(/\B(?=(\d{3})+(?!\d))/g, ",");
}

export function amount(n: bigint, symbol: string): string {
  return `${group(n < 0n ? -n : n)} ${symbol}`;
}

/** A realm's short path, or a short address when no realm is known. */
export function who(address: string, realm?: string): string {
  return realm ? shortPath(realm) : shortAddress(address);
}

export function list(items: string[]): string {
  if (items.length <= 1) return items[0] ?? "";
  if (items.length === 2) return `${items[0]} and ${items[1]}`;
  return `${items.slice(0, -1).join(", ")} and ${items.at(-1)}`;
}

export const plural = (n: number, one: string, many = one + "s") => `${n} ${n === 1 ? one : many}`;

export function basename(file: string): string {
  return file.slice(file.lastIndexOf("/") + 1);
}
