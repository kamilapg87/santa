"use client";

import Link from "next/link";
import { useRouter } from "next/navigation";
import { useState } from "react";
import { markAllNotificationsReadAction, markNotificationReadAction } from "./actions";

export type NotificationView = {
  id: string;
  icon: string;
  text: string;
  context: string | null;
  time: string;
  unread: boolean;
  href: string;
};

export default function NotificationList({ items }: { items: NotificationView[] }) {
  const router = useRouter();
  const [readIds, setReadIds] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const unreadCount = items.filter((n) => n.unread && !readIds.has(n.id)).length;

  function markRead(id: string) {
    setReadIds((prev) => new Set(prev).add(id));
    void markNotificationReadAction(id);
  }

  async function markAll() {
    setBusy(true);
    await markAllNotificationsReadAction();
    setReadIds(new Set(items.map((n) => n.id)));
    setBusy(false);
    router.refresh();
  }

  if (items.length === 0) {
    return (
      <p className="rounded-2xl border border-dashed border-white/10 p-8 text-center text-sm text-snow-200/60">
        Пока тихо, как в лесу перед Новым годом 🌲 Здесь появятся комментарии и реакции к вашим публикациям.
      </p>
    );
  }

  return (
    <div className="flex flex-col gap-3">
      <div className="flex items-center justify-between gap-3">
        <span className="text-sm text-snow-200/60">Непрочитанных: {unreadCount}</span>
        <button
          type="button"
          onClick={markAll}
          disabled={busy || unreadCount === 0}
          className="rounded-full border border-white/15 px-4 py-1.5 text-sm text-snow-100 transition-colors hover:border-gold-400 disabled:opacity-40"
        >
          Прочитать все
        </button>
      </div>
      <ul className="flex flex-col gap-2">
        {items.map((n) => {
          const unread = n.unread && !readIds.has(n.id);
          return (
            <li
              key={n.id}
              className={`flex items-start gap-3 rounded-xl border p-3 sm:p-4 ${
                unread ? "border-gold-500/40 bg-night-800/60" : "border-white/5 bg-night-900/40"
              }`}
            >
              <span aria-hidden="true" className="text-lg leading-6">
                {n.icon}
              </span>
              <Link href={n.href} onClick={() => unread && markRead(n.id)} className="min-w-0 flex-1 group">
                <span className={`block text-sm ${unread ? "text-snow-100" : "text-snow-200/70"} group-hover:text-gold-300`}>
                  {n.text}
                  {n.context && <span className="text-snow-200/50"> · {n.context}</span>}
                </span>
                <span className="mt-0.5 block text-xs text-snow-200/40">{n.time}</span>
              </Link>
              {unread && (
                <button
                  type="button"
                  onClick={() => markRead(n.id)}
                  aria-label="Отметить прочитанным"
                  title="Отметить прочитанным"
                  className="shrink-0 rounded-full px-2 py-1 text-xs text-snow-200/50 transition-colors hover:bg-white/5 hover:text-gold-300"
                >
                  ✓
                </button>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
