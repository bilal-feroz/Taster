"use client";

import { num, shortAddress, shortPath } from "@/lib/format";
import type { WireData } from "@/lib/wire";
import styles from "../Tasting.module.css";
import type { Link } from "./Source";

type Entry = WireData<"plate">["entries"][number];

/** You give / you get, per asset, read from the dry run's events. */
export function PlateBody({ d, link }: { d: WireData<"plate">; link: Link }) {
  const give = d.entries.filter((e) => e.delta.startsWith("-"));
  const get = d.entries.filter((e) => !e.delta.startsWith("-") && e.delta !== "0");
  return (
    <div className={styles.plate}>
      <Column title="You give" entries={give} link={link} />
      <Column title="You get" entries={get} link={link} />
      {d.offPath.length > 0 && (
        <div className={`${styles.warn} ${styles.full}`}>
          <p className="label">Leaves the traced path</p>
          <ul>
            {d.offPath.map((o, i) => (
              <li key={i} className="mono">
                {num(o.amount)} {o.asset === "ugnot" ? "ugnot" : shortPath(o.asset)} → {o.realm ? shortPath(o.realm) : shortAddress(o.address)}
              </li>
            ))}
          </ul>
        </div>
      )}
      <p className={`label ${styles.full} ${styles.dim}`}>from events · value that moves without an event is not shown</p>
    </div>
  );
}

function Column({ title, entries, link }: { title: string; entries: Entry[]; link: Link }) {
  return (
    <div>
      <p className="label">{title}</p>
      {entries.length === 0 ? (
        <p className={`mono ${styles.dim}`}>nothing</p>
      ) : (
        <ul className={styles.entries}>
          {entries.map((e) => {
            const realms = [e.asset, ...e.counterparties.map((c) => c.realm).filter((r): r is string => !!r)];
            const lit = realms.some((r) => link.realms.has(r));
            return (
              <li key={e.asset}>
                <button
                  type="button"
                  className={`${styles.entry} ${lit ? styles.lit : ""}`}
                  aria-pressed={lit}
                  onClick={() => link.set(lit ? null : realms)}
                  title={e.asset}
                >
                  <span className="num">{num(e.delta, { sign: true })}</span>
                  <span className="mono">{e.symbol}</span>
                  {e.counterparties.map((c) => (
                    <span key={c.address} className={`mono ${styles.dim}`}>
                      → {c.realm ? shortPath(c.realm) : shortAddress(c.address)}
                    </span>
                  ))}
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}
