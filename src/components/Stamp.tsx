import type { CSSProperties } from "react";

/** Rubber-stamp state marker: BREWING, MATCHED, MET, PAUSED. Replaces badges and emoji. */
export function Stamp({ children, tone = "poppy", rotate = -4, thunk = false }:
  { children: React.ReactNode; tone?: "poppy" | "pine" | "sage" | "honey"; rotate?: number; thunk?: boolean }) {
  const cls = ["stamp", tone !== "poppy" && `stamp-${tone}`, thunk && "stamp-thunk"].filter(Boolean).join(" ");
  return <span className={cls} style={{ "--rot": `${rotate}deg` } as CSSProperties}>{children}</span>;
}
