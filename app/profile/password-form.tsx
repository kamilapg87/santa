"use client";

import { useState, type FormEvent } from "react";
import { setPassword } from "./password-actions";

const inputClass =
  "rounded-xl border border-white/15 bg-night-950/60 px-4 py-3 text-snow-100 outline-none focus:border-gold-400";

export default function PasswordForm({ hasPassword }: { hasPassword: boolean }) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = event.currentTarget;
    setStatus("saving");
    setError("");
    try {
      await setPassword(new FormData(form));
      setStatus("saved");
      form.reset();
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Что-то пошло не так");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <label className="flex flex-col gap-1.5 text-left">
          <span className="text-sm text-snow-200/80">Новый пароль</span>
          <input
            type="password"
            name="password"
            autoComplete="new-password"
            required
            minLength={8}
            className={inputClass}
          />
        </label>
        <label className="flex flex-col gap-1.5 text-left">
          <span className="text-sm text-snow-200/80">Повторите пароль</span>
          <input
            type="password"
            name="password_confirm"
            autoComplete="new-password"
            required
            minLength={8}
            className={inputClass}
          />
        </label>
      </div>

      {status === "error" && <p className="text-sm text-cranberry-400">{error}</p>}
      {status === "saved" && <p className="text-sm text-pine-600">Сохранено ✓</p>}

      <button
        type="submit"
        disabled={status === "saving"}
        className="self-start rounded-full bg-cranberry-500 px-6 py-3 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
      >
        {status === "saving" ? "Сохраняем…" : hasPassword ? "Изменить пароль" : "Задать пароль"}
      </button>
    </form>
  );
}
