"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { createSubmissionAction, updateSubmissionAction } from "@/app/advent/actions";
import {
  ADVENT_BUCKET,
  ALLOWED_IMAGE_TYPES,
  MAX_BODY_LENGTH,
  MAX_IMAGES,
  SUBMISSION_TYPE_HINTS,
  fileExtension,
  validateImageFile,
  type SubmissionType,
} from "@/lib/advent";
import type { FeedImage } from "@/lib/advent-server";
import { createSupabaseBrowserClient } from "@/lib/supabase/client";

type NewImage = { key: string; file: File; preview: string };

export default function SubmissionForm({
  day,
  userId,
  submissionType,
  existing,
  onCancel,
  onSaved,
}: {
  day: number;
  userId: string;
  submissionType: SubmissionType;
  existing?: { id: string; body: string | null; images: FeedImage[] };
  onCancel?: () => void;
  onSaved?: () => void;
}) {
  const router = useRouter();
  const fileInput = useRef<HTMLInputElement>(null);
  const [body, setBody] = useState(existing?.body ?? "");
  const [kept, setKept] = useState<FeedImage[]>(existing?.images ?? []);
  const [added, setAdded] = useState<NewImage[]>([]);
  const [status, setStatus] = useState<"idle" | "uploading" | "saving">("idle");
  const [error, setError] = useState("");

  const addedRef = useRef(added);
  useEffect(() => {
    addedRef.current = added;
  }, [added]);
  useEffect(() => () => addedRef.current.forEach((a) => URL.revokeObjectURL(a.preview)), []);

  const total = kept.length + added.length;
  const busy = status !== "idle";
  const wantsImage = submissionType === "photo" || submissionType === "image";

  function onPickFiles(files: FileList | null) {
    if (!files) return;
    setError("");
    const next: NewImage[] = [];
    for (const file of Array.from(files)) {
      if (total + next.length >= MAX_IMAGES) {
        setError(`Можно прикрепить не больше ${MAX_IMAGES} изображений`);
        break;
      }
      const problem = validateImageFile(file);
      if (problem) {
        setError(problem);
        continue;
      }
      next.push({ key: crypto.randomUUID(), file, preview: URL.createObjectURL(file) });
    }
    setAdded((prev) => [...prev, ...next]);
    if (fileInput.current) fileInput.current.value = "";
  }

  function removeAdded(key: string) {
    setAdded((prev) => {
      const item = prev.find((a) => a.key === key);
      if (item) URL.revokeObjectURL(item.preview);
      return prev.filter((a) => a.key !== key);
    });
  }

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    if (busy) return;
    const text = body.trim();
    if (!text && total === 0) {
      setError("Добавьте текст или хотя бы одну фотографию");
      return;
    }
    setError("");

    const supabase = createSupabaseBrowserClient();
    const uploaded: string[] = [];
    try {
      if (added.length > 0) {
        setStatus("uploading");
        for (const item of added) {
          const ext = fileExtension(item.file);
          if (!ext) throw new Error("Неподдерживаемый формат изображения");
          const path = `${userId}/${crypto.randomUUID()}.${ext}`;
          const { error: uploadError } = await supabase.storage
            .from(ADVENT_BUCKET)
            .upload(path, item.file, { contentType: item.file.type, cacheControl: "3600", upsert: false });
          if (uploadError) throw new Error(`Не удалось загрузить «${item.file.name}»: ${uploadError.message}`);
          uploaded.push(path);
        }
      }

      setStatus("saving");
      const paths = [...kept.map((k) => k.path), ...uploaded];
      const result = existing
        ? await updateSubmissionAction(existing.id, text || null, paths)
        : await createSubmissionAction(day, text || null, paths);

      if (!result.ok) throw new Error(result.error);

      added.forEach((a) => URL.revokeObjectURL(a.preview));
      setAdded([]);
      setStatus("idle");
      onSaved?.();
      router.refresh();
    } catch (err) {
      // Публикация не сохранилась — убираем только что загруженные файлы.
      if (uploaded.length > 0) await supabase.storage.from(ADVENT_BUCKET).remove(uploaded);
      setError(err instanceof Error ? err.message : "Не удалось сохранить");
      setStatus("idle");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <p className="rounded-xl border border-gold-500/20 bg-gold-500/5 px-4 py-3 text-sm text-gold-300">
        {SUBMISSION_TYPE_HINTS[submissionType]}
      </p>

      <label className="flex flex-col gap-1.5">
        <span className="text-sm text-snow-200/80">Текст</span>
        <textarea
          value={body}
          onChange={(e) => setBody(e.target.value)}
          maxLength={MAX_BODY_LENGTH}
          rows={5}
          placeholder={submissionType === "link" ? "Название и ссылка, например https://…" : "Поделитесь с коллегами…"}
          className="resize-y rounded-xl border border-white/15 bg-night-950/60 px-4 py-3 text-sm text-snow-100 outline-none placeholder:text-snow-200/30 focus:border-gold-400"
        />
        <span className="self-end text-xs text-snow-200/40">
          {body.length} / {MAX_BODY_LENGTH}
        </span>
      </label>

      <div className="flex flex-col gap-2">
        <span className="text-sm text-snow-200/80">
          Фотографии {wantsImage ? "(желательно)" : "(по желанию)"} · {total} / {MAX_IMAGES}
        </span>
        {total > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-5">
            {kept.map((img) => (
              <li key={img.path} className="relative aspect-square overflow-hidden rounded-xl border border-white/10">
                {img.url && (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={img.url} alt="" className="h-full w-full object-cover" />
                )}
                <RemoveButton disabled={busy} onClick={() => setKept((prev) => prev.filter((k) => k.path !== img.path))} />
              </li>
            ))}
            {added.map((img) => (
              <li key={img.key} className="relative aspect-square overflow-hidden rounded-xl border border-gold-500/40">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={img.preview} alt="" className="h-full w-full object-cover" />
                <RemoveButton disabled={busy} onClick={() => removeAdded(img.key)} />
              </li>
            ))}
          </ul>
        )}
        {total < MAX_IMAGES && (
          <label
            className={`inline-flex w-fit cursor-pointer items-center gap-2 rounded-full border border-dashed border-white/25 px-4 py-2 text-sm text-snow-200/80 transition-colors hover:border-gold-400 hover:text-gold-300 ${
              busy ? "pointer-events-none opacity-50" : ""
            }`}
          >
            📸 Добавить фото
            <input
              ref={fileInput}
              type="file"
              accept={ALLOWED_IMAGE_TYPES.join(",")}
              multiple
              className="sr-only"
              onChange={(e) => onPickFiles(e.target.files)}
            />
          </label>
        )}
        <span className="text-xs text-snow-200/40">JPG, PNG, WebP или GIF, до 10 МБ каждое.</span>
      </div>

      {error && (
        <p role="alert" className="rounded-xl bg-cranberry-500/10 px-4 py-2 text-sm text-cranberry-400">
          {error}
        </p>
      )}

      <div className="flex flex-wrap items-center gap-3">
        <button
          type="submit"
          disabled={busy}
          className="rounded-full bg-cranberry-500 px-6 py-2.5 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
        >
          {status === "uploading"
            ? "Загружаем фото…"
            : status === "saving"
              ? "Сохраняем…"
              : existing
                ? "Сохранить изменения"
                : "Опубликовать"}
        </button>
        {onCancel && (
          <button
            type="button"
            onClick={onCancel}
            disabled={busy}
            className="rounded-full px-4 py-2 text-sm text-snow-200/70 transition-colors hover:text-snow-100"
          >
            Отмена
          </button>
        )}
      </div>
    </form>
  );
}

function RemoveButton({ onClick, disabled }: { onClick: () => void; disabled: boolean }) {
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-label="Убрать фото"
      className="absolute right-1 top-1 flex h-7 w-7 items-center justify-center rounded-full bg-night-950/80 text-sm text-snow-100 transition-colors hover:bg-cranberry-500"
    >
      ✕
    </button>
  );
}
