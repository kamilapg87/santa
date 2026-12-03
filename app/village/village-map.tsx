"use client";

import { useState } from "react";
import House, { SPECIAL_LABELS, departmentColor, houseLook } from "@/components/house";
import type { VillageHouse } from "@/lib/supabase/types";

// Свет в окнах — активность в адвенте (это и так публично в лидерборде).
// Статусы подарков здесь намеренно не показываются: по ним можно вычислить Санту.
function litFor(points: number): "off" | "dim" | "warm" | "bright" {
  if (points >= 150) return "bright";
  if (points >= 50) return "warm";
  if (points > 0) return "dim";
  return "off";
}

export default function VillageMap({ houses }: { houses: VillageHouse[] }) {
  const [selected, setSelected] = useState<VillageHouse | null>(null);

  return (
    <div className="relative">
      <div className="grid grid-cols-3 gap-3 rounded-3xl border border-white/10 bg-gradient-to-b from-night-900/60 to-night-950/80 p-4 sm:grid-cols-4 sm:gap-4 sm:p-6 md:grid-cols-6">
        {houses.map((h) => {
          const name = `${h.first_name ?? ""} ${h.last_name ?? ""}`.trim() || "Участник";
          const lit = litFor(h.advent_points);
          return (
            <button
              key={h.id}
              type="button"
              onClick={() => setSelected(h)}
              className="flex flex-col items-center gap-1 rounded-xl p-1 transition-transform hover:scale-105 focus:outline-none focus-visible:ring-2 focus-visible:ring-gold-400"
              title={name}
            >
              <House
                look={houseLook(h.id)}
                lit={lit}
                smoke={lit === "warm" || lit === "bright"}
                mailbox={departmentColor(h.department)}
              />
              <span className="max-w-[88px] truncate text-[11px] text-snow-200/70">{name.split(" ")[0]}</span>
            </button>
          );
        })}
      </div>
      <p className="mt-3 text-center text-xs text-snow-200/50">
        У каждого свой домик. Цвет почтового ящика — отдел, свет в окнах — активность в адвенте. Некоторым жителям
        достались особые домики — найдёте? ✨
      </p>

      {selected && (
        <div
          className="fixed inset-0 z-40 flex items-center justify-center bg-black/60 px-4"
          onClick={() => setSelected(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl border border-gold-500/40 bg-night-900 p-6 text-center"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex justify-center [&_svg]:h-36 [&_svg]:w-36">
              <House
                look={houseLook(selected.id)}
                lit={litFor(selected.advent_points)}
                smoke={selected.advent_points >= 50}
                mailbox={departmentColor(selected.department)}
              />
            </div>
            {houseLook(selected.id).special && (
              <p className="text-xs uppercase tracking-widest text-gold-300">
                {SPECIAL_LABELS[houseLook(selected.id).special!]}
              </p>
            )}
            <h3 className="mt-1 font-heading text-2xl text-gold-300">
              {selected.first_name} {selected.last_name}
            </h3>
            <p className="mt-1 text-sm text-snow-200/70">{selected.department || "Без отдела"}</p>
            <dl className="mt-4 space-y-2 text-sm">
              <div>
                <dt className="inline font-semibold">Очки адвента: </dt>
                <dd className="inline">{selected.advent_points}</dd>
              </div>
            </dl>
            <button
              type="button"
              onClick={() => setSelected(null)}
              className="mt-5 rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400"
            >
              Закрыть
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
