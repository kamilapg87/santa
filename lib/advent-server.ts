import "server-only";
import type { SupabaseClient } from "@supabase/supabase-js";
import { ADVENT_BUCKET, adventDayState, formatTashkentDateTime, type DayState, type ReactionKind, type SubmissionType } from "@/lib/advent";

export type AdventTask = {
  day_number: number;
  title: string;
  content: string;
  submission_type: SubmissionType;
  image_path: string | null;
  task_date: string;
  points_value: number;
  is_active: boolean;
};

export type AdventTaskView = AdventTask & {
  state: DayState;
  imageUrl: string | null;
};

export type Author = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  department: string | null;
};

export type FeedImage = { path: string; url: string | null };

export type FeedPost = {
  id: string;
  day_number: number;
  user_id: string;
  body: string | null;
  created_at: string;
  updated_at: string;
  author: Author | null;
  images: FeedImage[];
  reactions: Record<ReactionKind, number>;
  myReaction: ReactionKind | null;
  commentCount: number;
};

export type FeedComment = {
  id: string;
  submission_id: string;
  user_id: string;
  body: string;
  created_at: string;
  updated_at: string;
  author: Author | null;
  /** Отформатировано на сервере — чтобы не было расхождений гидратации в клиентском компоненте. */
  created_label: string;
};

const TASK_COLUMNS = "day_number, title, content, submission_type, image_path, task_date, points_value, is_active";
const SIGNED_URL_TTL_SECONDS = 60 * 60;

export async function signImageUrls(supabase: SupabaseClient, paths: string[]) {
  const urls = new Map<string, string>();
  if (paths.length === 0) return urls;
  const { data } = await supabase.storage.from(ADVENT_BUCKET).createSignedUrls(paths, SIGNED_URL_TTL_SECONDS);
  for (const item of data ?? []) {
    if (item.path && item.signedUrl) urls.set(item.path, item.signedUrl);
  }
  return urls;
}

export async function getAuthors(supabase: SupabaseClient, ids: string[]) {
  const map = new Map<string, Author>();
  const unique = [...new Set(ids)];
  if (unique.length === 0) return map;
  const { data } = await supabase.rpc("advent_authors", { p_ids: unique });
  for (const a of (data ?? []) as Author[]) map.set(a.id, a);
  return map;
}

/** Активные задания (RLS отдаёт скрытые дни только админу — их отфильтровываем явно). */
export async function getAdventTasks(supabase: SupabaseClient): Promise<AdventTaskView[]> {
  const { data } = await supabase
    .from("advent_days")
    .select(TASK_COLUMNS)
    .eq("is_active", true)
    .order("day_number");
  const tasks = (data ?? []) as AdventTask[];
  return tasks.map((t) => ({ ...t, state: adventDayState(t.task_date), imageUrl: null }));
}

export async function getAdventTask(supabase: SupabaseClient, day: number): Promise<AdventTaskView | null> {
  const { data } = await supabase
    .from("advent_days")
    .select(TASK_COLUMNS)
    .eq("day_number", day)
    .eq("is_active", true)
    .maybeSingle();
  if (!data) return null;
  const task = data as AdventTask;
  const urls = task.image_path ? await signImageUrls(supabase, [task.image_path]) : new Map<string, string>();
  return {
    ...task,
    state: adventDayState(task.task_date),
    imageUrl: task.image_path ? (urls.get(task.image_path) ?? null) : null,
  };
}

/** open_from — с какого дня можно прочитать задание (обычно накануне, админ может открыть раньше). */
export type CalendarCell = { day_number: number; task_date: string; is_open: boolean; open_from: string };

/**
 * Все активные дни (номер и дата) — для сетки календаря. Текст заданий позже
 * «завтра» закрыт RLS, поэтому закрытые дни рисуются замком без содержимого.
 */
export async function getAdventCalendar(supabase: SupabaseClient): Promise<CalendarCell[]> {
  const { data } = await supabase.rpc("advent_calendar");
  return (data ?? []) as CalendarCell[];
}

export async function getDayCounts(supabase: SupabaseClient) {
  const { data } = await supabase.rpc("advent_day_counts");
  const map = new Map<number, number>();
  for (const row of (data ?? []) as { day_number: number; submissions: number }[]) {
    map.set(row.day_number, row.submissions);
  }
  return map;
}

/** Дни, в которых у текущего пользователя есть публикация. */
export async function getMySubmissionDays(supabase: SupabaseClient, userId: string) {
  const { data } = await supabase.from("advent_submissions").select("day_number").eq("user_id", userId);
  return new Set(((data ?? []) as { day_number: number }[]).map((r) => r.day_number));
}

type SubmissionRow = {
  id: string;
  day_number: number;
  user_id: string;
  body: string | null;
  created_at: string;
  updated_at: string;
};

/** Собирает карточки публикаций: авторы, подписанные ссылки на фото, счётчики. */
async function hydratePosts(supabase: SupabaseClient, rows: SubmissionRow[]): Promise<FeedPost[]> {
  if (rows.length === 0) return [];
  const ids = rows.map((r) => r.id);

  const [{ data: images }, { data: stats }, authors] = await Promise.all([
    supabase
      .from("advent_submission_images")
      .select("submission_id, storage_path, position")
      .in("submission_id", ids)
      .order("position"),
    supabase.rpc("advent_post_stats", { p_ids: ids }),
    getAuthors(
      supabase,
      rows.map((r) => r.user_id)
    ),
  ]);

  const imageRows = (images ?? []) as { submission_id: string; storage_path: string }[];
  const urls = await signImageUrls(
    supabase,
    imageRows.map((i) => i.storage_path)
  );
  const statsById = new Map(
    ((stats ?? []) as {
      submission_id: string;
      comment_count: number;
      heart: number;
      tree: number;
      laugh: number;
      my_reaction: ReactionKind | null;
    }[]).map((s) => [s.submission_id, s])
  );

  return rows.map((r) => {
    const s = statsById.get(r.id);
    return {
      ...r,
      author: authors.get(r.user_id) ?? null,
      images: imageRows
        .filter((i) => i.submission_id === r.id)
        .map((i) => ({ path: i.storage_path, url: urls.get(i.storage_path) ?? null })),
      reactions: { heart: s?.heart ?? 0, tree: s?.tree ?? 0, laugh: s?.laugh ?? 0 },
      myReaction: s?.my_reaction ?? null,
      commentCount: s?.comment_count ?? 0,
    };
  });
}

const SUBMISSION_COLUMNS = "id, day_number, user_id, body, created_at, updated_at";

export async function getDayFeed(supabase: SupabaseClient, day: number) {
  const { data } = await supabase
    .from("advent_submissions")
    .select(SUBMISSION_COLUMNS)
    .eq("day_number", day)
    .order("created_at", { ascending: false });
  return hydratePosts(supabase, (data ?? []) as SubmissionRow[]);
}

export async function getPost(supabase: SupabaseClient, id: string) {
  const { data } = await supabase.from("advent_submissions").select(SUBMISSION_COLUMNS).eq("id", id).maybeSingle();
  if (!data) return null;
  const [post] = await hydratePosts(supabase, [data as SubmissionRow]);
  return post;
}

export async function getComments(supabase: SupabaseClient, submissionId: string): Promise<FeedComment[]> {
  const { data } = await supabase
    .from("advent_comments")
    .select("id, submission_id, user_id, body, created_at, updated_at")
    .eq("submission_id", submissionId)
    .order("created_at");
  const rows = (data ?? []) as Omit<FeedComment, "author" | "created_label">[];
  const authors = await getAuthors(
    supabase,
    rows.map((r) => r.user_id)
  );
  return rows.map((r) => ({
    ...r,
    author: authors.get(r.user_id) ?? null,
    created_label: formatTashkentDateTime(r.created_at),
  }));
}

/** Кто какую реакцию поставил — для подробного просмотра публикации. */
export async function getReactors(supabase: SupabaseClient, submissionId: string) {
  const { data } = await supabase
    .from("advent_reactions")
    .select("user_id, reaction")
    .eq("submission_id", submissionId)
    .order("created_at");
  const rows = (data ?? []) as { user_id: string; reaction: ReactionKind }[];
  const authors = await getAuthors(
    supabase,
    rows.map((r) => r.user_id)
  );
  return rows.map((r) => ({ reaction: r.reaction, author: authors.get(r.user_id) ?? null }));
}

export type ChatMessage = {
  id: string;
  user_id: string;
  body: string;
  created_at: string;
  created_label: string;
  author: Author | null;
};

/** Последние сообщения общего чата в хронологическом порядке. */
export async function getChatMessages(supabase: SupabaseClient, limit = 100): Promise<ChatMessage[]> {
  const { data } = await supabase
    .from("chat_messages")
    .select("id, user_id, body, created_at")
    .order("created_at", { ascending: false })
    .limit(limit);
  const rows = ((data ?? []) as Omit<ChatMessage, "author" | "created_label">[]).reverse();
  const authors = await getAuthors(
    supabase,
    rows.map((r) => r.user_id)
  );
  return rows.map((r) => ({
    ...r,
    author: authors.get(r.user_id) ?? null,
    created_label: formatTashkentDateTime(r.created_at),
  }));
}

export function parseDayParam(raw: string): number | null {
  if (!/^\d{1,2}$/.test(raw)) return null;
  const n = Number(raw);
  return n >= 1 && n <= 31 ? n : null;
}

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

export function isUuid(value: string) {
  return UUID_RE.test(value);
}
