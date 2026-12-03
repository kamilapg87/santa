"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { deleteSubmissionAction } from "@/app/advent/actions";

export default function DeletePostButton({
  submissionId,
  day,
  moderation = false,
}: {
  submissionId: string;
  day: number;
  moderation?: boolean;
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handle() {
    const question = moderation
      ? "Удалить эту публикацию как модератор? Комментарии и реакции к ней тоже удалятся."
      : "Удалить вашу публикацию? Комментарии и реакции к ней тоже удалятся, очки за день будут сняты.";
    if (!window.confirm(question)) return;
    setBusy(true);
    setError("");
    const result = await deleteSubmissionAction(submissionId);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.push(`/advent/day/${day}`);
    router.refresh();
  }

  return (
    <span className="inline-flex items-center gap-2">
      <button
        type="button"
        onClick={handle}
        disabled={busy}
        className={
          moderation
            ? "rounded-full border border-cranberry-500/40 px-3 py-1 text-xs text-cranberry-400 transition-colors hover:bg-cranberry-500/10 disabled:opacity-50"
            : "rounded-full px-4 py-2 text-sm text-cranberry-400 transition-colors hover:bg-cranberry-500/10 disabled:opacity-50"
        }
      >
        {busy ? "Удаляем…" : moderation ? "Удалить 🛡️" : "Удалить"}
      </button>
      {error && <span className="text-xs text-cranberry-400">{error}</span>}
    </span>
  );
}
