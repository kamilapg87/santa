"use client";

import { useState } from "react";
import { confirmGiftReceived, requestReveal, submitGuess } from "./actions";
import { useAction } from "./use-action";

type Props = {
  hints: { text: string }[];
  roster: { id: string; name: string }[];
  giftReceived: boolean;
  currentGuess: string | null;
  revealStatus: string | null;
  santaName: string | null;
  guessMatched: boolean | null;
};

const buttonClass =
  "rounded-full px-5 py-2 text-sm font-semibold text-snow-100 transition-colors disabled:opacity-60";

export default function HintsAndGuess(props: Props) {
  const { hints, roster, giftReceived, currentGuess, revealStatus, santaName, guessMatched } = props;
  const [selected, setSelected] = useState(currentGuess ?? "");
  const [saved, setSaved] = useState(false);
  const { busy, error, run } = useAction();
  const revealed = revealStatus === "revealed" && santaName;

  return (
    <div className="mt-3 flex flex-col gap-5">
      {hints.length === 0 ? (
        <p className="text-sm text-snow-200/60">Подсказок пока нет — Санта готовит интригу 🎁</p>
      ) : (
        <ul className="space-y-1 text-sm text-snow-200/80">
          {hints.map((h, i) => (
            <li key={i} className="rounded-lg bg-night-950/50 px-3 py-2">
              🎁 {h.text}
            </li>
          ))}
        </ul>
      )}

      {revealed ? (
        <div className="rounded-2xl border border-gold-500/40 bg-night-950/50 p-6 text-center">
          <p className="text-xs uppercase tracking-widest text-snow-200/60">Ваш тайный Санта</p>
          <p className="mt-2 font-heading text-3xl text-gold-300">{santaName}</p>
          <p className="mt-3 text-sm text-snow-100">
            {currentGuess ? (guessMatched ? "Вы угадали! 🎉" : "Догадка была другой — тем приятнее сюрприз 😉") : ""}
          </p>
        </div>
      ) : !giftReceived ? (
        <div className="rounded-xl border border-white/10 bg-night-950/40 p-4 text-sm text-snow-200/75">
          <p>Угадывать можно после того, как вы получите подарок — по нему будет проще догадаться 😉</p>
          <button
            type="button"
            disabled={busy}
            onClick={() => run(confirmGiftReceived)}
            className={`mt-3 bg-pine-600 hover:bg-pine-700 ${buttonClass}`}
          >
            Я получил(а) подарок 🎁
          </button>
        </div>
      ) : (
        <>
          <div>
            <p className="text-sm text-snow-200/75">
              Как думаете, кто ваш Санта? Догадка ничего не раскрывает — мы не скажем, верна ли она.
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <select
                value={selected}
                onChange={(e) => {
                  setSelected(e.target.value);
                  setSaved(false);
                }}
                className="rounded-xl border border-white/15 bg-night-950/60 px-4 py-2 text-sm text-snow-100 outline-none focus:border-gold-400"
              >
                <option value="">Выберите коллегу</option>
                {roster.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="button"
                disabled={busy || !selected || selected === currentGuess}
                onClick={() => run(() => submitGuess(selected), () => setSaved(true))}
                className={`bg-pine-600 hover:bg-pine-700 ${buttonClass}`}
              >
                {currentGuess ? "Изменить догадку" : "Сохранить догадку"}
              </button>
            </div>
            {saved && <p className="mt-2 text-sm text-gold-300">Догадка сохранена 🤫</p>}
          </div>

          <div className="rounded-xl border border-white/10 bg-night-950/40 p-4 text-sm text-snow-200/75">
            {revealStatus === null && (
              <>
                <p>
                  Хотите узнать наверняка? Админ спросит вашего Санту, готов ли он раскрыться. Имя откроется, только
                  если Санта согласится.
                </p>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => {
                    if (window.confirm("Отправить админу просьбу узнать, кто ваш Санта?")) run(requestReveal);
                  }}
                  className={`mt-3 bg-cranberry-500 hover:bg-cranberry-400 ${buttonClass}`}
                >
                  Хочу узнать, кто мой Санта
                </button>
              </>
            )}
            {(revealStatus === "requested" || revealStatus === "asked") && (
              <p>⏳ Просьба отправлена. Админ спросит вашего Санту — ответ появится здесь.</p>
            )}
            {revealStatus === "agreed" && <p>✨ Санта согласился! Админ скоро откроет имя.</p>}
            {revealStatus === "declined" && <p>🤫 Ваш Санта решил остаться тайным. Пусть это будет новогодней загадкой.</p>}
          </div>
        </>
      )}
      {error && <p className="text-sm text-cranberry-400">{error}</p>}
    </div>
  );
}
