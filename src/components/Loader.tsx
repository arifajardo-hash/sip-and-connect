import { useId } from "react";

/* Hand-inked cup geometry (24px box, same as icons/Cup). Origin is re-centred per use. */
const BODY = "M5.2 9.6c-.1 3.9.4 8.6 3.4 9.7 1.6.5 3.1.5 4.6 0 3-1.1 3.5-5.8 3.3-9.7-4-.5-7.3-.4-11.3 0z";
const HANDLE = "M16.6 10.8c2.6-.5 3.7 1.4 2.9 3.2-.5 1.1-1.6 1.7-3.2 1.9";
const ink = { fill: "none", stroke: "currentColor", strokeWidth: 2.2, strokeLinecap: "round", strokeLinejoin: "round", vectorEffect: "non-scaling-stroke" } as const;

function CupGlyph() {
  return (<><path d={BODY} {...ink} /><path d={HANDLE} {...ink} /></>);
}

function Spark({ x, y, className }: { x: number; y: number; className: string }) {
  return (
    <g className={className} style={{ transformOrigin: `${x}px ${y}px` }} stroke="var(--poppy)" strokeWidth="2.4" strokeLinecap="round" fill="none">
      <path d={`M${x} ${y - 10}v-8M${x - 9} ${y - 6}l-6-5M${x + 9} ${y - 6}l6-5`} />
    </g>
  );
}

/** 1. Pour across the distance: Chemex fills the left cup, honey travels the route, the right cup fills, the cups clink. */
function Pour({ id, size, pace }: { id: string; size: number; pace?: number }) {
  return (
    <svg className="ld ld-pour" width={size} viewBox="0 0 260 130" style={{ height: "auto", ...(pace ? { ["--ld-k" as string]: pace } : {}) }} aria-hidden="true" color="var(--ink)">
      {/* route: perforation motif as a travel line */}
      <g className="pour-route">
        <path d="M64 86C90 40 170 40 196 86" fill="none" stroke="var(--line)" strokeWidth="3" strokeLinecap="round" strokeDasharray="1 9" />
      </g>
      <path className="pour-travel" d="M64 86C90 40 170 40 196 86" fill="none" stroke="var(--honey)" strokeWidth="3.4" strokeLinecap="round" strokeDasharray="5 13" />

      {/* Chemex */}
      <g className="pour-chemex" transform="translate(82 68) scale(2.6) translate(-12 -21)">
        <g className="pour-chemex-tilt" style={{ transformOrigin: "12px 21px" }}>
          <path d="M4.6 3.3c4.9-.5 9.9-.4 14.8.1-1.4 3.2-3.7 6.2-6.2 8.3v.9c2.7 2.3 5.4 5.6 6.8 8.5-5.2.5-10.2.4-15.4-.1 1.5-2.9 4.2-6.2 6.8-8.4v-.9C8.5 9.5 6.1 6.5 4.6 3.3z" {...ink} strokeWidth={1.7} />
          <path d="M9.8 11.4c1.4.4 2.9.4 4.4 0M9.9 12.2c-1.5.3-2 1-1.9 1.9M14.1 12.2c1.5.3 2 1 1.9 1.9M4.6 3.3L3.2 2M7.4 2.6l4.6-2 4.6 2" {...ink} strokeWidth={1.7} />
        </g>
      </g>
      <path className="pour-stream" d="M47 38C46 62 51 78 50 102" fill="none" stroke="var(--honey)" strokeWidth="3.2" strokeLinecap="round" strokeDasharray="5 4" />

      {/* left cup (handle faces out) */}
      <g transform="translate(50 118)"><g className="pour-cup-l"><g transform="scale(-2.8 2.8) translate(-10.8 -19.6)">
        <clipPath id={`${id}l`}><path d={BODY} /></clipPath>
        <g clipPath={`url(#${id}l)`}><rect className="pour-fill-l" x="4" y="9" width="14" height="11" fill="var(--honey)" /></g>
        <CupGlyph />
      </g></g></g>
      {/* right cup */}
      <g transform="translate(210 118)"><g className="pour-cup-r"><g transform="scale(2.8 2.8) translate(-10.8 -19.6)">
        <clipPath id={`${id}r`}><path d={BODY} /></clipPath>
        <g clipPath={`url(#${id}r)`}><rect className="pour-fill-r" x="4" y="9" width="14" height="11" fill="var(--honey)" /></g>
        <CupGlyph />
      </g></g></g>
      <Spark x={130} y={96} className="pour-spark" />
    </svg>
  );
}

/* 2. Round shuffle: a pile of cups jostles, two slide out and clink. */
const PILE = [
  { x: 96, y: 56, r: -12, a: 1, d: 0 }, { x: 122, y: 46, r: 8, a: 1.2, d: -0.3 }, { x: 146, y: 58, r: 14, a: 0.9, d: -0.6 },
  { x: 108, y: 72, r: -6, a: 1.1, d: -0.2 }, { x: 132, y: 74, r: 10, a: 1, d: -0.5 },
];
function Shuffle() {
  const cup = (r: number) => <g transform={`rotate(${r}) scale(1.9) translate(-10.8 -19.6)`}><CupGlyph /></g>;
  return (
    <svg className="ld ld-shuffle" width={240} viewBox="0 0 240 140" style={{ height: "auto" }} aria-hidden="true" color="var(--ink)">
      {PILE.map((c, i) => (
        <g key={i} transform={`translate(${c.x} ${c.y})`}>
          <g className="shuf-dim"><g className="shuf-pile" style={{ ["--a" as string]: c.a, animationDelay: `${c.d}s` }}>{cup(c.r)}</g></g>
        </g>
      ))}
      <g transform="translate(105 62)"><g className="shuf-a">{cup(-8)}</g></g>
      <g transform="translate(135 58)"><g className="shuf-b">{cup(9)}</g></g>
      <Spark x={120} y={98} className="shuf-spark" />
    </svg>
  );
}

/* 3. Inline sip: one tiny cup filling and emptying. */
function Sip({ id, size }: { id: string; size: number }) {
  return (
    <svg className="ld ld-sip" width={size} height={size} viewBox="0 0 24 24" aria-hidden="true" color="currentColor">
      <clipPath id={`${id}s`}><path d={BODY} /></clipPath>
      <g clipPath={`url(#${id}s)`}><rect className="sip-fill" x="4" y="9" width="14" height="11" fill="var(--honey)" /></g>
      <path d={BODY} {...ink} strokeWidth={2} /><path d={HANDLE} {...ink} strokeWidth={2} />
    </svg>
  );
}

type Props = { variant?: "pour" | "shuffle" | "sip"; size?: number; label?: string; /** Multiplier on the pour cycle length. 0.3 plays the whole pour in about a second and a half. */ pace?: number };

/** Loader with role="status". pour: page/async waits. shuffle: making a round. sip: tiny, inline. */
export function Loader({ variant = "pour", size, label, pace }: Props) {
  const id = useId().replace(/:/g, "");
  if (variant === "sip") {
    return (
      <span role="status" className="ld-inline">
        <Sip id={id} size={size ?? 20} />
        <span className="sr-only">{label ?? "Working on it"}</span>
      </span>
    );
  }
  const text = label ?? (variant === "pour" ? "Pouring. One sec." : "Shuffling the cups.");
  return (
    <div role="status" className="loader">
      {variant === "pour" ? <Pour id={id} size={size ?? 300} pace={pace} /> : <Shuffle />}
      <p className="small">{text}</p>
    </div>
  );
}
