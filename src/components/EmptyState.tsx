import { Card } from "./Card";
import { CoffeeRing } from "./CoffeeRing";

/** Empty states invite. */
export function EmptyState({ title, body, action, tilt = -1 }: { title: string; body?: string; action?: React.ReactNode; tilt?: number }) {
  return (
    <Card tilt={tilt} pin="tape" tape="mist" className="stack empty-state">
      <CoffeeRing size={110} className="stain-inline" />
      <h3>{title}</h3>
      {body && <p className="muted">{body}</p>}
      {action}
    </Card>
  );
}
