"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { revealSantas, runDraw } from "./actions";

type Props = {
  canRun: boolean;
  drawStatus: "not_run" | "run";
  revealed: boolean;
};

export default function DrawControls({ canRun, drawStatus, revealed }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);

  async function handleRun() {
    if (
      drawStatus === "run" &&
      !window.confirm(
        "Пересобрать жеребьёвку? Текущие пары, подсказки и догадки будут удалены и созданы заново."
      )
    ) {
      return;
    }
    setBusy(true);
    setMessage(null);
    try {
      await runDraw();
      setMessage({ text: "Жеребьёвка проведена ✓", tone: "ok" });
      router.refresh();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Ошибка", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  async function handleReveal() {
    if (!window.confirm("Раскрыть всех Сант? Это действие нельзя отменить.")) return;
    setBusy(true);
    setMessage(null);
    try {
      await revealSantas();
      setMessage({ text: "Санты раскрыты ✓", tone: "ok" });
      router.refresh();
    } catch (err) {
      setMessage({ text: err instanceof Error ? err.message : "Ошибка", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <button
        type="button"
        onClick={handleRun}
        disabled={busy || revealed || !canRun}
        className="rounded-full bg-pine-600 px-5 py-2.5 text-sm font-semibold text-snow-100 transition-colors hover:bg-pine-700 disabled:opacity-40"
      >
        {drawStatus === "run" ? "Перезапустить жеребьёвку" : "Запустить жеребьёвку"}
      </button>
      <button
        type="button"
        onClick={handleReveal}
        disabled={busy || revealed || drawStatus !== "run"}
        className="rounded-full bg-cranberry-500 px-5 py-2.5 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-40"
      >
        Раскрыть всех Сант
      </button>
      {!canRun && (
        <span className="text-sm text-snow-200/60">Нужно минимум 3 участника.</span>
      )}
      {message && (
        <p className={`w-full text-sm ${message.tone === "ok" ? "text-pine-600" : "text-cranberry-400"}`}>
          {message.text}
        </p>
      )}
    </div>
  );
}
