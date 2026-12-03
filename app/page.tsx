import Link from "next/link";
import Garland from "@/components/garland";
import Countdown from "@/components/countdown";
import PineTree from "@/components/pine-tree";
import { getCurrentProfile, isRegistrationComplete } from "@/lib/auth";

export default async function HomePage() {
  const profile = await getCurrentProfile();

  let cta: { href: string; label: string };
  if (!profile) {
    cta = { href: "/login", label: "Войти по почте" };
  } else if (profile.role === "admin") {
    cta = { href: "/admin", label: "Админ-панель" };
  } else if (!isRegistrationComplete(profile)) {
    cta = { href: "/profile", label: "Заполнить анкету" };
  } else {
    cta = { href: "/profile", label: "Мой профиль" };
  }

  return (
    <div className="flex flex-col items-center">
      <Garland />

      <section className="mx-auto flex max-w-4xl flex-col items-center gap-6 px-4 pb-10 pt-6 text-center sm:pt-10">
        <span className="rounded-full border border-gold-500/40 px-4 py-1 text-xs uppercase tracking-widest text-gold-300">
          Корпоративный Secret Santa
        </span>
        <h1 className="font-heading text-4xl leading-tight text-snow-100 text-glow-gold sm:text-6xl">
          Тайный офис Санты
        </h1>
        <p className="max-w-xl text-base text-snow-200/80 sm:text-lg">
          Тянем жребий, дарим подарки и храним секреты крепче, чем эльфы — рецепт
          имбирных пряников. Бюджет подарка — 250&nbsp;000 сум.
        </p>

        <div className="relative">
          <span aria-hidden="true" className="animate-twinkle absolute -top-3 left-1/2 -translate-x-1/2 text-2xl">
            ⭐
          </span>
          <PineTree className="h-40 w-32 sm:h-56 sm:w-44" />
          <div aria-hidden="true" className="-mt-3 flex justify-center gap-1 text-2xl sm:text-3xl">
            <span className="animate-drift">🎁</span>
            <span className="animate-drift [animation-delay:0.6s]">⛄</span>
            <span className="animate-drift [animation-delay:1.2s]">🎁</span>
          </div>
        </div>

        <div className="flex flex-col items-center gap-3">
          <p className="text-sm text-snow-200/60">До Нового года по времени Ташкента:</p>
          <Countdown />
        </div>

        <Link
          href={cta.href}
          className="mt-4 rounded-full bg-cranberry-500 px-8 py-3 text-base font-semibold text-snow-100 shadow-lg shadow-cranberry-600/30 transition-colors hover:bg-cranberry-400"
        >
          {cta.label}
        </Link>
      </section>

      <section className="mx-auto grid max-w-5xl gap-4 px-4 pb-16 sm:grid-cols-2 lg:grid-cols-4">
        {[
          { icon: "🎲", title: "Жеребьёвка", text: "Админ запускает тайную жеребьёвку — пары видит только сервер." },
          { icon: "📅", title: "Адвент", text: "27 заданий с 5 по 31 декабря: публикуйте выполнения, комментируйте и реагируйте в общем чате." },
          { icon: "🕵️", title: "Угадай Санту", text: "Анонимные подсказки, догадка после подарка и раскрытие — только если Санта согласен." },
          { icon: "🏘️", title: "Кто играет", text: "Новогодняя деревня: домики коллег и список всех участников." },
        ].map((item) => (
          <div
            key={item.title}
            className="rounded-2xl border border-white/10 bg-night-900/50 p-5 text-left shadow-inner shadow-black/20 transition-transform duration-300 hover:-translate-y-1 hover:border-gold-500/40"
          >
            <span aria-hidden="true" className="text-2xl">
              {item.icon}
            </span>
            <h3 className="font-heading text-lg text-gold-300">{item.title}</h3>
            <p className="mt-2 text-sm text-snow-200/75">{item.text}</p>
          </div>
        ))}
      </section>
    </div>
  );
}
