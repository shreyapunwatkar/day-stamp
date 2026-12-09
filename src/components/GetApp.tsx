import { useEffect, useState } from "react";
import { canHost, isIOS, useInstall } from "../lib/install";

/** "Get the app": installs day.stamp on the phone's home screen, no app store. Hidden once installed. */
export function GetApp() {
  const { installed, install } = useInstall();
  const [steps, setSteps] = useState(false);
  useEffect(() => {
    if (!steps) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSteps(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steps]);
  if (installed) return null;
  const ios = isIOS();
  return (
    <>
      <button type="button" className="btn get-app block" onClick={async () => { if (!(await install())) setSteps(true); }}>
        <img src="icon-small.svg" alt="" width={26} height={26} />
        Get the app
      </button>
      {steps && (
        <>
          <div className="scrim" onClick={() => setSteps(false)} />
          <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="getapp-title">
            <div className="handle" />
            <div className="head">
              <h2 id="getapp-title" className="serif">Get the app</h2>
              <button type="button" className="pill" onClick={() => setSteps(false)}>Close</button>
            </div>
            <p className="small muted" style={{ margin: "6px 2px 14px", lineHeight: 1.5 }}>
              Free, no app store. It opens full screen from its own icon.
            </p>
            <ol className="get-steps">
              {ios ? (
                <>
                  <li>Open this page in <b>Safari</b>.</li>
                  <li>Tap <b>Share</b> (the square with an arrow).</li>
                  <li>Tap <b>Add to Home Screen</b>, then <b>Add</b>.</li>
                </>
              ) : (
                <>
                  <li>Open this page in <b>Chrome</b>.</li>
                  <li>Tap the <b>⋮</b> menu at the top right.</li>
                  <li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>
                </>
              )}
            </ol>
            {!canHost() && (
              <p className="small muted" style={{ margin: "14px 2px 0" }}>
                This is a preview. Install works from the day.stamp website link.
              </p>
            )}
          </section>
        </>
      )}
    </>
  );
}
