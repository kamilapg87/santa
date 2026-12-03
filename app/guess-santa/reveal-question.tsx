"use client";

import { answerReveal } from "./actions";
import { useAction } from "./use-action";

/** Вопрос Санте: подопечный хочет узнать, кто его Санта. */
export default function RevealQuestion() {
  const { busy, error, run } = useAction();
  return (
    <div className="rounded-xl border border-gold-500/40 bg-gold-500/10 p-4 text-sm text-snow-100">
      <p>
        Ваш подопечный хочет узнать, кто его Санта. Согласны раскрыться? Если откажетесь, подопечный увидит только,
        что Санта решил остаться тайным.
      </p>
      <div className="mt-3 flex flex-wrap gap-2">
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => answerReveal(true))}
          className="rounded-full bg-pine-600 px-5 py-2 text-sm font-semibold transition-colors hover:bg-pine-700 disabled:opacity-60"
        >
          Да, можно раскрыть
        </button>
        <button
          type="button"
          disabled={busy}
          onClick={() => run(() => answerReveal(false))}
          className="rounded-full border border-white/20 px-5 py-2 text-sm font-semibold transition-colors hover:border-gold-400 disabled:opacity-60"
        >
          Нет, останусь тайным
        </button>
      </div>
      {error && <p className="mt-2 text-cranberry-400">{error}</p>}
    </div>
  );
}
