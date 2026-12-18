/** A coffee-cup stain: part of the paper. Faint ring for section markers, bullets and behind callouts. */
export function CoffeeRing({ size = 160, className = "", style }: { size?: number; className?: string; style?: React.CSSProperties }) {
  return (
    <svg className={`stain ${className}`.trim()} width={size} height={size} viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeLinecap="round" aria-hidden="true" style={style}>
      <path d="M60 10c28-1 50 20 50 49 0 29-21 50-51 50C31 109 10 88 10 60 11 31 31 11 60 10z" strokeWidth="5" opacity=".9" />
      <path d="M22 78c8 18 26 28 44 26" strokeWidth="2.5" opacity=".7" />
      <path d="M64 15c22 2 38 17 42 38" strokeWidth="1.8" opacity=".6" />
    </svg>
  );
}

/** Inline ring used as a bullet. */
export function RingBullet() {
  return <svg className="ring-bullet" width="14" height="14" viewBox="0 0 120 120" fill="none" stroke="currentColor" strokeWidth="12" aria-hidden="true"><path d="M60 12c27-1 48 20 48 47 0 28-20 49-49 49C32 108 12 87 12 60 13 32 32 13 60 12z" /></svg>;
}
