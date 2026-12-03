"use client";

import { useState } from "react";
import { DEPARTMENTS, OTHER_DEPARTMENT } from "@/lib/departments";

const inputClass =
  "rounded-xl border border-white/15 bg-night-950/60 px-4 py-3 text-snow-100 outline-none focus:border-gold-400";

export default function DepartmentField({ defaultValue }: { defaultValue: string | null }) {
  // Значение не из списка (например, введённое раньше вручную) открываем как «Другое».
  const known = defaultValue && (DEPARTMENTS as readonly string[]).includes(defaultValue);
  const [choice, setChoice] = useState(known ? defaultValue : defaultValue ? OTHER_DEPARTMENT : "");

  return (
    <div className="flex flex-col gap-2">
      <label className="flex flex-col gap-1.5 text-left">
        <span className="text-sm text-snow-200/80">
          Отдел<span className="text-cranberry-400"> *</span>
        </span>
        <select
          name="department_choice"
          value={choice ?? ""}
          onChange={(e) => setChoice(e.target.value)}
          required
          className={inputClass}
        >
          <option value="" disabled>
            Выберите отдел…
          </option>
          {DEPARTMENTS.map((d) => (
            <option key={d} value={d}>
              {d}
            </option>
          ))}
          <option value={OTHER_DEPARTMENT}>Другое</option>
        </select>
      </label>
      {choice === OTHER_DEPARTMENT && (
        <label className="flex flex-col gap-1.5 text-left">
          <span className="text-sm text-snow-200/80">
            Название отдела<span className="text-cranberry-400"> *</span>
          </span>
          <input
            name="department_other"
            defaultValue={known ? "" : (defaultValue ?? "")}
            required
            maxLength={100}
            placeholder="Например, Бухгалтерия"
            className={inputClass}
          />
        </label>
      )}
    </div>
  );
}
