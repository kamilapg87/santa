"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

const TABS = [
  {
    href: "/advent",
    label: "🗓️ Календарь и обсуждения",
    match: (p: string) => p === "/advent" || p.startsWith("/advent/day") || p.startsWith("/advent/post"),
  },
  { href: "/advent/chat", label: "💬 Общий чат", match: (p: string) => p.startsWith("/advent/chat") },
];

export default function AdventTabs() {
  const pathname = usePathname();
  return (
    <nav aria-label="Разделы адвента" className="flex gap-1 rounded-full border border-white/10 bg-night-950/60 p-1 text-sm">
      {TABS.map((tab) => {
        const active = tab.match(pathname);
        return (
          <Link
            key={tab.href}
            href={tab.href}
            aria-current={active ? "page" : undefined}
            className={`rounded-full px-4 py-1.5 transition-colors ${
              active ? "bg-pine-600 text-snow-100" : "text-snow-200/70 hover:text-gold-300"
            }`}
          >
            {tab.label}
          </Link>
        );
      })}
    </nav>
  );
}
