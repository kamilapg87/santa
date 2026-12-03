"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import type { ActionResult } from "./actions";

/** Общий помощник: вызвать server action, показать ошибку, обновить страницу. */
export function useAction() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function run(action: () => Promise<ActionResult>, onOk?: () => void) {
    setBusy(true);
    setError("");
    try {
      const result = await action();
      if (result.ok) {
        onOk?.();
        router.refresh();
      } else setError(result.error);
    } catch {
      setError("Что-то пошло не так, попробуйте ещё раз");
    } finally {
      setBusy(false);
    }
  }

  return { busy, error, run };
}
