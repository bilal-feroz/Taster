"use client";

import { useEffect, useState } from "react";
import type { TasteQuery } from "./b64";
import { toB64url } from "./b64";
import type { FindingKind, Meta, WireFinding } from "./wire";

export interface TastingState {
  meta?: Meta;
  findings: Partial<Record<FindingKind, WireFinding>>;
  fatal?: string;
  done: boolean;
}

/** Streams /api/taste and keeps the latest state of every finding. */
export function useTasting(q: TasteQuery, run: number): TastingState {
  const [state, setState] = useState<TastingState>({ findings: {}, done: false });

  useEffect(() => {
    const ctrl = new AbortController();
    setState({ findings: {}, done: false });
    const params = new URLSearchParams({ in: toB64url(q.input) });
    if (q.caller) params.set("as", q.caller);
    if (q.send) params.set("send", q.send);

    (async () => {
      const res = await fetch(`/api/taste?${params}`, { signal: ctrl.signal, cache: "no-store" });
      if (!res.ok || !res.body) {
        const why = await res.text().catch(() => "");
        setState((s) => ({ ...s, fatal: `The tasting service answered ${res.status}. ${why}`.trim(), done: true }));
        return;
      }
      const reader = res.body.pipeThrough(new TextDecoderStream()).getReader();
      let buf = "";
      for (;;) {
        const { value, done } = await reader.read();
        if (done) break;
        buf += value;
        let nl: number;
        while ((nl = buf.indexOf("\n")) >= 0) {
          const line = buf.slice(0, nl);
          buf = buf.slice(nl + 1);
          if (!line.trim()) continue;
          const msg = JSON.parse(line) as { meta?: Meta; fatal?: string } & Partial<WireFinding>;
          setState((s) => {
            if (msg.meta) return { ...s, meta: msg.meta };
            if (msg.fatal) return { ...s, fatal: msg.fatal };
            const f = msg as WireFinding;
            return { ...s, findings: { ...s.findings, [f.kind]: f } };
          });
        }
      }
      setState((s) => ({ ...s, done: true }));
    })().catch((e: unknown) => {
      if (!ctrl.signal.aborted) setState((s) => ({ ...s, fatal: e instanceof Error ? e.message : String(e), done: true }));
    });

    return () => ctrl.abort();
  }, [q.input, q.caller, q.send, run]);

  return state;
}
