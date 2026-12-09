"use client";

import { useState } from "react";
import { STAGES, type FindingKind, type WireData, type WireFinding } from "@/lib/wire";
import styles from "../Tasting.module.css";

export function report(findings: Partial<Record<FindingKind, WireFinding>>, href: string): string {
  const v = findings.verdict?.data as WireData<"verdict"> | undefined;
  const lines = [`Taster · ${v?.title ?? "tasting"}`, v?.sentence ?? "", v?.rule ?? "", ""];
  for (const k of STAGES) {
    const f = findings[k];
    if (f && k !== "verdict") lines.push(`${k.padEnd(8)}${f.status === "done" ? "" : `[${f.status}] `}${f.headline}`);
  }
  if (v?.couldNotCheck.length) lines.push("", "Not checked:", ...v.couldNotCheck.map((c) => `- ${c}`));
  lines.push("", href);
  return lines.join("\n");
}

export function VerdictBody({
  d,
  findings,
  onReplay,
}: {
  d: WireData<"verdict">;
  findings: Partial<Record<FindingKind, WireFinding>>;
  onReplay: () => void;
}) {
  const [copied, setCopied] = useState<string | null>(null);
  const copy = async (what: string, text: string) => {
    await navigator.clipboard.writeText(text);
    setCopied(what);
    setTimeout(() => setCopied(null), 1500);
  };
  return (
    <div className={styles.verdict} data-level={d.level}>
      <p className={`serif ${styles.sentence}`}>{d.sentence}</p>
      <p className={`label ${styles.rulename}`}>{d.rule}</p>
      <div className={styles.actions}>
        <button type="button" onClick={() => copy("report", report(findings, window.location.href))}>
          {copied === "report" ? "copied" : "Copy report"}
        </button>
        <button type="button" onClick={() => copy("link", window.location.href)}>
          {copied === "link" ? "copied" : "Copy link"}
        </button>
        <button type="button" onClick={onReplay}>
          Replay
        </button>
        <button type="button" disabled title="Tasting notes are not part of this build yet">
          File a note
        </button>
      </div>
      {d.couldNotCheck.length > 0 && (
        <div className={styles.notchecked}>
          <p className="label">Not checked</p>
          <ul>
            {d.couldNotCheck.map((c, i) => (
              <li key={i}>{c}</li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
