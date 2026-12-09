// Findings as they arrive over /api/taste: the engine's types with every
// bigint turned into a decimal string (engine jsonReplacer).
import type { Evidence, Finding, FindingKind } from "@taster/engine";

export type Wire<T> = T extends bigint
  ? string
  : T extends (infer U)[]
    ? Wire<U>[]
    : T extends object
      ? { [K in keyof T]: Wire<T[K]> }
      : T;

export type WireFinding = Wire<Finding>;
export type WireOf<K extends FindingKind> = Extract<WireFinding, { kind: K }>;
export type WireData<K extends FindingKind> = NonNullable<WireOf<K>["data"]>;
export type { Evidence, FindingKind };

export interface Meta {
  remote: string;
  chainId: string;
  gnoweb: string;
}

export const STAGES: FindingKind[] = ["order", "source", "path", "dryrun", "plate", "menu", "doors", "notes", "verdict"];
