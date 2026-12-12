import { useEffect, useState } from "react";
import { canHost, isChrome, isIOS, useInstall } from "../lib/install";

/** "Get the app": installs day.stamp on the phone's home screen, no app store. Hidden once installed. */
export function GetApp() {
  const { installed, install, onPhone } = useInstall();
  const [waiting, setWaiting] = useState(false);
  const [steps, setSteps] = useState(false);
  useEffect(() => {
    if (!steps) return;
    const onKey = (e: KeyboardEvent) => e.key === "Escape" && setSteps(false);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [steps]);
  if (installed) return null;
  const ios = isIOS();
  const chrome = isChrome();
  return (
    <>
      <button
        type="button"
        className="btn get-app block"
        disabled={waiting}
        onClick={async () => {
          setWaiting(true);
          const done = await install();
          setWaiting(false);
          if (!done) setSteps(true);
        }}
      >
        <img src="icon-small.svg" alt="" width={26} height={26} />
        {waiting ? "Opening install…" : onPhone ? "Open the app" : "Get the app"}
      </button>
      {steps && (
        <>
          <div className="scrim" onClick={() => setSteps(false)} />
          <section className="sheet" role="dialog" aria-modal="true" aria-labelledby="getapp-title">
            <div className="handle" />
            <div className="head">
              <h2 id="getapp-title" className="serif">{onPhone ? "Already on your phone" : "Get the app"}</h2>
              <button type="button" className="pill" onClick={() => setSteps(false)}>Close</button>
            </div>
            {onPhone ? (
              <>
                <p className="small muted" style={{ margin: "6px 2px 14px", lineHeight: 1.5 }}>
                  day.stamp is already installed, so there is nothing to install again.
                </p>
                <ol className="get-steps">
                  <li>Open it from the <b>day.stamp</b> icon on your home screen.</li>
                  <li>Or in Chrome, tap <b>⋮</b> and then <b>Open in app</b>.</li>
                </ol>
              </>
            ) : (
              <>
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
                      {!chrome && <li>Open this page in <b>Chrome</b>.</li>}
                      <li>Tap the <b>⋮</b> menu at the top right.</li>
                      <li>Tap <b>Install app</b> or <b>Add to Home screen</b>.</li>
                    </>
                  )}
                </ol>
                {chrome && !ios && (
                  <p className="small muted" style={{ margin: "12px 2px 0", lineHeight: 1.5 }}>
                    If you don't see Install app, day.stamp may already be on your phone: look for its icon.
                  </p>
                )}
              </>
            )}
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
