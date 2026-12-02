import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import LogoutButton from "./logout-button";

const LINKS = [
  { href: "/my-giftee", label: "Мой подопечный" },
  { href: "/advent", label: "Адвент" },
  { href: "/guess-santa", label: "Угадай Санту" },
  { href: "/village", label: "Деревня" },
  { href: "/stats", label: "Статистика" },
];

export default async function Nav() {
  const profile = await getCurrentProfile();

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-night-950/85 backdrop-blur">
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" className="font-heading text-lg text-gold-300 text-glow-gold shrink-0">
          🎄 Тайный офис Санты
        </Link>

        {profile ? (
          <div className="flex min-w-0 items-center gap-4 overflow-x-auto whitespace-nowrap text-sm [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:whitespace-normal">
            {LINKS.map((l) => (
              <Link key={l.href} href={l.href} className="text-snow-200/80 transition-colors hover:text-gold-300">
                {l.label}
              </Link>
            ))}
            {profile.role === "admin" && (
              <Link href="/admin" className="font-semibold text-cranberry-400 transition-colors hover:text-cranberry-300">
                Админ
              </Link>
            )}
            <LogoutButton />
          </div>
        ) : (
          <Link
            href="/login"
            className="shrink-0 rounded-full bg-cranberry-500 px-4 py-1.5 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400"
          >
            Войти
          </Link>
        )}
      </nav>
    </header>
  );
}
