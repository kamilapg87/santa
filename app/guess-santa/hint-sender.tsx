"use client";

import { useState } from "react";
import { sendHint } from "./actions";
import { useAction } from "./use-action";

const STATUS: Record<string, { label: string; className: string }> = {
  pending: { label: "на проверке у админа", className: "text-gold-300" },
  approved: { label: "отправлена", className: "text-emerald-400" },
  rejected: { label: "отклонена — слишком явная", className: "text-cranberry-400" },
};

export default function HintSender({ sentHints }: { sentHints: { text: string; status: string }[] }) {
  const [text, setText] = useState("");
  const { busy, error, run } = useAction();
  const remaining = 5 - sentHints.filter((h) => h.status !== "rejected").length;

  return (
    <div className="mt-3 flex flex-col gap-3">
      {sentHints.length > 0 && (
        <ul className="space-y-1 text-sm text-snow-200/75">
          {sentHints.map((h, i) => (
            <li key={i} className="flex flex-wrap justify-between gap-2 rounded-lg bg-night-950/50 px-3 py-2">
              <span>💬 {h.text}</span>
              <span className={`text-xs ${STATUS[h.status]?.className ?? ""}`}>{STATUS[h.status]?.label}</span>
            </li>
          ))}
        </ul>
      )}

      {remaining > 0 ? (
        <div className="flex flex-wrap gap-2">
          <input
            value={text}
            onChange={(e) => setText(e.target.value)}
            placeholder="Например: я тоже люблю зимние прогулки…"
            maxLength={500}
            className="min-w-[200px] flex-1 rounded-xl border border-white/15 bg-night-950/60 px-4 py-2 text-sm text-snow-100 outline-none focus:border-gold-400"
          />
          <button
            type="button"
            disabled={busy || !text.trim()}
            onClick={() => run(() => sendHint(text), () => setText(""))}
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
