import { Fragment } from "react";
import { useApp } from "../store";
import { LEGAL, type Block } from "../legal/content";
import { NavBar } from "../components/NavBar";

/** Plain text with any https link turned into a link. */
function Linked({ text }: { text: string }) {
  const parts = text.split(/(https:\/\/[^\s)]+)/g);
  return <>{parts.map((p, i) => (p.startsWith("https://") ? <a key={i} href={p} target="_blank" rel="noopener noreferrer">{p}</a> : <Fragment key={i}>{p}</Fragment>))}</>;
}

const BlockView = ({ b }: { b: Block }) =>
  typeof b === "string" ? <p><Linked text={b} /></p> : <ul>{b.list.map((li, i) => <li key={i}><Linked text={li} /></li>)}</ul>;

/** Privacy policy or terms, from the same text as the static pages in the build. */
export function Legal({ which }: { which: "privacy" | "terms" }) {
  const { account, go } = useApp();
  const doc = LEGAL[which];
  const other = which === "privacy" ? LEGAL.terms : LEGAL.privacy;
  return (
    <main className={`app legal ${account ? "has-tabs" : "no-tabs"}`}>
      <div style={{ marginTop: 26, display: "flex", gap: 10, flexWrap: "wrap" }}>
        <button type="button" className="pill small" onClick={() => go(account ? "profile" : "welcome")}>
          ← {account ? "Profile" : "Back"}
        </button>
        <button type="button" className="pill small" onClick={() => go(other.id)}>{other.title}</button>
      </div>
      <h1 className="display" style={{ margin: "26px 0 4px", fontSize: 32 }}>{doc.title}</h1>
      <p className="small muted" style={{ margin: "0 0 14px" }}>Last updated {doc.updated}</p>
      <article className="legal-body">
        <p><Linked text={doc.intro} /></p>
        {doc.sections.map((s) => (
          <section key={s.h}>
            <h2>{s.h}</h2>
            {s.body.map((b, i) => <BlockView key={i} b={b} />)}
          </section>
        ))}
      </article>
      {account && <NavBar />}
    </main>
  );
}
