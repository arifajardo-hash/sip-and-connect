export function Badge({ tone = "neutral", children }: { tone?: "neutral" | "paused" | "connected"; children: React.ReactNode }) {
  return <span className={`badge badge-${tone}`}>{children}</span>;
}
