"use client";

import { useState } from "react";
import { curlFor } from "@/lib/format";
import type { Evidence } from "@/lib/wire";
import styles from "./Tasting.module.css";

/** The RPC calls behind a finding, each with a curl that reproduces it. */
export function Proof({ evidence, remote }: { evidence: Evidence[]; remote?: string }) {
  if (evidence.length === 0) return null;
  return (
    <details className={styles.proof}>
      <summary className="label">proof · {evidence.length === 1 ? "1 call" : `${evidence.length} calls`}</summary>
      <ol>
        {evidence.map((ev, i) => (
          <li key={i}>
            <p className="mono">
              {ev.rpc} <span className={styles.dim}>{String((ev.params as { data?: unknown }).data ?? "")}</span>
            </p>
            <pre className={styles.excerpt}>{ev.excerpt}</pre>
            {remote && <Curl text={curlFor(remote, ev)} />}
          </li>
        ))}
      </ol>
    </details>
  );
}

function Curl({ text }: { text: string }) {
  const [copied, setCopied] = useState(false);
  return (
    <div className={styles.curl}>
      <code>{text}</code>
      <button
        type="button"
        onClick={async () => {
          await navigator.clipboard.writeText(text);
          setCopied(true);
          setTimeout(() => setCopied(false), 1500);
        }}
      >
        {copied ? "copied" : "copy curl"}
      </button>
    </div>
  );
}
