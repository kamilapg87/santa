"use client";

import { useRouter } from "next/navigation";
import { useState } from "react";
import { addCommentAction, deleteCommentAction, editCommentAction } from "@/app/advent/actions";
import { MAX_COMMENT_LENGTH, displayName } from "@/lib/advent";
import type { FeedComment } from "@/lib/advent-server";
import Avatar from "./avatar";
import RichText from "./rich-text";

export default function CommentsSection({
  submissionId,
  comments,
  viewerId,
  isAdmin,
}: {
  submissionId: string;
  comments: FeedComment[];
  viewerId: string;
  isAdmin: boolean;
}) {
  const router = useRouter();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");

  async function handleAdd(e: React.FormEvent) {
    e.preventDefault();
    if (!text.trim() || busy) return;
    setBusy(true);
    setError("");
    const result = await addCommentAction(submissionId, text);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setText("");
    router.refresh();
  }

  return (
    <section aria-labelledby="comments-title" className="flex flex-col gap-4">
      <h2 id="comments-title" className="font-heading text-xl text-gold-300">
        Комментарии ({comments.length})
      </h2>

      {comments.length === 0 ? (
        <p className="text-sm text-snow-200/60">Пока никто не написал — будьте первым ✨</p>
      ) : (
        <ul className="flex flex-col gap-3">
          {comments.map((c) => (
            <CommentItem
              key={`${c.id}-${c.updated_at}`}
              comment={c}
              canEdit={c.user_id === viewerId}
              canDelete={c.user_id === viewerId || isAdmin}
            />
          ))}
        </ul>
      )}

      <form onSubmit={handleAdd} className="flex flex-col gap-2">
        <label htmlFor="new-comment" className="sr-only">
          Ваш комментарий
        </label>
        <textarea
          id="new-comment"
          value={text}
          onChange={(e) => setText(e.target.value)}
          maxLength={MAX_COMMENT_LENGTH}
          rows={3}
          placeholder="Напишите что-нибудь тёплое…"
          className="resize-y rounded-xl border border-white/15 bg-night-950/60 px-4 py-3 text-sm text-snow-100 outline-none placeholder:text-snow-200/30 focus:border-gold-400"
        />
        {error && (
          <p role="alert" className="text-sm text-cranberry-400">
            {error}
          </p>
        )}
        <button
          type="submit"
          disabled={busy || !text.trim()}
          className="self-end rounded-full bg-cranberry-500 px-5 py-2 text-sm font-semibold text-snow-100 transition-colors hover:bg-cranberry-400 disabled:opacity-50"
        >
          {busy ? "Отправляем…" : "Отправить"}
        </button>
      </form>
    </section>
  );
}

function CommentItem({
  comment,
  canEdit,
  canDelete,
}: {
  comment: FeedComment;
  canEdit: boolean;
  canDelete: boolean;
}) {
  const router = useRouter();
  const [editing, setEditing] = useState(false);
  const [draft, setDraft] = useState(comment.body);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const edited = new Date(comment.updated_at).getTime() - new Date(comment.created_at).getTime() > 1000;

  async function save() {
    if (!draft.trim()) return;
    setBusy(true);
    setError("");
    const result = await editCommentAction(comment.id, draft);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    setEditing(false);
    router.refresh();
  }

  async function remove() {
    if (!window.confirm("Удалить комментарий?")) return;
    setBusy(true);
    setError("");
    const result = await deleteCommentAction(comment.id);
    setBusy(false);
    if (!result.ok) {
      setError(result.error);
      return;
    }
    router.refresh();
  }

  return (
    <li id={`comment-${comment.id}`} className="flex gap-3 rounded-xl bg-night-950/40 p-3">
      <Avatar person={comment.author} size="sm" />
      <div className="min-w-0 flex-1">
        <p className="text-sm">
          <span className="font-semibold text-snow-100">{displayName(comment.author)}</span>{" "}
          <span className="text-xs text-snow-200/50">
            {comment.created_label}
            {edited && " · изменено"}
          </span>
        </p>
        {editing ? (
          <div className="mt-2 flex flex-col gap-2">
            <textarea
              value={draft}
              onChange={(e) => setDraft(e.target.value)}
              maxLength={MAX_COMMENT_LENGTH}
              rows={3}
              aria-label="Редактирование комментария"
              className="resize-y rounded-xl border border-white/15 bg-night-950/60 px-3 py-2 text-sm text-snow-100 outline-none focus:border-gold-400"
            />
            <div className="flex gap-2">
              <button
                type="button"
                onClick={save}
                disabled={busy || !draft.trim()}
                className="rounded-full bg-pine-600 px-4 py-1.5 text-xs font-semibold text-snow-100 hover:bg-pine-700 disabled:opacity-50"
              >
                Сохранить
              </button>
              <button
                type="button"
                onClick={() => {
                  setDraft(comment.body);
                  setEditing(false);
                }}
                className="rounded-full px-3 py-1.5 text-xs text-snow-200/70 hover:text-snow-100"
              >
                Отмена
              </button>
            </div>
          </div>
        ) : (
          <RichText text={comment.body} className="mt-1 text-sm text-snow-200/90" />
        )}
        {!editing && (canEdit || canDelete) && (
          <div className="mt-1 flex gap-3 text-xs">
            {canEdit && (
              <button type="button" onClick={() => setEditing(true)} className="text-snow-200/50 hover:text-gold-300">
                Изменить
              </button>
            )}
            {canDelete && (
              <button type="button" onClick={remove} disabled={busy} className="text-snow-200/50 hover:text-cranberry-400">
                {canEdit ? "Удалить" : "Удалить 🛡️"}
              </button>
            )}
          </div>
        )}
        {error && <p className="mt-1 text-xs text-cranberry-400">{error}</p>}
      </div>
    </li>
  );
}
