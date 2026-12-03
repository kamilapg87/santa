import Link from "next/link";
import { displayName, formatTashkentDateTime, pluralize } from "@/lib/advent";
import type { FeedPost } from "@/lib/advent-server";
import Avatar from "./avatar";
import DeletePostButton from "./delete-post-button";
import ImageGallery from "./image-gallery";
import ReactionBar from "./reaction-bar";
import RichText from "./rich-text";

export default function PostCard({
  post,
  viewerId,
  isAdmin,
  detailed = false,
}: {
  post: FeedPost;
  viewerId: string;
  isAdmin: boolean;
  detailed?: boolean;
}) {
  const isOwn = post.user_id === viewerId;
  const edited = new Date(post.updated_at).getTime() - new Date(post.created_at).getTime() > 1000;
  const postHref = `/advent/post/${post.id}`;

  return (
    <article
      className={`rounded-2xl border bg-night-900/50 p-4 sm:p-5 ${
        isOwn ? "border-pine-600/60" : "border-white/10"
      }`}
    >
      <header className="flex items-center gap-3">
        <Avatar person={post.author} />
        <div className="min-w-0 flex-1">
          <p className="truncate font-semibold text-snow-100">
            {displayName(post.author)}
            {isOwn && <span className="ml-2 text-xs font-normal text-pine-600">это вы</span>}
          </p>
          <p className="text-xs text-snow-200/50">
            <time dateTime={post.created_at}>{formatTashkentDateTime(post.created_at)}</time>
            {edited && " · изменено"}
          </p>
        </div>
        {isAdmin && !isOwn && <DeletePostButton submissionId={post.id} day={post.day_number} moderation />}
      </header>

      {post.body &&
        (detailed ? (
          <RichText text={post.body} className="mt-3 text-sm leading-relaxed text-snow-200/90" />
        ) : (
          <RichText
            text={post.body.length > 600 ? `${post.body.slice(0, 600)}…` : post.body}
            className="mt-3 text-sm leading-relaxed text-snow-200/90"
          />
        ))}

      <ImageGallery images={post.images} compact={!detailed} />

      <footer className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <ReactionBar
          key={`${post.myReaction}-${post.reactions.heart}-${post.reactions.tree}-${post.reactions.laugh}`}
          submissionId={post.id}
          counts={post.reactions}
          myReaction={post.myReaction}
          isOwn={isOwn}
        />
        {!detailed && (
          <Link
            href={postHref}
            className="rounded-full px-3 py-1 text-sm text-snow-200/70 transition-colors hover:bg-white/5 hover:text-gold-300"
          >
            💬 {post.commentCount} {pluralize(post.commentCount, "комментарий", "комментария", "комментариев")}
          </Link>
        )}
      </footer>
    </article>
  );
}
