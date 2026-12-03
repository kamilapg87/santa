"use client";

import { useState, useTransition } from "react";
import { toggleReactionAction } from "@/app/advent/actions";
import { REACTIONS, type ReactionKind } from "@/lib/advent";

export default function ReactionBar({
  submissionId,
  counts,
  myReaction,
  isOwn,
}: {
  submissionId: string;
  counts: Record<ReactionKind, number>;
  myReaction: ReactionKind | null;
  isOwn: boolean;
}) {
  const [state, setState] = useState({ counts, mine: myReaction });
  const [error, setError] = useState("");
  const [pending, startTransition] = useTransition();

  function handle(kind: ReactionKind) {
    if (isOwn || pending) return;
    const previous = state;
    // Оптимистично: та же реакция снимается, другая — заменяет прежнюю.
    const next = { ...state.counts };
    if (state.mine) next[state.mine] -= 1;
    const mine = state.mine === kind ? null : kind;
    if (mine) next[mine] += 1;
    setState({ counts: next, mine });
    setError("");

    startTransition(async () => {
      const result = await toggleReactionAction(submissionId, kind);
      if (!result.ok) {
        setState(previous);
        setError(result.error);
      }
    });
  }

  return (
    <div className="flex flex-wrap items-center gap-2">
      {REACTIONS.map((r) => {
        const active = state.mine === r.kind;
        const count = state.counts[r.kind];
        return (
          <button
            key={r.kind}
            type="button"
            onClick={() => handle(r.kind)}
            disabled={isOwn}
            aria-pressed={active}
            aria-label={`${r.label}: ${count}`}
            title={isOwn ? "На свою публикацию реагировать нельзя" : r.label}
            className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-sm transition-colors ${
              active
                ? "border-gold-400 bg-gold-500/15 text-gold-300"
                : "border-white/10 bg-night-950/40 text-snow-200/80 enabled:hover:border-gold-400/60"
            } disabled:cursor-default`}
          >
            <span aria-hidden="true">{r.emoji}</span>
            <span className="tabular-nums">{count}</span>
          </button>
        );
      })}
      {error && <span className="text-xs text-cranberry-400">{error}</span>}
    </div>
  );
}
