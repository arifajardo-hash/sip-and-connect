import type { CSSProperties } from "react";

/* Hand-drawn coffee doodles that float in the margins. Decorative only. */
const stroke = { stroke: "var(--ink)", strokeWidth: 2.5, strokeLinecap: "round", strokeLinejoin: "round" } as const;

function Bean() {
  return (
    <svg viewBox="0 0 60 60" fill="none" {...stroke}>
      <path d="M30 5c11 1 20 11 19 26-1 15-10 24-20 23C17 53 10 42 11 28 12 14 20 4 30 5z" fill="var(--honey)" />
      <path d="M31 8c-9 10 7 17-1 25s6 14-2 21" />
    </svg>
  );
}
function Heart() {
  return (
    <svg viewBox="0 0 60 60" fill="none" {...stroke}>
      <path d="M30 52C10 38 6 26 10 17c4-8 15-8 20 1 5-9 16-9 20-1 4 9 0 21-20 35z" fill="var(--poppy)" />
    </svg>
  );
}
function Steam() {
  return (
    <svg viewBox="0 0 40 70" fill="none" {...stroke}>
      <path d="M14 66c-9-10 9-16 0-27s9-16 2-30" />
      <path d="M29 60c-7-8 7-13 0-22" />
    </svg>
  );
}
function Ring() {
  return (
    <svg viewBox="0 0 120 120" fill="none" {...stroke} strokeWidth={4} opacity={0.55}>
      <path d="M60 10c28-1 50 20 50 49 0 29-21 50-51 50C31 109 10 88 10 60 11 31 31 11 60 10z" />
      <path d="M24 80c8 16 24 26 42 24" strokeWidth={2.5} />
    </svg>
  );
}

const items: { el: React.ReactNode; style: CSSProperties }[] = [
  { el: <Bean />, style: { top: 120, left: "4%", "--w": "54px", "--r": "-20deg", "--dur": "7s" } as CSSProperties },
  { el: <Heart />, style: { top: 190, right: "5%", "--w": "48px", "--r": "14deg", "--dur": "8s", "--dl": "-2s" } as CSSProperties },
  { el: <Steam />, style: { top: "46%", left: "3%", "--w": "36px", "--r": "-6deg", "--dur": "9s", "--dl": "-4s" } as CSSProperties },
  { el: <Ring />, style: { bottom: "14%", right: "4%", "--w": "72px", "--r": "8deg", "--dur": "10s", "--dl": "-1s" } as CSSProperties },
  { el: <Bean />, style: { bottom: "12%", left: "7%", "--w": "42px", "--r": "32deg", "--dur": "6.5s", "--dl": "-3s" } as CSSProperties },
];

export function Doodles() {
  return (
    <div className="doodles" aria-hidden="true">
      {items.map((d, i) => (
        <div key={i} className="doodle" style={d.style}>{d.el}</div>
      ))}
    </div>
  );
}
