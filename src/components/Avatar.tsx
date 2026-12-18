/* Stamped-ring monogram: initials in Bricolage inside a ring. A photo is optional. */
export function Avatar({ name, src, size = 48, tone = "poppy" }: { name: string; src?: string | null; size?: number; tone?: "poppy" | "pine" }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((p) => p[0]!.toUpperCase()).join("");
  const style = { "--size": `${size}px` } as React.CSSProperties;
  if (src) {
    // eslint-disable-next-line @next/next/no-img-element
    return <span className="avatar" style={style}><img src={src} alt={name} /></span>;
  }
  return <span className={`avatar avatar-ring${tone === "pine" ? " avatar-pine" : ""}`} style={style} role="img" aria-label={name}>{initials}</span>;
}
