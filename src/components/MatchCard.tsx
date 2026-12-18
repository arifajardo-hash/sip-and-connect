import { Avatar } from "./Avatar";
import { Card } from "./Card";
import { StateStamp } from "./Stamp";

/** Match reveal: the card pins in, then the MATCHED stamp thunks. */
export function MatchCard({ a, b, intro, from, stampTone, tilt = 1.5 }:
  { a: string; b: string; intro: string; from: string; stampTone?: "poppy" | "pine" | "sage" | "honey"; tilt?: number }) {
  return (
    <Card reveal tilt={tilt} className="stack" style={{ paddingTop: 36 }}>
      <div className="row" style={{ justifyContent: "space-between" }}>
        <div className="row" style={{ gap: 0 }}>
          <Avatar name={a} tone="pine" />
          <span style={{ marginLeft: -10 }}><Avatar name={b} tone="pine" /></span>
        </div>
        <StateStamp state="matched" tone={stampTone} delay=".6s" />
      </div>
      <p className="voice">{intro}</p>
      <p className="small muted">{from}</p>
    </Card>
  );
}
