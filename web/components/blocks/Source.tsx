"use client";

import type { WireData } from "@/lib/wire";
import styles from "../Tasting.module.css";

const GLYPH: Record<string, string> = {
  "moves value": "§",
  "crosses realm": "→",
  "writes state": "·",
  panics: "×",
  emits: "·",
};

export interface Link {
  realms: Set<string>;
  set(realms: string[] | null): void;
}

/** The called function as stored on chain, with tagged lines in the gutter. */
export function SourceBody({ d, link }: { d: WireData<"source">; link: Link }) {
  const tags = new Map(d.tagged.map((t) => [t.line, t]));
  return (
    <div className={styles.source}>
      <p className={styles.caption}>
        <span className="mono">
          {d.file}:{d.startLine}–{d.endLine}
        </span>{" "}
        ·{" "}
        <a href={d.gnowebUrl} target="_blank" rel="noreferrer">
          open on gnoweb
        </a>
      </p>
      <ol className={styles.code} start={d.startLine} aria-label={`${d.func} source`}>
        {d.lines.map((text, i) => {
          const n = d.startLine + i;
          const t = tags.get(n);
          const realms = t ? (t.realms.length ? t.realms : [d.pkgPath]) : [];
          const lit = realms.some((r) => link.realms.has(r));
          const cls = [styles.line, t?.tags.includes("moves value") ? styles.moves : "", t ? styles.tagged : "", lit ? styles.lit : ""].join(" ");
          const body = (
            <>
              <span className={styles.ln}>{n}</span>
              <span className={styles.glyph} aria-hidden="true">
                {t ? t.tags.map((x) => GLYPH[x]).join("") : ""}
              </span>
              <code>{text || " "}</code>
              {t && <span className={styles.lnote}>{t.tags.includes("moves value") || t.tags.includes("crosses realm") ? t.note : t.tags.join(", ")}</span>}
            </>
          );
          return (
            <li key={n} className={cls}>
              {t && (t.tags.includes("moves value") || t.tags.includes("crosses realm")) ? (
                <button
                  type="button"
                  className={styles.linebtn}
                  aria-pressed={lit}
                  aria-label={`Line ${n}: ${t.tags.join(", ")}. ${t.note}. Highlight what it moves.`}
                  onClick={() => link.set(lit ? null : realms)}
                >
                  {body}
                </button>
              ) : (
                <div className={styles.linebtn}>{body}</div>
              )}
            </li>
          );
        })}
      </ol>
      <p className={`label ${styles.legend}`}>§ moves value · → crosses into a realm · · writes state or emits · × panics</p>
    </div>
  );
}
