import Link from "next/link";
import type { ComponentProps } from "react";

type Props = { variant?: "primary" | "secondary"; href?: string } & Omit<ComponentProps<"button">, "href">;

export function Button({ variant = "primary", href, className = "", ...rest }: Props) {
  const cls = `btn btn-${variant} ${className}`.trim();
  if (href) return <Link href={href} className={cls}>{rest.children}</Link>;
  return <button className={cls} {...rest} />;
}
