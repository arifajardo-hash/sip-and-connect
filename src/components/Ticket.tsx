import type { CSSProperties } from "react";

/** Tear-off ticket with side notches. For anything schedule- or round-related. */
export function Ticket({ tilt = 0, className = "", children }: { tilt?: number; className?: string; children: React.ReactNode }) {
  return (
    <div className="ticket-wrap" style={{ "--tilt": `${tilt}deg` } as CSSProperties}>
      <div className={`ticket ${className}`.trim()}>{children}</div>
    </div>
  );
}

/** Dashed tear line between the main body and the stub. */
export function TearLine() {
  return <div className="tear-line" aria-hidden="true" />;
}
