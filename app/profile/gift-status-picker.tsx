"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { updateGiftStatus } from "./gift-actions";
import type { GiftStatus } from "@/lib/supabase/types";

const STEPS: Array<{ value: GiftStatus; label: string }> = [
  { value: "not_started", label: "Не начато" },
  { value: "bought", label: "Куплен" },
  { value: "wrapped", label: "Упакован" },
  { value: "ready", label: "Готов к вручению" },
];

export default function GiftStatusPicker({ current }: { current: GiftStatus }) {
  const router = useRouter();
  const [value, setValue] = useState(current);
  const [busy, setBusy] = useState(false);

  async function handleChange(next: GiftStatus) {
    if (next === value || busy) return;
    setBusy(true);
    setValue(next);
    try {
      await updateGiftStatus(next);
      router.refresh();
    } catch {
      setValue(current);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-wrap gap-2">
      {STEPS.map((step) => (
        <button
          key={step.value}
          type="button"
          disabled={busy}
          onClick={() => handleChange(step.value)}
          className={`rounded-full px-4 py-2 text-sm font-medium transition-colors disabled:opacity-60 ${
            value === step.value
              ? "bg-cranberry-500 text-snow-100"
              : "bg-night-900/70 text-snow-200/70 hover:bg-night-800"
          }`}
        >
          {step.label}
        </button>
      ))}
    </div>
  );
}
