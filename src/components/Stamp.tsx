import type { CSSProperties } from "react";

type Tone = "poppy" | "pine" | "sage" | "honey";

/** Rubber-stamp marker. Replaces badges and emoji. */
export function Stamp({ children, tone = "poppy", rotate = -4, thunk = false, delay }:
  { children: React.ReactNode; tone?: Tone; rotate?: number; thunk?: boolean; delay?: string }) {
  const cls = ["stamp", tone !== "poppy" && `stamp-${tone}`, thunk && "stamp-thunk"].filter(Boolean).join(" ");
  const style = { "--rot": `${rotate}deg`, ...(delay ? { "--delay": delay } : {}) } as CSSProperties;
  return <span className={cls} style={style}>{children}</span>;
}

const STATES = {
  brewing: { label: "Brewing", tone: "honey", rotate: 3, thunk: false },
  matched: { label: "Matched", tone: "poppy", rotate: -5, thunk: true },
  met: { label: "Met", tone: "pine", rotate: 4, thunk: true },
  paused: { label: "Paused", tone: "sage", rotate: -3, thunk: true },
} as const;

export type StampState = keyof typeof STATES;

/** The four round states, used the same way everywhere. Matched, met and paused thunk in when they land. */
export function StateStamp({ state, tone, delay }: { state: StampState; tone?: Tone; delay?: string }) {
  const s = STATES[state];
  return <Stamp tone={tone ?? s.tone} rotate={s.rotate} thunk={s.thunk} delay={delay}>{s.label}</Stamp>;
}
