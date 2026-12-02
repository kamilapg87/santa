"use client";

import { useState, type FormEvent } from "react";
import { sendMagicLink } from "./actions";

export default function LoginForm() {
  const [email, setEmail] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">("idle");
  const [errorMessage, setErrorMessage] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setErrorMessage("");

    const result = await sendMagicLink(email);

    if (!result.ok) {
      setStatus("error");
      setErrorMessage(result.message);
      return;
    }
    setStatus("sent");
  }

  if (status === "sent") {
    return (
      <div className="rounded-2xl border border-gold-500/30 bg-night-900/60 p-6 text-center">
        <p className="text-lg text-gold-300">Письмо отправлено ✉️</p>
        <p className="mt-2 text-sm text-snow-200/80">
          Откройте почту <span className="font-semibold">{email}</span> и перейдите по ссылке —
          она откроет сайт и войдёт за вас.
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1.5 text-left">
        <span className="text-sm text-snow-200/80">Рабочая почта</span>
        <input
          type="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@company.com"
          className="rounded-xl border border-white/15 bg-night-950/60 px-4 py-3 text-snow-100 outline-none focus:border-gold-400"
        />
      </label>

      {status === "error" && (
        <p className="text-sm text-cranberry-400">{errorMessage || "Не удалось отправить письмо. Попробуйте ещё раз."}</p>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-full bg-cranberry-500 px-6 py-3 text-base font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
      >
        {status === "sending" ? "Отправляем…" : "Получить ссылку для входа"}
      </button>
    </form>
  );
}
