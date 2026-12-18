import type { ComponentProps, CSSProperties } from "react";

const TAPE = {
  honey: "color-mix(in srgb, var(--honey) 62%, transparent)",
  poppy: "color-mix(in srgb, var(--poppy) 55%, transparent)",
  mist: "color-mix(in srgb, var(--kraft) 55%, var(--line))",
} as const;

type CardProps = {
  tilt?: number;
  pin?: "pin" | "tape" | "none";
  tape?: keyof typeof TAPE;
  tapeAngle?: number;
  /** Percent from the left edge where the pin or tape sits. */
  at?: number;
  /** Only for cards that are clickable: lifts a little and wiggles the pin on hover. */
  interactive?: boolean;
  reveal?: boolean;
} & ComponentProps<"div">;

/** Pinned index card: warm paper, a pin or washi tape, a slight tilt. */
export function Card({ tilt = 0, pin = "pin", tape = "honey", tapeAngle = -3, at = 50, interactive, reveal, className = "", style, ...rest }: CardProps) {
  const s = { "--tilt": `${tilt}deg`, "--tape": TAPE[tape], "--tape-rot": `${tapeAngle}deg`, "--at": `${at}%`, ...style } as CSSProperties;
  const cls = ["card", pin !== "none" && pin, interactive && "card-interactive", reveal && "card-reveal", className].filter(Boolean).join(" ");
  return <div className={cls} style={s} {...rest} />;
}
