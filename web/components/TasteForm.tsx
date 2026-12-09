"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { tastingHref } from "@/lib/b64";
import type { Example } from "@/lib/examples";
import styles from "./TasteForm.module.css";

const PLACEHOLDER = `gno.land/r/demo/bar.Pour(1)

or a gnoweb link: https://onyx.testnets.gno.land/r/demo/bar$help&func=Pour
or a transaction: {"type":"/vm.m_call","value":{…}}`;

export function TasteForm({ examples }: { examples: Example[] }) {
  const router = useRouter();
  const [input, setInput] = useState("");
  const [caller, setCaller] = useState("");
  const [send, setSend] = useState("");

  const go = (e: React.FormEvent) => {
    e.preventDefault();
    if (!input.trim()) return;
    router.push(tastingHref({ input: input.trim(), caller: caller.trim() || undefined, send: send.trim() || undefined }));
  };

  return (
    <form onSubmit={go} className={styles.form}>
      <label htmlFor="in" className="label">
        What are you about to sign?
      </label>
      <textarea
        id="in"
        rows={5}
        value={input}
        onChange={(e) => setInput(e.target.value)}
        placeholder={PLACEHOLDER}
        spellCheck={false}
        autoFocus
        onKeyDown={(e) => {
          if (e.key === "Enter" && (e.metaKey || e.ctrlKey)) go(e);
        }}
      />
      <div className={styles.options}>
        <div>
          <label htmlFor="as" className="label">
            As (optional)
          </label>
          <input id="as" value={caller} onChange={(e) => setCaller(e.target.value)} placeholder="g1… your address" spellCheck={false} />
        </div>
        <div>
          <label htmlFor="send" className="label">
            Attach (optional)
          </label>
          <input id="send" value={send} onChange={(e) => setSend(e.target.value)} placeholder="1000ugnot" spellCheck={false} />
        </div>
        <button type="submit" className="primary" disabled={!input.trim()}>
          Taste →
        </button>
      </div>

      <div className={styles.examples}>
        <span className="label">Or taste one of these</span>
        <ul>
          {examples.map((x) => (
            <li key={x.id}>
              {x.query ? (
                <a href={tastingHref(x.query)} className="button">
                  {x.label}
                </a>
              ) : (
                <button type="button" disabled title="Available once the specimens are deployed to Onyx">
                  {x.label}
                </button>
              )}
              <span className={styles.note}>{x.query ? x.note : `${x.note} (not deployed yet)`}</span>
            </li>
          ))}
        </ul>
      </div>
    </form>
  );
}
