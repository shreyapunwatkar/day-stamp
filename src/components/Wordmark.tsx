/** The app's name, day.stamp: "day" in bold, a yellow dot, "stamp" in the serif italic. */
export const APP_NAME = "day.stamp";

export function Wordmark({ size = 22 }: { size?: number }) {
  return (
    <span className="wordmark" style={{ fontSize: size }} aria-label={APP_NAME} role="img">
      <span aria-hidden>day</span><span className="dot" aria-hidden>.</span><em aria-hidden>stamp</em>
    </span>
  );
}
