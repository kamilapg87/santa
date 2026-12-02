"use client";

import { useEffect, useState } from "react";
import { msUntilNewYearTashkent } from "@/lib/time";

function splitDuration(ms: number) {
  const totalSeconds = Math.max(0, Math.floor(ms / 1000));
  const days = Math.floor(totalSeconds / 86400);
  const hours = Math.floor((totalSeconds % 86400) / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;
  return { days, hours, minutes, seconds };
}

const UNITS: Array<{ key: "days" | "hours" | "minutes" | "seconds"; label: string }> = [
  { key: "days", label: "дней" },
  { key: "hours", label: "часов" },
  { key: "minutes", label: "минут" },
  { key: "seconds", label: "секунд" },
];

export default function Countdown() {
  const [remaining, setRemaining] = useState<number | null>(null);

  useEffect(() => {
    // Тикающий таймер: обновление каждую секунду — не производное состояние,
    // поэтому немедленный вызов в эффекте здесь осознанный, а не лишний рендер.
    // eslint-disable-next-line react-hooks/set-state-in-effect
    setRemaining(msUntilNewYearTashkent());
    const id = setInterval(() => setRemaining(msUntilNewYearTashkent()), 1000);
    return () => clearInterval(id);
  }, []);

  const parts = splitDuration(remaining ?? 0);

  return (
    <div
      className="flex items-center gap-3 sm:gap-5"
      role="timer"
      aria-live="polite"
      aria-label="Обратный отсчёт до Нового года по времени Ташкента"
    >
      {UNITS.map((unit) => (
        <div
          key={unit.key}
          className="flex min-w-[64px] flex-col items-center rounded-xl border border-gold-500/30 bg-night-900/60 px-3 py-2 shadow-[0_0_20px_rgba(212,175,55,0.08)] sm:min-w-[80px] sm:px-4 sm:py-3"
        >
          <span className="font-heading text-2xl text-gold-300 text-glow-gold sm:text-4xl" suppressHydrationWarning>
            {remaining === null ? "--" : String(parts[unit.key]).padStart(2, "0")}
          </span>
          <span className="mt-1 text-[11px] uppercase tracking-wide text-snow-200/70 sm:text-xs">
            {unit.label}
          </span>
        </div>
      ))}
    </div>
  );
}
