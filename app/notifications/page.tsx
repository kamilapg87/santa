import { requireProfile } from "@/lib/auth";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { getAdventTasks, getAuthors } from "@/lib/advent-server";
import { REACTIONS, displayName, formatTashkentDateTime } from "@/lib/advent";
import NotificationList, { type NotificationView } from "./notification-list";

type NotificationRow = {
  id: string;
  type: string;
  actor_id: string | null;
  submission_id: string | null;
  comment_id: string | null;
  reaction: string | null;
  read_at: string | null;
  created_at: string;
  submission: { day_number: number } | { day_number: number }[] | null;
};

// Уведомления игры — без автора: по ним нельзя вычислить Санту.
const GAME_NOTIFICATIONS: Record<string, { icon: string; text: string; href: string }> = {
  game_added: { icon: "🎅", text: "Вас добавили в игру — у вас появился подопечный!", href: "/profile#giftee" },
  game_giftee_changed: {
    icon: "🔄",
    text: "Эльфы обновили список: у вас новый подопечный. Загляните в профиль",
    href: "/profile#giftee",
  },
  game_hint_received: { icon: "🎁", text: "Тайный Санта прислал вам подсказку", href: "/guess-santa" },
  game_hint_rejected: {
    icon: "✋",
    text: "Админ не пропустил вашу подсказку — она слишком явная. Попробуйте иначе",
    href: "/guess-santa",
  },
  game_reveal_question: {
    icon: "❓",
    text: "Ваш подопечный хочет узнать, кто его Санта. Согласны раскрыться?",
    href: "/guess-santa",
  },
  game_santa_revealed: { icon: "✨", text: "Ваш тайный Санта раскрыт!", href: "/guess-santa" },
  game_reveal_declined: { icon: "🤫", text: "Ваш Санта решил остаться тайным", href: "/guess-santa" },
  game_removed: {
    icon: "👋",
    text: "Админ исключил вас из обмена подарками. Если это ошибка — напишите админу",
    href: "/profile",
  },
  password_missing: {
    icon: "🔑",
    text: "Вы ещё не задали пароль для входа. Хотите входить быстрее — задайте его в профиле",
    href: "/profile#password",
  },
};

export default async function NotificationsPage() {
  await requireProfile();
  const supabase = await createSupabaseServerClient();

  const [{ data }, tasks] = await Promise.all([
    supabase
      .from("notifications")
      .select(
        "id, type, actor_id, submission_id, comment_id, reaction, read_at, created_at, submission:advent_submissions(day_number)"
      )
      .order("created_at", { ascending: false })
      .limit(100),
    getAdventTasks(supabase),
  ]);

  const rows = (data ?? []) as NotificationRow[];
  const authors = await getAuthors(
    supabase,
    rows.map((r) => r.actor_id).filter((id): id is string => Boolean(id))
  );
  const titleByDay = new Map(tasks.map((t) => [t.day_number, t.title]));

  const items: NotificationView[] = rows.map((r) => {
    const game = GAME_NOTIFICATIONS[r.type];
    if (game) {
      return {
        id: r.id,
        icon: game.icon,
        text: game.text,
        context: null,
        time: formatTashkentDateTime(r.created_at),
        unread: !r.read_at,
        href: game.href,
      };
    }
    const actor = displayName(r.actor_id ? authors.get(r.actor_id) : null);
    const submission = Array.isArray(r.submission) ? r.submission[0] : r.submission;
    const taskTitle = submission ? titleByDay.get(submission.day_number) : undefined;
    const emoji = REACTIONS.find((x) => x.kind === r.reaction)?.emoji ?? "✨";

    let text: string;
    if (r.type === "advent_comment_on_my_post") text = `${actor} прокомментировал(а) вашу публикацию`;
    else if (r.type === "advent_reaction_on_my_post") text = `${actor} отреагировал(а) ${emoji} на вашу публикацию`;
    else text = `${actor} написал(а) в обсуждении, где вы участвовали`;

    return {
      id: r.id,
      icon: r.type === "advent_reaction_on_my_post" ? emoji : "💬",
      text,
      context: taskTitle ? `«${taskTitle}»` : null,
      time: formatTashkentDateTime(r.created_at),
      unread: !r.read_at,
      href: r.submission_id
        ? `/advent/post/${r.submission_id}${r.comment_id ? `#comment-${r.comment_id}` : ""}`
        : "/advent/chat",
    };
  });

  return (
    <div className="mx-auto max-w-2xl px-4 py-10">
      <h1 className="font-heading text-3xl text-snow-100">Уведомления</h1>
      <p className="mt-1 text-sm text-snow-200/70">Тайный Санта, комментарии и реакции в адвенте.</p>
      <div className="mt-6">
        <NotificationList items={items} />
      </div>
    </div>
  );
}
