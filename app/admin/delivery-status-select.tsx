"use client";

import { useState, useTransition } from "react";
import { DELIVERY_LABELS, type DeliveryStatus } from "@/lib/delivery";
import { setDeliveryStatus } from "./actions";

const TONE: Record<DeliveryStatus, string> = {
  none: "border-white/15 text-snow-200/70",
  notified: "border-gold-500/50 text-gold-300",
  confirmed: "border-pine-600 text-snow-100",
  gift_given: "border-pine-600 bg-pine-700/50 text-snow-100",
};

export default function DeliveryStatusSelect({
  assignmentId,
  current,
}: {
  assignmentId: string;
  current: DeliveryStatus;
}) {
  const [value, setValue] = useState(current);
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function change(next: DeliveryStatus) {
    const previous = value;
    setValue(next);
    setError("");
    startTransition(async () => {
      const result = await setDeliveryStatus(assignmentId, next);
      if (!result.ok) {
        setValue(previous);
        setError(result.error);
      }
    });
  }

  return (
    <span className="inline-flex flex-col items-end gap-0.5">
      <select
        value={value}
        disabled={pending}
        onChange={(e) => change(e.target.value as DeliveryStatus)}
        aria-label="Статус вручения подарка"
        className={`rounded-full border bg-night-950/60 px-3 py-1 text-xs outline-none focus:border-gold-400 disabled:opacity-50 ${TONE[value]}`}
      >
        {(Object.keys(DELIVERY_LABELS) as DeliveryStatus[]).map((s) => (
          <option key={s} value={s}>
            {DELIVERY_LABELS[s]}
          </option>
        ))}
      </select>
      {error && <span className="text-[11px] text-cranberry-400">{error}</span>}
    </span>
  );
}
