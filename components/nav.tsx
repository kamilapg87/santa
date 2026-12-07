import Link from "next/link";
import { getCurrentProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import LogoutButton from "./logout-button";
import LightString from "./light-string";
import NavLink from "./nav-link";

const LINKS = [
  { href: "/profile", label: "Профиль" },
  { href: "/advent", label: "Адвент" },
  { href: "/advent/chat", label: "Общий чат" },
  { href: "/guess-santa", label: "Угадай Санту" },
  { href: "/village", label: "Кто играет" },
  { href: "/stats", label: "Статистика" },
];

export default async function Nav() {
  const profile = await getCurrentProfile();

  let unread = 0;
  if (profile) {
    const supabase = await createSupabaseServerClient();
    await supabase.rpc("ensure_password_reminder");
    const { count } = await supabase
      .from("notifications")
      .select("id", { count: "exact", head: true })
      .is("read_at", null);
    unread = count ?? 0;
  }

  return (
    <header className="sticky top-0 z-30 border-b border-white/10 bg-night-950/80 backdrop-blur">
      <LightString />
      <nav className="mx-auto flex max-w-6xl items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <Link href="/" data-candy className="font-heading text-lg text-gold-300 text-glow-gold shrink-0">
          🎄 Тайный офис Санты
        </Link>

        {profile ? (
          <div className="flex min-w-0 items-center gap-4 overflow-x-auto whitespace-nowrap text-sm [scrollbar-width:none] sm:flex-wrap sm:overflow-visible sm:whitespace-normal">
            {LINKS.map((l) => (
              <NavLink key={l.href} href={l.href} className="text-snow-200/80 transition-colors hover:text-gold-300">
                {l.label}
              </NavLink>
            ))}
            {profile.role === "admin" && (
              <NavLink href="/admin" className="font-semibold text-cranberry-400 transition-colors hover:text-cranberry-300">
                Админ
              </NavLink>
            )}
            <Link
              href="/notifications"
              aria-label={unread > 0 ? `Уведомления: ${unread} непрочитанных` : "Уведомления"}
              className="inline-flex shrink-0 items-center gap-1 text-base text-snow-200/80 transition-colors hover:text-gold-300"
            >
              <span aria-hidden="true">🔔</span>
              {unread > 0 && (
                <span className="min-w-[18px] rounded-full bg-cranberry-500 px-1 text-center text-[10px] font-bold leading-[18px] text-snow-100">
                  {unread > 99 ? "99+" : unread}
                </span>
              )}
            </Link>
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
