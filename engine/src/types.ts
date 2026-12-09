// The one Finding union. The web registry, the MCP output schema and the
// verdict rules all read these types, so a finding means the same everywhere.

/** One RPC call that produced (part of) a finding. */
export interface Evidence {
  /** RPC method and ABCI path, e.g. "abci_query vm/qfile". */
  rpc: string;
  /** The params that were sent, decoded for humans (data as text). */
  params: Record<string, unknown>;
  /** A short excerpt of the raw response. */
  excerpt: string;
}

export type Level = "stop" | "fail" | "careful" | "ok" | "neutral";
export type Status = "pending" | "done" | "skipped" | "error";

export interface Coin {
  denom: string;
  amount: bigint;
}

// ---- per-kind data ---------------------------------------------------------

export interface TypedArg {
  name: string;
  type: string;
  value: string;
}

export type OrderData =
  | {
      msg: "call";
      caller: string;
      send: Coin[];
      pkgPath: string;
      func: string;
      args: TypedArg[];
      chainId: string;
      /** Set when the input named no caller and Taster picked a stand-in. */
      standIn: boolean;
    }
  | { msg: "send"; from: string; to: string; amount: Coin[]; chainId: string }
  | { msg: "run"; caller: string; chainId: string; files: string[] };

export type LineTag = "moves value" | "crosses realm" | "writes state" | "panics" | "emits";

export interface TaggedLine {
  line: number;
  tags: LineTag[];
  /** Short margin note, e.g. "crosses into backroom". */
  note: string;
  /** Realms this line calls into; the UI links them to plate entries. */
  realms: string[];
}

export interface SourceData {
  pkgPath: string;
  file: string;
  func: string;
  startLine: number;
  endLine: number;
  /** The function's lines, exactly as stored on chain. */
  lines: string[];
  tagged: TaggedLine[];
  gnowebUrl: string;
}

export interface PathEdge {
  from: string;
  to: string;
  func: string;
  file: string;
  line: number;
  depth: number;
}

export interface PathData {
  realms: string[];
  edges: PathEdge[];
  /** Calls Taster could not follow from source. */
  untraceable: { realm: string; file: string; line: number; expr: string }[];
  maxDepth: number;
}

export interface ChainEvent {
  type: string;
  pkgPath: string;
  attrs: Record<string, string>;
}

export interface DryRunData {
  ok: boolean;
  gasWanted: number;
  gasUsed: number;
  /** Lowest fee the chain accepts for gasUsed, in ugnot. */
  minFee: bigint;
  storage: { pkgPath: string; bytes: number; fee: string }[];
  events: ChainEvent[];
  returned: string;
  error?: { type: string; message: string; frames: { func: string; file: string; line: number }[] };
}

export interface PlateEntry {
  asset: string;
  /** Display symbol, e.g. "TAVERN" or "GNOT". */
  symbol: string;
  /** Signed change for the caller, in the asset's base unit. */
  delta: bigint;
  /** Where the outflow went, when known. */
  counterparties: { address: string; realm?: string; amount: bigint }[];
  basis: "events" | "measured";
}

export interface PlateData {
  entries: PlateEntry[];
  /** Outflows that reached a realm outside the traced path. */
  offPath: { address: string; realm?: string; asset: string; amount: bigint }[];
}

export interface MenuMismatch {
  kind: "OVERSPEND" | "UNDECLARED_CALL" | "UNKNOWN_DISH";
  detail: string;
}

export type MenuData =
  | { published: false; realm: string }
  | {
      published: true;
      realm: string;
      version: string;
      text: string;
      source: "Menu()" | "tastingroom";
      dish?: { func: string; maxSpend: { asset: string; max: bigint }[]; calls: string[]; note: string };
      mismatches: MenuMismatch[];
    };

export interface Door {
  door: "attached GNOT" | "allowance" | "origin-authorized token";
  open: boolean;
  detail: string;
  /** Allowance doors: how much more than this call needs. */
  excess?: bigint;
}

export interface DoorsData {
  doors: Door[];
}

export interface NotesData {
  notes: { by: string; finding: string; evidence: string }[];
}

export interface VerdictData {
  level: Level;
  title: string;
  sentence: string;
  /** The rule that fired, in plain words. */
  rule: string;
  couldNotCheck: string[];
}

export interface ErrorData {
  message: string;
}

// ---- the union -------------------------------------------------------------

interface Base<K extends string, D> {
  /** Stable within one tasting. */
  id: string;
  kind: K;
  status: Status;
  level?: Level;
  /** Narrowed per kind; undefined while pending or skipped. */
  data?: D;
  /** One sentence that states the point, with a number or a name in it. */
  headline: string;
  evidence: Evidence[];
  /** Ids of findings this one relies on. */
  because?: string[];
  /** Milliseconds from the start of the tasting. */
  at: number;
}

export type Finding =
  | Base<"order", OrderData>
  | Base<"source", SourceData>
  | Base<"path", PathData>
  | Base<"dryrun", DryRunData>
  | Base<"plate", PlateData>
  | Base<"menu", MenuData>
  | Base<"doors", DoorsData>
  | Base<"notes", NotesData>
  | Base<"verdict", VerdictData>;

export type FindingKind = Finding["kind"];

export const STAGES: readonly FindingKind[] = [
  "order",
  "source",
  "path",
  "dryrun",
  "plate",
  "menu",
  "doors",
  "notes",
  "verdict",
] as const;

/** The RPC surface the engine needs. Pass a live client or a fixture replayer. */
export interface Rpc {
  readonly chainId: string;
  readonly remote: string;
  abciQuery(path: string, data: Uint8Array | string): Promise<AbciResult>;
}

export interface AbciResult {
  /** ResponseBase.Error type, e.g. "/vm.InvalidPkgPathError"; null on success. */
  error: string | null;
  log: string;
  /** ResponseBase.Data, or the raw Value for .app/simulate. */
  data: Uint8Array;
  evidence: Evidence;
}
