import { TasteForm } from "@/components/TasteForm";
import { EXAMPLES } from "@/lib/examples";
import styles from "./page.module.css";

export default function Home() {
  return (
    <div className="row">
      <aside className={styles.margin}>
        <p className="label">How it works</p>
        <ol className={styles.steps}>
          <li>Reads the realm&apos;s source from the chain</li>
          <li>Traces every realm it crosses</li>
          <li>Runs it on Onyx without committing</li>
          <li>Compares the plate to the realm&apos;s menu</li>
        </ol>
      </aside>
      <section>
        <h1 className={`serif ${styles.title}`}>Taste every Gno transaction before you sign it.</h1>
        <p className={styles.lede}>
          Paste a transaction, a gnoweb link or a realm call. Taster shows the lines of code it will run, the realms it touches, what
          leaves your account and what arrives, and whether that matches what the realm promised.
        </p>
        <TasteForm examples={EXAMPLES} />
      </section>
    </div>
  );
}
