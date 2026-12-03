"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActionResult } from "./actions";

/** Кнопка для server action (можно передать action.bind(null, ...) из серверного компонента). */
export default function ActionButton({
  action,
  label,
  confirm,
  tone = "primary",
}: {
  action: () => Promise<ActionResult>;
  label: string;
  confirm?: string;
  tone?: "primary" | "danger" | "ghost";
}) {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const toneClass = {
    primary: "bg-pine-600 hover:bg-pine-700",
    danger: "bg-cranberry-500 hover:bg-cranberry-400",
    ghost: "border border-white/20 hover:border-gold-400",
  }[tone];

  async function handle() {
    if (confirm && !window.confirm(confirm)) return;
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (result.ok) router.refresh();
      else setError(result.error);
    } catch {
      setError("Что-то пошло не так");
    } finally {
      setBusy(false);
    }
  }

  return (
    <span className="inline-flex flex-col items-start gap-1">
      <button
        type="button"
        disabled={busy}
        onClick={handle}
        className={`rounded-full px-4 py-1.5 text-xs font-semibold text-snow-100 transition-colors disabled:opacity-50 ${toneClass}`}
      >
        {busy ? "…" : label}
      </button>
      {error && <span className="text-xs text-cranberry-400">{error}</span>}
    </span>
  );
}
