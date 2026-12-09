"use client";

import { useEffect, useMemo, useState } from "react";
import type { TasteQuery } from "@/lib/b64";
import { useTasting } from "@/lib/useTasting";
import { STAGES, type WireData, type WireFinding, type WireOf } from "@/lib/wire";
import { Block, Pending, Skipped } from "./Block";
import { DoorsBody } from "./blocks/Doors";
import { DryRunBody } from "./blocks/DryRun";
import { MenuBody } from "./blocks/Menu";
import { OrderBody } from "./blocks/Order";
import { PathBody } from "./blocks/Path";
import { PlateBody } from "./blocks/Plate";
import { SourceBody, type Link } from "./blocks/Source";
import { VerdictBody } from "./blocks/Verdict";
import styles from "./Tasting.module.css";

const PRINT_MS = 200;

export function Tasting({ query }: { query: TasteQuery }) {
  const [run, setRun] = useState(0);
  const { meta, findings, fatal, done } = useTasting(query, run);
  const [revealed, setRevealed] = useState(0);
  const [linked, setLinked] = useState<Set<string>>(new Set());

  // Completed blocks print top-down, one at a time.
  useEffect(() => setRevealed(0), [run]);
  useEffect(() => {
    const k = STAGES[revealed];
    const f = k && findings[k];
    if (!f || f.status === "pending") return;
    const reduce = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    const t = setTimeout(() => setRevealed((r) => r + 1), reduce ? 0 : PRINT_MS);
    return () => clearTimeout(t);
  }, [revealed, findings]);

  const link: Link = useMemo(() => ({ realms: linked, set: (r) => setLinked(new Set(r ?? [])) }), [linked]);
  const verdict = revealed >= STAGES.length ? (findings.verdict as WireOf<"verdict"> | undefined) : undefined;
  const replay = () => {
    setLinked(new Set());
    setRun((r) => r + 1);
  };

  return (
    <div className={styles.tasting}>
      <div className={styles.pin} data-level={verdict?.level ?? "pending"} aria-live="polite">
        {verdict?.data ? (
          <p>
            <strong>{verdict.data.title}.</strong> {verdict.data.sentence}
          </p>
        ) : verdict?.status === "error" ? (
          <p>
            <strong>Could not decide.</strong> {verdict.headline}
          </p>
        ) : (
          <p className="mono">{done ? "Tasting finished." : "Tasting…"}</p>
        )}
      </div>

      <details className={styles.input}>
        <summary className="label">input</summary>
        <pre className={styles.excerpt}>{query.input}</pre>
        {query.caller && <p className="mono">as {query.caller}</p>}
        {query.send && <p className="mono">attach {query.send}</p>}
      </details>

      {fatal && (
        <div className={styles.warn} role="alert">
          <p className="mono">{fatal}</p>
        </div>
      )}

      {STAGES.map((k, i) => {
        const f = findings[k];
        if (!f) return null;
        if (i >= revealed) return i === revealed || f.status === "pending" ? <Pending key={k} f={f} /> : null;
        if (f.status === "skipped") return <Skipped key={k} f={f} />;
        return (
          <Block key={k} f={f} remote={meta?.remote}>
            {body(f, findings, link, replay)}
          </Block>
        );
      })}
    </div>
  );
}

function body(f: WireFinding, all: Partial<Record<WireFinding["kind"], WireFinding>>, link: Link, replay: () => void) {
  switch (f.kind) {
    case "order":
      return f.data && <OrderBody d={f.data} />;
    case "source":
      return f.data && <SourceBody d={f.data} link={link} />;
    case "path":
      return f.data && <PathBody d={f.data} />;
    case "dryrun":
      return f.data && <DryRunBody d={f.data} />;
    case "plate":
      return f.data && <PlateBody d={f.data} link={link} />;
    case "menu":
      return f.data && <MenuBody d={f.data} plate={all.plate as WireOf<"plate">} path={all.path as WireOf<"path">} />;
    case "doors":
      return f.data && <DoorsBody d={f.data} />;
    case "verdict":
      return f.data && <VerdictBody d={f.data as WireData<"verdict">} findings={all} onReplay={replay} />;
    default:
      return null;
  }
}
