import { num, shortPath } from "@/lib/format";
import type { WireData } from "@/lib/wire";
import styles from "../Tasting.module.css";

export function DryRunBody({ d }: { d: WireData<"dryrun"> }) {
  return (
    <>
      <dl className={styles.facts}>
        <dt className="label">Result</dt>
        <dd className="mono">{d.ok ? "succeeds" : "fails"}</dd>
        <dt className="label">Gas used</dt>
        <dd className="num">{num(d.gasUsed)}</dd>
        <dt className="label">Minimum fee</dt>
        <dd className="num">{num(d.minFee)} ugnot</dd>
        {d.storage.map((s, i) => (
          <StorageRow key={i} pkgPath={s.pkgPath} bytes={s.bytes} fee={s.fee} />
        ))}
        <dt className="label">Events</dt>
        <dd className="mono">{d.events.length ? d.events.map((e) => e.type).join(", ") : "none"}</dd>
        {d.returned.trim() && (
          <>
            <dt className="label">Returns</dt>
            <dd className="mono">{d.returned}</dd>
          </>
        )}
      </dl>
      {d.error && (
        <div className={styles.warn}>
          <p className="mono">{d.error.message}</p>
          {d.error.frames.length > 0 && (
            <ol>
              {d.error.frames.map((f, i) => (
                <li key={i} className="mono">
                  {f.func} <span className={styles.dim}>{shortPath(f.file)}:{f.line}</span>
                </li>
              ))}
            </ol>
          )}
        </div>
      )}
    </>
  );
}

function StorageRow({ pkgPath, bytes, fee }: { pkgPath: string; bytes: number; fee: string }) {
  return (
    <>
      <dt className="label">Storage</dt>
      <dd className="mono">
        {num(bytes, { sign: true })} bytes in {shortPath(pkgPath)}
        {fee && <span className={styles.dim}> · deposit {fee}</span>}
      </dd>
    </>
  );
}
