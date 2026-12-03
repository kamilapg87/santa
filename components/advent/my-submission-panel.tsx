"use client";

import Link from "next/link";
import { useState } from "react";
import { canSubmit, type DayState, type SubmissionType } from "@/lib/advent";
import type { FeedPost } from "@/lib/advent-server";
import DeletePostButton from "./delete-post-button";
import SubmissionForm from "./submission-form";

/**
 * Блок «Моё выполнение» на странице дня: кнопка «Выполнить задание», форма,
 * редактирование и удаление. Сервер перепроверяет временное окно — здесь
 * состояние дня нужно только для того, чтобы показать правильные кнопки.
 */
export default function MySubmissionPanel({
  day,
  userId,
  state,
  submissionType,
  mine,
  startInForm = false,
}: {
  day: number;
  userId: string;
  state: DayState;
  submissionType: SubmissionType;
  mine: FeedPost | null;
  startInForm?: boolean;
}) {
  const [mode, setMode] = useState<"view" | "form">(startInForm && !mine ? "form" : "view");
  const [justSaved, setJustSaved] = useState<"created" | "updated" | null>(null);
  const open = canSubmit(state);

  if (!mine) {
    if (!open) {
      return (
        <p className="text-sm text-snow-200/60">
          {state === "future"
            ? "Задание откроется в свой день — пока можно прочитать его и подготовиться 🎁"
            : "Время для выполнения этого задания прошло. Зато можно смотреть и обсуждать публикации коллег."}
        </p>
      );
    }
    if (mode === "view") {
      return (
        <div className="flex flex-col gap-2">
          {state === "yesterday" && (
            <p className="text-sm text-gold-300">Это вчерашнее задание — его ещё можно выполнить до полуночи ⏳</p>
          )}
          <button
            type="button"
            onClick={() => setMode("form")}
            className="w-fit rounded-full bg-cranberry-500 px-6 py-2.5 text-sm font-semibold text-snow-100 shadow-lg shadow-cranberry-600/30 transition-colors hover:bg-cranberry-400"
          >
            Выполнить задание
          </button>
        </div>
      );
    }
    return (
      <SubmissionForm
        day={day}
        userId={userId}
        submissionType={submissionType}
        onCancel={() => setMode("view")}
        onSaved={() => {
          setMode("view");
          setJustSaved("created");
        }}
      />
    );
  }

  if (mode === "form" && open) {
    return (
      <SubmissionForm
        key={mine.updated_at}
        day={day}
        userId={userId}
        submissionType={submissionType}
        existing={{ id: mine.id, body: mine.body, images: mine.images }}
        onCancel={() => setMode("view")}
        onSaved={() => {
          setMode("view");
          setJustSaved("updated");
        }}
      />
    );
  }

  return (
    <div className="flex flex-col gap-3">
      {justSaved && (
        <p role="status" className="rounded-xl bg-pine-700/50 px-4 py-2 text-sm text-snow-100">
          {justSaved === "created"
            ? "Готово! Ваша публикация появилась в общем чате дня 🎉"
            : "Изменения сохранены ✓"}
        </p>
      )}
      <p className="text-sm text-pine-600">✓ Задание выполнено — ваша публикация в ленте ниже.</p>
      <div className="flex flex-wrap items-center gap-2">
        {open ? (
          <>
            <button
              type="button"
              onClick={() => {
                setJustSaved(null);
                setMode("form");
              }}
              className="rounded-full border border-white/15 px-4 py-2 text-sm text-snow-100 transition-colors hover:border-gold-400"
            >
              Редактировать
            </button>
            <DeletePostButton submissionId={mine.id} day={day} />
          </>
        ) : (
          <p className="text-xs text-snow-200/50">Задание завершено — публикацию больше нельзя изменить.</p>
        )}
        <Link href={`/advent/post/${mine.id}`} className="ml-auto text-sm text-snow-200/70 hover:text-gold-300">
          Открыть обсуждение →
        </Link>
      </div>
    </div>
  );
}
