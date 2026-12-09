import { num, shortAddress } from "@/lib/format";
import type { WireData } from "@/lib/wire";
import styles from "../Tasting.module.css";

const coins = (c: { denom: string; amount: string }[]) => (c.length ? c.map((x) => `${num(x.amount)} ${x.denom}`).join(", ") : "nothing");

export function OrderBody({ d }: { d: WireData<"order"> }) {
  if (d.msg === "send") {
    return (
      <dl className={styles.facts}>
        <dt className="label">Network</dt>
        <dd className="mono">{d.chainId}</dd>
        <dt className="label">From</dt>
        <dd className="mono" title={d.from}>{shortAddress(d.from)}</dd>
        <dt className="label">To</dt>
        <dd className="mono" title={d.to}>{shortAddress(d.to)}</dd>
        <dt className="label">Amount</dt>
        <dd className="mono">{coins(d.amount)}</dd>
      </dl>
    );
  }
  if (d.msg === "run") {
    return (
      <dl className={styles.facts}>
        <dt className="label">Network</dt>
        <dd className="mono">{d.chainId}</dd>
        <dt className="label">Files</dt>
        <dd className="mono">{d.files.join(", ") || "none"}</dd>
      </dl>
    );
  }
  return (
    <dl className={styles.facts}>
      <dt className="label">Network</dt>
      <dd className="mono">{d.chainId}</dd>
      <dt className="label">Realm</dt>
      <dd className="mono">{d.pkgPath}</dd>
      <dt className="label">Function</dt>
      <dd className="mono">
        {d.func}({d.args.map((a) => a.name).join(", ")})
      </dd>
      {d.args.map((a) => (
        <Arg key={a.name} name={a.name} type={a.type} value={a.value} />
      ))}
      <dt className="label">As</dt>
      <dd className="mono" title={d.caller}>
        {shortAddress(d.caller)}
        {d.standIn && <span className={styles.dim}> · stand-in: the input named no caller</span>}
      </dd>
      <dt className="label">Attach</dt>
      <dd className="mono">{coins(d.send)}</dd>
    </dl>
  );
}

function Arg({ name, type, value }: { name: string; type: string; value: string }) {
  const shown = /^g1[0-9a-z]{38}$/.test(value) ? shortAddress(value) : value === "" ? '""' : value;
  return (
    <>
      <dt className="label">· {name}</dt>
      <dd className="mono" title={value}>
        {shown} <span className={styles.dim}>{type}</span>
      </dd>
    </>
  );
}
