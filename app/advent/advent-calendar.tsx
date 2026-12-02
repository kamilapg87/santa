"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { completeTaskAction, submitRiddleGuessAction } from "./actions";

type DayMeta = {
  day_number: number;
  type: "task" | "riddle";
  title: string;
  content: string;
  points_value: number;
};

type ProgressMeta = {
  day_number: number;
  completed: boolean;
  points_awarded: number;
  attempts: number;
};

export default function AdventCalendar({
  days,
  progress,
  today,
}: {
  days: DayMeta[];
  progress: ProgressMeta[];
  today: number | null;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState<number | null>(null);
  const [guess, setGuess] = useState("");
  const [feedback, setFeedback] = useState<Record<number, string>>({});
  const [busy, setBusy] = useState(false);

  const progressByDay = new Map(progress.map((p) => [p.day_number, p]));
  const selectedDay = days.find((d) => d.day_number === selected) ?? null;
  const selectedProgress = selected ? progressByDay.get(selected) : undefined;

  function isOpen(day: number) {
    return today !== null && day <= today;
  }

  async function handleComplete(day: number) {
    setBusy(true);
    try {
      await completeTaskAction(day);
      setFeedback((f) => ({ ...f, [day]: "Готово! Очки начислены 🎉" }));
      router.refresh();
    } catch (err) {
      setFeedback((f) => ({ ...f, [day]: err instanceof Error ? err.message : "Ошибка" }));
    } finally {
      setBusy(false);
    }
  }

  async function handleGuess(day: number) {
    if (!guess.trim()) return;
    setBusy(true);
    try {
      const correct = await submitRiddleGuessAction(day, guess);
      setFeedback((f) => ({
        ...f,
        [day]: correct ? "Верно! 🎉" : "Пока не то — попробуйте ещё раз.",
      }));
      if (correct) {
        setGuess("");
        router.refresh();
      }
    } catch (err) {
      setFeedback((f) => ({ ...f, [day]: err instanceof Error ? err.message : "Ошибка" }));
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-7">
        {days.map((d) => {
          const open = isOpen(d.day_number);
          const done = progressByDay.get(d.day_number)?.completed;
          const isSelected = selected === d.day_number;
          return (
            <button
              key={d.day_number}
              type="button"
              disabled={!open}
              onClick={() => setSelected(d.day_number)}
              className={`relative aspect-square rounded-xl border text-sm font-semibold transition-colors ${
                !open
                  ? "cursor-not-allowed border-white/5 bg-night-900/40 text-snow-200/30"
                  : done
                    ? "border-pine-600 bg-pine-700/40 text-gold-300"
                    : isSelected
                      ? "border-gold-400 bg-night-800 text-gold-300"
                      : "border-white/15 bg-night-900/60 text-snow-100 hover:border-gold-400"
              }`}
            >
              {d.day_number}
              {done && <span className="absolute right-1 top-1 text-[10px]">✓</span>}
              {!open && <span className="absolute right-1 top-1 text-[10px]">🔒</span>}
            </button>
          );
        })}
      </div>

      {selectedDay && (
        <div className="rounded-2xl border border-gold-500/30 bg-night-900/60 p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-xl text-gold-300">
              {selectedDay.day_number} декабря — {selectedDay.title}
            </h2>
            <span className="text-xs uppercase tracking-wide text-snow-200/50">
              {selectedDay.type === "task" ? "Задание" : "Загадка"} · {selectedDay.points_value} очк.
            </span>
          </div>
          <p className="mt-3 text-sm text-snow-200/80">{selectedDay.content}</p>

          {selectedDay.type === "task" ? (
            selectedProgress?.completed ? (
              <p className="mt-4 text-sm text-pine-600">Выполнено ✓</p>
            ) : (
              <button
                type="button"
                disabled={busy}
                onClick={() => handleComplete(selectedDay.day_number)}
                className="mt-4 rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
              >
                Отметить выполненным
              </button>
            )
          ) : selectedProgress?.completed ? (
            <p className="mt-4 text-sm text-pine-600">Отгадано верно ✓</p>
          ) : (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              <input
                value={guess}
                onChange={(e) => setGuess(e.target.value)}
                placeholder="Ваш ответ…"
                className="rounded-xl border border-white/15 bg-night-950/60 px-4 py-2 text-sm text-snow-100 outline-none focus:border-gold-400"
              />
              <button
                type="button"
                disabled={busy || !guess.trim()}
                onClick={() => handleGuess(selectedDay.day_number)}
                className="rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
              >
                Ответить
              </button>
              {(selectedProgress?.attempts ?? 0) > 0 && (
                <span className="text-xs text-snow-200/50">Попыток: {selectedProgress?.attempts}</span>
              )}
            </div>
          )}

          {feedback[selectedDay.day_number] && (
            <p className="mt-3 text-sm text-gold-300">{feedback[selectedDay.day_number]}</p>
          )}
        </div>
      )}
    </div>
  );
}
