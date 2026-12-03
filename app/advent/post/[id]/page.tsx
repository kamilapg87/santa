import Link from "next/link";
import { notFound } from "next/navigation";
import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdventTask, getComments, getPost, getReactors, isUuid } from "@/lib/advent-server";
import { REACTIONS, canSubmit, displayName, formatTaskDate } from "@/lib/advent";
import CommentsSection from "@/components/advent/comments-section";
import PostCard from "@/components/advent/post-card";

export default async function AdventPostPage({ params }: { params: Promise<{ id: string }> }) {
  const profile = await requireProfile();
  const { id } = await params;
  if (!isUuid(id)) notFound();

  const supabase = await createSupabaseServerClient();
  const post = await getPost(supabase, id);
  if (!post) {
    return (
      <div className="rounded-2xl border border-white/10 bg-night-900/50 p-8 text-center">
        <h1 data-no-candy className="font-heading text-2xl text-snow-100">Публикация не найдена</h1>
        <p className="mt-2 text-sm text-snow-200/70">Возможно, автор или модератор её удалил.</p>
        <Link href="/advent" className="mt-4 inline-block text-sm text-gold-300 hover:text-gold-400">
          ← К заданиям
        </Link>
      </div>
    );
  }

  const [task, comments, reactors] = await Promise.all([
    getAdventTask(supabase, post.day_number),
    getComments(supabase, post.id),
    getReactors(supabase, post.id),
  ]);

  return (
    <div className="mx-auto flex max-w-3xl flex-col gap-6">
      <Link href={`/advent/day/${post.day_number}`} className="text-sm text-snow-200/70 hover:text-gold-300">
        ← {task ? `${formatTaskDate(task.task_date)} · ${task.title}` : "К заданию"}
      </Link>

      <PostCard post={post} viewerId={profile.id} isAdmin={profile.role === "admin"} detailed />

      {post.user_id === profile.id && task && canSubmit(task.state) && (
        <Link href={`/advent/day/${post.day_number}#my`} className="-mt-3 text-sm text-snow-200/70 hover:text-gold-300">
          ✏️ Редактировать или удалить публикацию
        </Link>
      )}

      {reactors.length > 0 && (
        <details className="rounded-2xl border border-white/10 bg-night-900/40 p-4 text-sm">
          <summary className="cursor-pointer text-snow-200/80">Кто отреагировал ({reactors.length})</summary>
          <ul className="mt-3 flex flex-col gap-1.5">
            {REACTIONS.map((r) => {
              const names = reactors.filter((x) => x.reaction === r.kind).map((x) => displayName(x.author));
              if (names.length === 0) return null;
              return (
                <li key={r.kind} className="text-snow-200/75">
                  <span aria-label={r.label}>{r.emoji}</span> {names.join(", ")}
                </li>
              );
            })}
          </ul>
        </details>
      )}

      <div className="rounded-2xl border border-white/10 bg-night-900/50 p-5 sm:p-6">
        <CommentsSection
          submissionId={post.id}
          comments={comments}
          viewerId={profile.id}
          isAdmin={profile.role === "admin"}
        />
      </div>
    </div>
  );
}
