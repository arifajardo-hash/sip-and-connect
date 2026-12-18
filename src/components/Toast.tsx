import { StateStamp, type StampState } from "./Stamp";

/** Confirmation: a small ticket slides in, then settles. */
export function Toast({ state = "met", children }: { state?: StampState; children: React.ReactNode }) {
  return (
    <div className="toast" role="status">
      <StateStamp state={state} delay=".25s" />
      <span>{children}</span>
    </div>
  );
}
