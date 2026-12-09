import { num, shortPath } from "@/lib/format";
import type { WireData, WireOf } from "@/lib/wire";
import styles from "../Tasting.module.css";

/** Menu says / plate shows. */
export function MenuBody({ d, plate, path }: { d: WireData<"menu">; plate?: WireOf<"plate">; path?: WireOf<"path"> }) {
  if (!d.published) {
    return (
      <p className={styles.dim}>
        A realm publishes a menu by exporting <code>func Menu() string</code> built with <code>p/menu</code>, or by registering it in the
        Tasting Room. Without one, Taster can show what the call does but not whether the realm promised it.
      </p>
    );
  }
  const taken = (plate?.data?.entries ?? []).filter((e) => e.delta.startsWith("-"));
  const called = path?.data?.realms.slice(1) ?? [];
  const dish = d.dish;
  return (
    <div>
      {dish ? (
        <table className={styles.compare}>
          <thead>
            <tr>
              <th className="label" scope="col"></th>
              <th className="label" scope="col">
                Menu says
              </th>
              <th className="label" scope="col">
                Plate shows
              </th>
            </tr>
          </thead>
          <tbody>
            {[...new Set([...dish.maxSpend.map((l) => l.asset), ...taken.map((e) => e.asset)])].map((asset) => {
              const lim = dish.maxSpend.find((l) => l.asset === asset);
              const took = taken.find((e) => e.asset === asset);
              const sym = took?.symbol ?? (asset === "ugnot" ? "ugnot" : shortPath(asset));
              const over = took && BigInt(took.delta.slice(1)) > BigInt(lim?.max ?? "0");
              return (
                <tr key={asset} className={over ? styles.bad : ""}>
                  <th scope="row" className="label">
                    takes at most
                  </th>
                  <td className="num">{lim ? `${num(lim.max)} ${sym}` : "—"}</td>
                  <td className="num">{took ? `${num(took.delta.slice(1))} ${sym}` : "nothing"}</td>
                </tr>
              );
            })}
            {[...new Set([...dish.calls, ...called])].map((r) => {
              const declared = dish.calls.includes(r) || r === d.realm;
              const crossed = called.includes(r);
              return (
                <tr key={r} className={crossed && !declared ? styles.bad : ""}>
                  <th scope="row" className="label">
                    calls
                  </th>
                  <td className="mono">{declared ? shortPath(r) : "—"}</td>
                  <td className="mono">{crossed ? shortPath(r) : "—"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      ) : null}
      {dish?.note && <p className={styles.dim}>“{dish.note}”</p>}
      {d.mismatches.length > 0 && (
        <ul className={styles.mismatches}>
          {d.mismatches.map((m, i) => (
            <li key={i} className="mono">
              {m.kind} · {m.detail}
            </li>
          ))}
        </ul>
      )}
      <details className={styles.proof}>
        <summary className="label">
          menu v{d.version} · from {d.source}
        </summary>
        <pre className={styles.excerpt}>{d.text}</pre>
      </details>
    </div>
  );
}
