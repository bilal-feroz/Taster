import { shortPath } from "@/lib/format";
import type { WireData } from "@/lib/wire";
import styles from "../Tasting.module.css";

const ROW = 56;

/** The realms a call touches, as a vertical chain. */
export function PathBody({ d }: { d: WireData<"path"> }) {
  const h = d.realms.length * ROW;
  return (
    <div className={styles.path}>
      <svg width="24" height={h} viewBox={`0 0 24 ${h}`} aria-hidden="true" className={styles.spine}>
        {d.realms.map((_, i) => (
          <g key={i}>
            {i > 0 && <line x1="12" x2="12" y1={(i - 1) * ROW + 18} y2={i * ROW + 6} stroke="currentColor" strokeWidth="1" />}
            <circle cx="12" cy={i * ROW + 12} r={i === 0 ? 5 : 4} fill={i === 0 ? "currentColor" : "var(--paper)"} stroke="currentColor" />
          </g>
        ))}
      </svg>
      <ol className={styles.realms}>
        {d.realms.map((r, i) => {
          const out = d.edges.filter((e) => e.from === r);
          return (
            <li key={r} style={{ minHeight: ROW }}>
              <span className="mono" title={r}>
                {shortPath(r)}
              </span>
              {i === 0 && <span className={styles.dim}> · called</span>}
              {out.length > 0 && (
                <span className={styles.edges}>
                  {out.map((e, j) => (
                    <span key={j} className="mono">
                      → {shortPath(e.to).split("/").pop()}.{e.func} <span className={styles.dim}>{e.file}:{e.line}</span>
                    </span>
                  ))}
                </span>
              )}
            </li>
          );
        })}
      </ol>
      {d.untraceable.length > 0 && (
        <div className={styles.warn}>
          <p className="label">Cannot follow from source</p>
          <ul>
            {d.untraceable.map((u, i) => (
              <li key={i} className="mono">
                {u.expr} <span className={styles.dim}>{u.file}:{u.line}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
}
