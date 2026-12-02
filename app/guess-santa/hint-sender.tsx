"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { sendHint } from "./actions";

export default function HintSender({
  sentCount,
  sentHints,
}: {
  sentCount: number;
  sentHints: { text: string; created_at: string }[];
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const remaining = 5 - sentCount;

  async function handleSend() {
    if (!text.trim()) return;
    setBusy(true);
    setError("");
    try {
      await sendHint(text);
      setText("");
      router.refresh();
    } catch (err) {
      setError(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-3">
      {sentHints.length > 0 && (
        <ul className="space-y-1 text-sm text-snow-200/75">
          {sentHints.map((h, i) => (
            <li key={i} className="rounded-lg bg-night-950/50 px-3 py-2">
              💬 {h.text}
            </li>
          ))}
        </ul>
      )}

      {remaining > 0 ? (
        <div className="flex flex-wrap gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Например: я люблю чай и настольные игры…"
            maxLength={500}
            className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-night-950/60 px-4 py-2 text-sm text-snow-100 outline-none focus:border-gold-400"
          />
          <button
            type="button"
            disabled={busy || !text.trim()}
            onClick={handleSend}
            className="rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
          >
            Отправить ({remaining} осталось)
          </button>
        </div>
      ) : (
        <p className="text-xs text-snow-200/50">Лимит подсказок (5) достигнут.</p>
      )}
      {error && <p className="text-sm text-cranberry-400">{error}</p>}
    </div>
  );
}
