"use client";

import Link from "next/link";
import { useState } from "react";
import {
  DAY_STATE_LABELS,
  SUBMISSION_TYPE_LABELS,
  canSubmit,
  formatTaskDate,
  pluralize,
  type DayState,
  type SubmissionType,
} from "@/lib/advent";

type CalendarTask = {
  day_number: number;
  /** Текст задания ещё закрыт (позже, чем завтра). */
  locked: boolean;
  title: string;
  content: string;
  submission_type: SubmissionType;
  task_date: string;
  open_from: string;
  state: DayState;
  count: number;
  done: boolean;
};

function cellClass(task: CalendarTask, selected: boolean) {
  const base = "relative flex aspect-square flex-col items-center justify-center rounded-xl border text-sm font-semibold transition-colors";
  const ring = selected ? " ring-2 ring-gold-400 ring-offset-2 ring-offset-night-950" : "";
  if (task.locked) return `${base} cursor-default border-white/5 bg-night-950/40 text-snow-200/25${ring}`;
  if (task.done) return `${base} border-pine-600 bg-pine-700/40 text-gold-300${ring}`;
  switch (task.state) {
    case "today":
      return `${base} border-gold-400 bg-night-800 text-gold-300 shadow-[0_0_18px_rgba(212,175,55,0.25)]${ring}`;
    case "yesterday":
      return `${base} border-dashed border-gold-500/60 bg-night-900/70 text-snow-100 hover:border-gold-400${ring}`;
    case "future":
      return `${base} border-white/5 bg-night-900/40 text-snow-200/40 hover:border-white/20${ring}`;
    default:
      return `${base} border-white/10 bg-night-900/60 text-snow-200/70 hover:border-gold-400/60${ring}`;
  }
}

export default function AdventCalendar({ tasks }: { tasks: CalendarTask[] }) {
  const initial =
    tasks.find((t) => t.state === "today") ??
    tasks.find((t) => !t.locked && t.state === "future") ??
    [...tasks].reverse().find((t) => !t.locked) ??
    tasks[0];
  const [selected, setSelected] = useState<number | null>(initial?.day_number ?? null);
  const task = tasks.find((t) => t.day_number === selected) ?? null;

  return (
    <div className="flex flex-col gap-6">
      <div className="grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-7">
        {tasks.map((t) => (
          <button
            key={t.day_number}
            type="button"
            onClick={() => setSelected(t.day_number)}
            aria-pressed={selected === t.day_number}
            aria-label={
              t.locked
                ? `${formatTaskDate(t.task_date)}: задание пока закрыто`
                : `${formatTaskDate(t.task_date)}: ${t.title}${t.done ? ", выполнено" : ""}`
            }
            className={cellClass(t, selected === t.day_number)}
          >
            <span className="text-lg sm:text-xl">{t.day_number}</span>
            <span className="text-[10px] font-normal uppercase tracking-wide opacity-70">дек</span>
            {t.done && <span className="absolute right-1.5 top-1 text-[11px]">✓</span>}
            {t.locked && <span className="absolute right-1.5 top-1 text-[10px]">🔒</span>}
            {!t.locked && !t.done && t.state === "future" && <span className="absolute right-1.5 top-1 text-[10px]">❄</span>}
            {!t.done && t.state === "today" && <span className="absolute right-1.5 top-1 text-[10px]">⭐</span>}
          </button>
        ))}
      </div>

      <ul className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-snow-200/50">
        <li>⭐ сегодня</li>
        <li>✓ выполнено</li>
        <li>❄ завтра — уже можно прочитать</li>
        <li>🔒 пока закрыто</li>
        <li>пунктир — вчерашнее, ещё можно успеть</li>
      </ul>

      {task?.locked && (
        <div className="rounded-2xl border border-white/10 bg-night-900/60 p-5 text-sm text-snow-200/70 sm:p-6">
          <h2 className="font-heading text-xl text-snow-100">{formatTaskDate(task.task_date)} 🔒</h2>
          <p className="mt-2">
            Задание пока секрет. Его можно будет прочитать с {formatTaskDate(task.open_from)}, а
            выполнить — {formatTaskDate(task.task_date)}.
          </p>
        </div>
      )}

      {task && !task.locked && (
        <div className="rounded-2xl border border-gold-500/30 bg-night-900/60 p-5 sm:p-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h2 className="font-heading text-xl text-gold-300">
              {formatTaskDate(task.task_date)} — {task.title}
            </h2>
            <span className="text-xs uppercase tracking-wide text-snow-200/50">
              {DAY_STATE_LABELS[task.state]} · {SUBMISSION_TYPE_LABELS[task.submission_type]}
            </span>
          </div>
          <p className="mt-3 text-sm text-snow-200/80">{task.content}</p>

          <div className="mt-5 flex flex-wrap items-center gap-3">
            {task.done ? (
              <Link
                href={`/advent/day/${task.day_number}`}
                className="rounded-full bg-pine-600 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-pine-700"
              >
                ✓ Моя публикация
              </Link>
            ) : canSubmit(task.state) ? (
              <Link
                href={`/advent/day/${task.day_number}?do=1#my`}
                className="rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400"
              >
                Выполнить задание
              </Link>
            ) : (
              <span className="text-sm text-snow-200/50">
                {task.state === "future" ? "Откроется в свой день" : "Время выполнения прошло"}
              </span>
            )}
            <Link
              href={`/advent/day/${task.day_number}`}
              className="rounded-full border border-white/15 px-4 py-2 text-sm text-snow-100 transition-colors hover:border-gold-400"
            >
              💬 Обсуждение · {task.count} {pluralize(task.count, "выполнение", "выполнения", "выполнений")}
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
