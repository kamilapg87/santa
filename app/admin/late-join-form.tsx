"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addLateParticipants } from "./actions";

type Person = { id: string; name: string; department: string | null; ready: boolean };

/** Добавить в игру тех, кто зарегистрировался после жеребьёвки. */
export default function LateJoinForm({ people, canSplice }: { people: Person[]; canSplice: boolean }) {
  const router = useRouter();
  const ready = people.filter((p) => p.ready);
  const [selected, setSelected] = useState<Set<string>>(new Set(ready.map((p) => p.id)));
  const [mode, setMode] = useState<"circle" | "splice">(ready.length >= 4 ? "circle" : "splice");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const count = selected.size;
  const circleAllowed = count >= 4;

  function toggle(id: string) {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });
  }

  async function submit() {
    const effective = mode === "circle" && !circleAllowed ? "splice" : mode;
    const text =
      effective === "circle"
        ? `Добавить ${count} чел. отдельным кругом? Уже играющих это не затронет.`
        : `Встроить ${count} чел. в общий круг? У одного Санты, который ещё не начал готовить подарок, сменится подопечный — он получит уведомление.`;
    if (!window.confirm(text)) return;
    setBusy(true);
    setMessage(null);
    const result = await addLateParticipants([...selected], effective).catch(() => ({
      ok: false as const,
      error: "Что-то пошло не так",
    }));
    setBusy(false);
    if (result.ok) {
      setMessage({ text: "Добавлены в игру ✓ Они получили уведомление.", tone: "ok" });
      router.refresh();
    } else setMessage({ text: result.error, tone: "error" });
  }

  return (
    <div className="mt-4 flex flex-col gap-4 text-sm">
      <ul className="divide-y divide-white/5">
        {people.map((p) => (
          <li key={p.id} className="flex items-center gap-3 py-2">
            <input
              type="checkbox"
              disabled={!p.ready}
              checked={selected.has(p.id)}
              onChange={() => toggle(p.id)}
              className="h-4 w-4 accent-pine-600"
            />
            <span className="flex-1 text-snow-100">{p.name}</span>
            <span className="text-snow-200/50">{p.ready ? p.department : "анкета не заполнена"}</span>
          </li>
        ))}
      </ul>

      <fieldset className="flex flex-col gap-2">
        <label className={`flex gap-2 ${circleAllowed ? "" : "opacity-50"}`}>
          <input
            type="radio"
            name="mode"
            disabled={!circleAllowed}
            checked={mode === "circle" && circleAllowed}
            onChange={() => setMode("circle")}
          />
          <span>
            <strong className="text-snow-100">Отдельный круг</strong> — новички дарят друг другу, уже играющих не
            трогает. Нужно от 4 человек, иначе новички легко вычислят своего Санту.
          </span>
        </label>
        <label className={`flex gap-2 ${canSplice ? "" : "opacity-50"}`}>
          <input
            type="radio"
            name="mode"
            disabled={!canSplice}
            checked={mode === "splice" || !circleAllowed}
            onChange={() => setMode("splice")}
          />
          <span>
            <strong className="text-snow-100">Встроить в общий круг</strong> — подходит для 1–3 человек. У одного
            случайного Санты, который ещё <em>не начал</em> готовить подарок, сменится подопечный (придёт
            уведомление, его подсказки прежнему подопечному удалятся). Остальные ничего не заметят.
            {!canSplice && " Сейчас недоступно: все Санты уже начали готовить подарки."}
          </span>
        </label>
      </fieldset>

      <div>
        <button
          type="button"
          disabled={busy || count === 0 || (!circleAllowed && !canSplice)}
          onClick={submit}
          className="rounded-full bg-pine-600 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-pine-700 disabled:opacity-40"
        >
          Добавить в игру ({count})
        </button>
      </div>
      {message && (
        <p className={message.tone === "ok" ? "text-emerald-400" : "text-cranberry-400"}>{message.text}</p>
      )}
    </div>
  );
}
