import type { ComponentProps, CSSProperties } from "react";

/** Pinned index card: warm paper, a pin or tape at the top, a slight tilt. */
export function Card({ tilt = 0, pin = "pin", className = "", style, ...rest }:
  { tilt?: number; pin?: "pin" | "tape" | "none" } & ComponentProps<"div">) {
  const s = { "--tilt": `${tilt}deg`, ...style } as CSSProperties;
  return <div className={`card ${pin === "none" ? "" : pin} ${className}`.trim()} style={s} {...rest} />;
}
