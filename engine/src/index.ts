export * from "./types.js";
export { taste, type TasteOptions } from "./stream.js";
export { httpRpc, fixtureRpc, recordingRpc, curlFor, ONYX, type FixtureFile } from "./rpc.js";
export { decodeInput, DecodeError, parseCoins, formatCoins, type Message } from "./decode.js";
export { parseMenu, menuString, compare, type Menu, type Observed, type Mismatch } from "./menu.js";
export { readMenu } from "./menus.js";
export { realmAddress, shortAddress, shortPath, isAddress } from "./address.js";
export { STAND_IN } from "./order.js";
export { goParser, type ParserOptions } from "./parse.js";

/** JSON.stringify replacer: bigints become decimal strings. */
export function jsonReplacer(_key: string, value: unknown): unknown {
  return typeof value === "bigint" ? value.toString() : value;
}
