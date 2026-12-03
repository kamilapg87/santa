"use client";

import { useEffect, useState } from "react";

const AUTO_HIDE_MS = 60_000;

/**
 * Скрывает имя подопечного, пока человек сам не нажмёт «Показать» — чтобы
 * коллега, подошедший к столу, не увидел его случайно. Через минуту
 * блок снова прячется.
 */
export default function GifteeReveal({ children }: { children: React.ReactNode }) {
  const [shown, setShown] = useState(false);

  useEffect(() => {
    if (!shown) return;
    const id = setTimeout(() => setShown(false), AUTO_HIDE_MS);
    return () => clearTimeout(id);
  }, [shown]);

  if (!shown) {
    return (
      <div className="flex flex-col items-center gap-3 rounded-xl border border-dashed border-white/15 bg-night-950/40 px-4 py-8 text-center">
        <span aria-hidden="true" className="text-3xl">
          🤫
        </span>
        <p className="text-sm text-snow-200/70">Имя подопечного скрыто, чтобы никто не подсмотрел.</p>
        <button
          type="button"
          onClick={() => setShown(true)}
          className="rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400"
        >
          👀 Показать подопечного
        </button>
      </div>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {children}
      <button
        type="button"
        onClick={() => setShown(false)}
        className="self-start rounded-full border border-white/15 px-4 py-1.5 text-sm text-snow-200/80 transition-colors hover:border-gold-400"
      >
        🙈 Скрыть
      </button>
      <p className="text-xs text-snow-200/40">Скроется само через минуту.</p>
    </div>
  );
}
