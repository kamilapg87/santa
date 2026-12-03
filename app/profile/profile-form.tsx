"use client";

import { useState, type FormEvent } from "react";
import { updateProfile } from "./actions";
import type { Profile } from "@/lib/supabase/types";
import DepartmentField from "./department-field";

function Field({
  name,
  label,
  defaultValue,
  required,
  textarea,
  placeholder,
}: {
  name: string;
  label: string;
  defaultValue?: string | null;
  required?: boolean;
  textarea?: boolean;
  placeholder?: string;
}) {
  const className =
    "rounded-xl border border-white/15 bg-night-950/60 px-4 py-3 text-snow-100 outline-none focus:border-gold-400";
  return (
    <label className="flex flex-col gap-1.5 text-left">
      <span className="text-sm text-snow-200/80">
        {label}
        {required && <span className="text-cranberry-400"> *</span>}
      </span>
      {textarea ? (
        <textarea
          name={name}
          defaultValue={defaultValue ?? ""}
          required={required}
          placeholder={placeholder}
          rows={3}
          className={className}
        />
      ) : (
        <input
          name={name}
          defaultValue={defaultValue ?? ""}
          required={required}
          placeholder={placeholder}
          className={className}
        />
      )}
    </label>
  );
}

export default function ProfileForm({ profile }: { profile: Profile }) {
  const [status, setStatus] = useState<"idle" | "saving" | "saved" | "error">("idle");
  const [error, setError] = useState("");

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setStatus("saving");
    setError("");
    try {
      await updateProfile(new FormData(event.currentTarget));
      setStatus("saved");
    } catch (err) {
      setStatus("error");
      setError(err instanceof Error ? err.message : "Что-то пошло не так");
    }
  }

  return (
    <form onSubmit={handleSubmit} className="flex flex-col gap-4">
      <div className="grid gap-4 sm:grid-cols-2">
        <Field name="first_name" label="Имя" defaultValue={profile.first_name} required />
        <Field name="last_name" label="Фамилия" defaultValue={profile.last_name} required />
      </div>
      <DepartmentField defaultValue={profile.department} />
      <Field
        name="wishes"
        label="Пожелания к подарку"
        defaultValue={profile.wishes}
        textarea
        placeholder="Люблю чай, настольные игры, тёплые носки…"
      />
      <Field
        name="dont_gift"
        label="Что точно не дарить"
        defaultValue={profile.dont_gift}
        textarea
        placeholder="Аллергия на цитрусовые, не дарите алкоголь…"
      />
      <Field
        name="message_to_santa"
        label="Послание своему Санте"
        defaultValue={profile.message_to_santa}
        textarea
        placeholder="Привет, тайный Санта! Буду рад любому знаку внимания 🎁"
      />

      {status === "error" && <p className="text-sm text-cranberry-400">{error}</p>}
      {status === "saved" && <p className="text-sm text-pine-600">Сохранено ✓</p>}

      <button
        type="submit"
        disabled={status === "saving"}
        className="mt-2 self-start rounded-full bg-cranberry-500 px-6 py-3 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-60"
      >
        {status === "saving" ? "Сохраняем…" : "Сохранить анкету"}
      </button>
    </form>
  );
}
