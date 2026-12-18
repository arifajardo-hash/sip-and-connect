import { useId } from "react";

const BODY = "M5.2 9.6c-.1 3.9.4 8.6 3.4 9.7 1.6.5 3.1.5 4.6 0 3-1.1 3.5-5.8 3.3-9.7-4-.5-7.3-.4-11.3 0z";
const HANDLE = "M16.6 10.8c2.6-.5 3.7 1.4 2.9 3.2-.5 1.1-1.6 1.7-3.2 1.9";

/** A cup that fills with honey as the progress indicator for longer operations. value is 0 to 1. */
export function CupProgress({ value, size = 64, label }: { value: number; size?: number; label?: string }) {
  const id = useId().replace(/:/g, "");
  const v = Math.min(1, Math.max(0, value));
  return (
    <div className="cup-progress" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(v * 100)} aria-label={label ?? "Progress"}>
      <svg width={size} height={size} viewBox="0 0 24 24" color="var(--ink)" aria-hidden="true">
        <clipPath id={id}><path d={BODY} /></clipPath>
        <g clipPath={`url(#${id})`}><rect className="cup-progress-fill" x="4" y="9" width="14" height="11" fill="var(--honey)" style={{ translate: `0 ${(1 - v) * 11}px` }} /></g>
        <g fill="none" stroke="currentColor" strokeWidth="1.3" strokeLinecap="round" strokeLinejoin="round"><path d={BODY} /><path d={HANDLE} /></g>
      </svg>
    </div>
  );
}
