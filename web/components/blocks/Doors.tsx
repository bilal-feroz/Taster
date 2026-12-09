import type { WireData } from "@/lib/wire";
import styles from "../Tasting.module.css";

export function DoorsBody({ d }: { d: WireData<"doors"> }) {
  return (
    <ul className={styles.doors}>
      {d.doors.map((door, i) => (
        <li key={i} data-open={door.open}>
          <span className="label">{door.door}</span>
          <span className="mono">{door.open ? "open" : "shut"}</span>
          <span>{door.detail}</span>
        </li>
      ))}
    </ul>
  );
}
