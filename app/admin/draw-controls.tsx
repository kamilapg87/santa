"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { resetGame, runDraw } from "./actions";

type Props = {
  poolSize: number;
  drawStatus: "not_run" | "run";
  anyRevealed: boolean;
};

export default function DrawControls({ poolSize, drawStatus, anyRevealed }: Props) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<{ text: string; tone: "ok" | "error" } | null>(null);
  const [resetText, setResetText] = useState("");

  async function perform(action: () => ReturnType<typeof runDraw>, okText: string) {
    setBusy(true);
    setMessage(null);
    try {
      const result = await action();
      setMessage(result.ok ? { text: okText, tone: "ok" } : { text: result.error, tone: "error" });
      if (result.ok) router.refresh();
    } catch {
      setMessage({ text: "Что-то пошло не так", tone: "error" });
    } finally {
      setBusy(false);
    }
  }

  function handleRun() {
    if (
      drawStatus === "run" &&
      !window.confirm(
        "Пересобрать жеребьёвку? У всех сменятся подопечные, подсказки и догадки удалятся. Игроки увидят новых подопечных."
      )
    ) {
      return;
    }
    void perform(runDraw, "Жеребьёвка проведена ✓");
  }

  function handleReset() {
    setResetText("");
    void perform(resetGame, "Игра сброшена ✓ Можно запускать жеребьёвку заново.");
  }

  return (
    <div className="mt-4 flex flex-col gap-4">
      <div className="flex flex-wrap items-center gap-3">
        <button
          type="button"
          onClick={handleRun}
          disabled={busy || anyRevealed || poolSize < 3}
          className="rounded-full bg-pine-600 px-5 py-2.5 text-sm font-semibold text-snow-100 transition-colors hover:bg-pine-700 disabled:opacity-40"
        >
          {drawStatus === "run" ? "Перезапустить жеребьёвку" : "Запустить жеребьёвку"}
        </button>
        {poolSize < 3 && <span className="text-sm text-snow-200/60">Нужно минимум 3 участника.</span>}
        {anyRevealed && (
          <span className="text-sm text-snow-200/60">Кто-то из Сант уже раскрыт — перезапуск только через сброс.</span>
        )}
      </div>
      {message && (
        <p className={`text-sm ${message.tone === "ok" ? "text-emerald-400" : "text-cranberry-400"}`}>{message.text}</p>
      )}

      {drawStatus === "run" && (
        <details className="rounded-xl border border-cranberry-500/30 bg-cranberry-500/5 p-4 text-sm">
          <summary className="cursor-pointer text-cranberry-400">Опасная зона: сбросить игру</summary>
          <p className="mt-2 text-snow-200/75">
            Удалит все пары, подсказки, догадки, просьбы о раскрытии и уведомления по игре. Анкеты, участники и
            адвент-календарь останутся. После сброса можно снова запустить жеребьёвку. Для тестового режима.
          </p>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            <input
              value={resetText}
              onChange={(e) => setResetText(e.target.value)}
              placeholder="Напишите СБРОС"
              className="rounded-xl border border-white/15 bg-night-950/60 px-3 py-1.5 text-sm text-snow-100 outline-none focus:border-cranberry-400"
            />
            <button
              type="button"
              disabled={busy || resetText.trim().toUpperCase() !== "СБРОС"}
              onClick={handleReset}
              className="rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-40"
            >
              Сбросить игру
            </button>
          </div>
        </details>
      )}
    </div>
  );
}
