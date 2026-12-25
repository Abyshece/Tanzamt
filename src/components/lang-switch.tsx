"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

export function LangSwitch({ to, label }: { to: string; label: string }) {
  const rest = usePathname().replace(/^\/(de|en)/, "");
  return (
    <Link href={`/${to}${rest}`} hrefLang={to} lang={to} className="py-2 text-mute hover:text-ink">
      {label}
    </Link>
  );
}
