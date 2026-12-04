"use client";

import { useRouter } from "next/navigation";
import { useState, type FormEvent } from "react";
import { sendMagicLink, signInWithPassword } from "./actions";

const inputClass =
  "rounded-xl border border-white/15 bg-night-950/60 px-4 py-3 text-snow-100 outline-none focus:border-gold-400";

export default function LoginForm({ initialError }: { initialError?: string }) {
  const router = useRouter();
  const [mode, setMode] = useState<"link" | "password">("link");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [status, setStatus] = useState<"idle" | "sending" | "sent" | "error">(
    initialError ? "error" : "idle"
  );
  const [errorMessage, setErrorMessage] = useState(initialError ?? "");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("sending");
    setErrorMessage("");

    if (mode === "password") {
      const result = await signInWithPassword(email, password);
      if (!result.ok) {
        setStatus("error");
        setErrorMessage(result.message);
        return;
      }
      router.push(result.redirectTo);
      router.refresh();
      return;
    }

    const result = await sendMagicLink(email);

    if (!result.ok) {
      setStatus("error");
      setErrorMessage(result.message);
      return;
    }
    setStatus("sent");
  }

  function switchMode(next: "link" | "password") {
    setMode(next);
    setStatus("idle");
    setErrorMessage("");
    setPassword("");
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
          name="email"
          autoComplete="email"
          required
          value={email}
          onChange={(e) => setEmail(e.target.value)}
          placeholder="name@uzum.com"
          className={inputClass}
        />
        {mode !== "password" && (
          <span className="text-xs text-snow-200/50">Только корпоративная почта: @uzum.com или @kapitalbank.uz</span>
        )}
      </label>

      {mode === "password" && (
        <label className="flex flex-col gap-1.5 text-left">
          <span className="text-sm text-snow-200/80">Пароль</span>
          <input
            type="password"
            name="password"
            autoComplete="current-password"
            required
            value={password}
            onChange={(e) => setPassword(e.target.value)}
            className={inputClass}
          />
        </label>
      )}

      {status === "error" && (
        <p className="text-sm text-cranberry-400">{errorMessage || "Не удалось отправить письмо. Попробуйте ещё раз."}</p>
      )}

      <button
        type="submit"
        disabled={status === "sending"}
        className="rounded-full bg-cranberry-500 px-6 py-3 text-base font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
      >
        {mode === "password"
          ? status === "sending"
            ? "Входим…"
            : "Войти"
          : status === "sending"
            ? "Отправляем…"
            : "Получить ссылку для входа"}
      </button>

      <button
        type="button"
        onClick={() => switchMode(mode === "link" ? "password" : "link")}
        className="text-sm text-snow-200/60 transition-colors hover:text-gold-300"
      >
        {mode === "link" ? "Войти по паролю (для администраторов)" : "← Войти по ссылке на почту"}
      </button>
    </form>
  );
}
