"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { submitGuess } from "./actions";

export default function HintsAndGuess({
  hints,
  roster,
  currentGuess,
}: {
  hints: { text: string; created_at: string }[];
  roster: { id: string; name: string }[];
  currentGuess: string | null;
}) {
  const router = useRouter();
  const [selected, setSelected] = useState(currentGuess ?? "");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function handleSubmit() {
    if (!selected) return;
    setBusy(true);
    setMessage("");
    try {
      await submitGuess(selected);
      setMessage("Догадка сохранена ✓ Можно изменить её в любой момент до раскрытия.");
      router.refresh();
    } catch (err) {
      setMessage(err instanceof Error ? err.message : "Ошибка");
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-3 flex flex-col gap-4">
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

      <div className="flex flex-wrap items-center gap-2">
        <select
          value={selected}
          onChange={(e) => setSelected(e.target.value)}
          className="rounded-xl border border-white/15 bg-night-950/60 px-4 py-2 text-sm text-snow-100 outline-none focus:border-gold-400"
        >
          <option value="">Кто ваш тайный Санта?</option>
          {roster.map((p) => (
            <option key={p.id} value={p.id}>
              {p.name}
            </option>
          ))}
        </select>
        <button
          type="button"
          disabled={busy || !selected}
          onClick={handleSubmit}
          className="rounded-full bg-pine-600 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-pine-700 disabled:opacity-60"
        >
          {currentGuess ? "Изменить догадку" : "Сохранить догадку"}
        </button>
      </div>
      {message && <p className="text-sm text-gold-300">{message}</p>}
    </div>
  );
}
