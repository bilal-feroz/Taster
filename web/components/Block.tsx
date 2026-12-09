"use client";

import { useEffect, useState } from "react";
import { seconds } from "@/lib/format";
import type { WireFinding } from "@/lib/wire";
import { Proof } from "./Proof";
import styles from "./Tasting.module.css";

const LEVEL_WORD: Record<string, string> = { stop: "stop", fail: "fails", careful: "careful", ok: "ok", neutral: "" };

/** One finding: mono label, headline, body, proof. */
export function Block({ f, remote, children }: { f: WireFinding; remote?: string; children?: React.ReactNode }) {
  const level = f.status === "error" ? "stop" : (f.level ?? "neutral");
  return (
    <section className={`row print ${styles.block}`} data-level={level} aria-labelledby={`h-${f.id}`}>
      <div className={styles.side}>
        <span className="label">{f.kind}</span>
        <span className={`label ${styles.lvl}`}>{f.status === "error" ? "error" : LEVEL_WORD[level]}</span>
        <span className={`label ${styles.dim}`}>{seconds(f.at)}</span>
      </div>
      <div className={styles.main}>
        <h2 id={`h-${f.id}`} className={f.kind === "verdict" && f.status === "done" ? "sr-only" : styles.headline}>
          {f.headline}
        </h2>
        {f.status === "done" && children}
        <Proof evidence={f.evidence} remote={remote} />
      </div>
    </section>
  );
}

/** A finding still working: one mono line with a ticking counter. */
export function Pending({ f }: { f: WireFinding }) {
  const [ms, setMs] = useState(0);
  useEffect(() => {
    const t0 = performance.now();
    const id = setInterval(() => setMs(performance.now() - t0), 100);
    return () => clearInterval(id);
  }, []);
  return (
    <div className={`row ${styles.pending}`} aria-hidden="true">
      <span className="label">{f.kind}</span>
      <span className="mono">
        {f.status === "pending" ? f.headline : "Printing"} · {seconds(ms)}
      </span>
    </div>
  );
}

/** A stage that did not run, said in one line. */
export function Skipped({ f }: { f: WireFinding }) {
  return (
    <div className={`row print ${styles.skipped}`}>
      <span className="label">{f.kind}</span>
      <span className={styles.dim}>{f.headline}</span>
    </div>
  );
}
