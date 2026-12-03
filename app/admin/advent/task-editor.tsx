"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import {
  ADVENT_BUCKET,
  ALLOWED_IMAGE_TYPES,
  SUBMISSION_TYPE_LABELS,
  fileExtension,
  validateImageFile,
  type SubmissionType,
} from "@/lib/advent";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";
import { saveAdventTaskAction } from "./actions";

type Task = {
  day_number: number;
  title: string;
  content: string;
  submission_type: SubmissionType;
  image_path: string | null;
  is_active: boolean;
  task_date?: string;
  visible_from?: string | null;
};

const inputClass =
  "rounded-xl border border-white/15 bg-night-950/60 px-3 py-2 text-sm text-snow-100 outline-none focus:border-gold-400";

export default function TaskEditor({
  task,
  imageUrl,
  freeDays,
}: {
  task: Task | null;
  imageUrl: string | null;
  /** Для формы нового задания — номера дней без задания. */
  freeDays?: number[];
}) {
  const router = useRouter();
  const [form, setForm] = useState<Task>(
    task ?? {
      day_number: freeDays?.[0] ?? 1,
      title: "",
      content: "",
      submission_type: "text",
      image_path: null,
      is_active: true,
    }
  );
  const [preview, setPreview] = useState<string | null>(imageUrl);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ tone: "ok" | "error"; text: string } | null>(null);

  async function onImage(file: File | undefined) {
    if (!file) return;
    const problem = validateImageFile(file);
    const ext = fileExtension(file);
    if (problem || !ext) {
      setMessage({ tone: "error", text: problem ?? "Неподдерживаемый формат" });
      return;
    }
    setBusy(true);
    setMessage(null);
    const supabase = createSupabaseBrowserClient();
    const path = `tasks/${form.day_number}-${crypto.randomUUID()}.${ext}`;
    const { error } = await supabase.storage
      .from(ADVENT_BUCKET)
      .upload(path, file, { contentType: file.type, upsert: false });
    setBusy(false);
    if (error) {
      setMessage({ tone: "error", text: `Не удалось загрузить: ${error.message}` });
      return;
    }
    setForm((f) => ({ ...f, image_path: path }));
    setPreview(URL.createObjectURL(file));
    setMessage({ tone: "ok", text: "Картинка загружена — не забудьте сохранить задание" });
  }

  async function save(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    setMessage(null);
    const result = await saveAdventTaskAction(form);
    setBusy(false);
    if (!result.ok) {
      setMessage({ tone: "error", text: result.error });
      return;
    }
    setMessage({ tone: "ok", text: "Сохранено ✓" });
    router.refresh();
  }

  return (
    <form onSubmit={save} className="flex flex-col gap-3">
      <div className="grid gap-3 sm:grid-cols-[auto_1fr_auto]">
        <label className="flex flex-col gap-1 text-xs text-snow-200/60">
          День
          {task ? (
            <span className="py-2 text-sm text-snow-100">{task.day_number} декабря</span>
          ) : (
            <select
              value={form.day_number}
              onChange={(e) => setForm((f) => ({ ...f, day_number: Number(e.target.value) }))}
              className={inputClass}
            >
              {(freeDays ?? []).map((d) => (
                <option key={d} value={d}>
                  {d} декабря
                </option>
              ))}
            </select>
          )}
        </label>
        <label className="flex flex-col gap-1 text-xs text-snow-200/60">
          Название
          <input
            required
            maxLength={200}
            value={form.title}
            onChange={(e) => setForm((f) => ({ ...f, title: e.target.value }))}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1 text-xs text-snow-200/60">
          Тип выполнения
          <select
            value={form.submission_type}
            onChange={(e) => setForm((f) => ({ ...f, submission_type: e.target.value as SubmissionType }))}
            className={inputClass}
          >
            {(Object.keys(SUBMISSION_TYPE_LABELS) as SubmissionType[]).map((t) => (
              <option key={t} value={t}>
                {SUBMISSION_TYPE_LABELS[t]}
              </option>
            ))}
          </select>
        </label>
      </div>

      <label className="flex flex-wrap items-center gap-2 text-xs text-snow-200/60">
        Участники видят задание с
        <input
          type="date"
          value={form.visible_from ?? ""}
          max={form.task_date}
          onChange={(e) => setForm((f) => ({ ...f, visible_from: e.target.value || null }))}
          className={inputClass}
        />
        <span>{form.visible_from ? "" : "(пусто — накануне дня задания)"}</span>
      </label>

      <label className="flex flex-col gap-1 text-xs text-snow-200/60">
        Описание
        <textarea
          required
          maxLength={2000}
          rows={3}
          value={form.content}
          onChange={(e) => setForm((f) => ({ ...f, content: e.target.value }))}
          className={`${inputClass} resize-y`}
        />
      </label>

      <div className="flex flex-wrap items-center gap-3">
        {preview && (
          // eslint-disable-next-line @next/next/no-img-element
          <img src={preview} alt="" className="h-16 w-24 rounded-lg border border-white/10 object-cover" />
        )}
        <label className="cursor-pointer rounded-full border border-dashed border-white/25 px-3 py-1.5 text-xs text-snow-200/80 hover:border-gold-400">
          {preview ? "Заменить картинку" : "Добавить картинку"}
          <input
            type="file"
            accept={ALLOWED_IMAGE_TYPES.join(",")}
            className="sr-only"
            disabled={busy}
            onChange={(e) => onImage(e.target.files?.[0])}
          />
        </label>
        {preview && (
          <button
            type="button"
            onClick={() => {
              setForm((f) => ({ ...f, image_path: null }));
              setPreview(null);
            }}
            className="text-xs text-snow-200/60 hover:text-cranberry-400"
          >
            Убрать картинку
          </button>
        )}
        <label className="ml-auto inline-flex items-center gap-2 text-sm text-snow-200/80">
          <input
            type="checkbox"
            checked={form.is_active}
            onChange={(e) => setForm((f) => ({ ...f, is_active: e.target.checked }))}
            className="h-4 w-4 accent-[var(--color-pine-600)]"
          />
          Показывать участникам
        </label>
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-pine-600 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-pine-700 disabled:opacity-50"
        >
          {busy ? "…" : task ? "Сохранить" : "Создать задание"}
        </button>
      </div>
      {message && (
        <p className={`text-sm ${message.tone === "ok" ? "text-pine-600" : "text-cranberry-400"}`}>{message.text}</p>
      )}
    </form>
  );
}
