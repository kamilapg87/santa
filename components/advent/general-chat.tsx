"use client";

import { useRouter } from "next/navigation";
import { useEffect, useRef, useState } from "react";
import { deleteChatMessageAction, sendChatMessageAction } from "@/app/advent/actions";
import { MAX_CHAT_LENGTH, displayName } from "@/lib/advent";
import type { ChatMessage } from "@/lib/advent-server";
import Avatar from "./avatar";
import RichText from "./rich-text";

const POLL_MS = 8000;

export default function GeneralChat({
  messages,
  viewerId,
  isAdmin,
  tall = false,
}: {
  messages: ChatMessage[];
  viewerId: string;
  isAdmin: boolean;
  /** Отдельная страница чата — высокая лента. */
  tall?: boolean;
}) {
  const router = useRouter();
  const listRef = useRef<HTMLDivElement>(null);
  const stickToBottom = useRef(true);
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  // Подтягиваем новые сообщения, пока вкладка открыта.
  useEffect(() => {
    const id = setInterval(() => {
      if (document.visibilityState === "visible") router.refresh();
    }, POLL_MS);
    return () => clearInterval(id);
  }, [router]);

  // Прокрутка вниз при новых сообщениях — если человек не листает историю.
  const lastId = messages[messages.length - 1]?.id;
  useEffect(() => {
    const el = listRef.current;
    if (el && stickToBottom.current) el.scrollTop = el.scrollHeight;
  }, [lastId]);

  function onScroll() {
    const el = listRef.current;
    if (el) stickToBottom.current = el.scrollHeight - el.scrollTop - el.clientHeight < 80;
  }

  async function send(e?: React.FormEvent) {
    e?.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await sendChatMessageAction(text);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setText("");
    stickToBottom.current = true;
    router.refresh();
  }

  async function remove(id: string) {
    if (!window.confirm("Удалить сообщение?")) return;
    const result = await deleteChatMessageAction(id);
    if (!result.ok) setError(result.error);
    else router.refresh();
  }

  return (
    <section
      aria-labelledby="general-chat-title"
      className="flex flex-col rounded-2xl border border-gold-500/30 bg-night-900/60"
    >
      <header className="flex items-center justify-between gap-2 border-b border-white/10 px-4 py-3 sm:px-5">
        <h2 id="general-chat-title" className="font-heading text-xl text-gold-300">
          Общий чат 🎄
        </h2>
        <span className="text-xs text-snow-200/50">для всех, в любой день</span>
      </header>

      <div
        ref={listRef}
        onScroll={onScroll}
        className={`flex flex-col gap-3 overflow-y-auto px-4 py-4 sm:px-5 ${tall ? "h-[60vh] min-h-[22rem]" : "h-[22rem] sm:h-[26rem]"}`}
        aria-live="polite"
      >
        {messages.length === 0 ? (
          <p className="m-auto text-center text-sm text-snow-200/60">
            Здесь пока тихо. Напишите первым — поздоровайтесь с коллегами 👋
          </p>
        ) : (
          messages.map((m) => {
            const own = m.user_id === viewerId;
            return (
              <div key={m.id} className={`group flex gap-2.5 ${own ? "flex-row-reverse" : ""}`}>
                <Avatar person={m.author} size="sm" />
                <div className={`flex min-w-0 max-w-[80%] flex-col ${own ? "items-end" : "items-start"}`}>
                  <span className="text-xs text-snow-200/50">
                    {own ? "Вы" : displayName(m.author)} · {m.created_label}
                  </span>
                  <div
                    className={`mt-0.5 rounded-2xl px-3.5 py-2 text-sm ${
                      own ? "rounded-tr-sm bg-pine-600/70 text-snow-100" : "rounded-tl-sm bg-night-800 text-snow-200/90"
                    }`}
                  >
                    <RichText text={m.body} />
                  </div>
                  {(own || isAdmin) && (
                    <button
                      type="button"
                      onClick={() => remove(m.id)}
                      className="mt-0.5 text-[11px] text-snow-200/40 opacity-100 transition-opacity hover:text-cranberry-400 sm:opacity-0 sm:group-hover:opacity-100 sm:focus:opacity-100"
                    >
                      {own ? "удалить" : "удалить 🛡️"}
                    </button>
                  )}
                </div>
              </div>
            );
          })
        )}
      </div>

      <form onSubmit={send} className="flex flex-col gap-2 border-t border-white/10 px-4 py-3 sm:px-5">
        <div className="flex items-end gap-2">
          <label htmlFor="chat-input" className="sr-only">
            Сообщение
          </label>
          <textarea
            id="chat-input"
            value={text}
            onChange={(e) => setText(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && !e.shiftKey) {
                e.preventDefault();
                void send();
              }
            }}
            maxLength={MAX_CHAT_LENGTH}
            rows={1}
            placeholder="Написать в общий чат…"
            className="max-h-32 min-h-[42px] flex-1 resize-y rounded-xl border border-white/15 bg-night-950/60 px-4 py-2.5 text-sm text-snow-100 outline-none placeholder:text-snow-200/30 focus:border-gold-400"
          />
          <button
            type="submit"
            disabled={busy || !text.trim()}
            className="rounded-full bg-cranberry-500 px-5 py-2.5 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-50"
          >
            {busy ? "…" : "Отправить"}
          </button>
        </div>
        {error && (
          <p role="alert" className="text-sm text-cranberry-400">
            {error}
          </p>
        )}
      </form>
    </section>
  );
}
