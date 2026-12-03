/**
 * Общие правила и константы адвента — используются и на сервере, и в браузере.
 * Источник истины для временных ограничений — база (advent_day_state() в
 * 0011_advent_social.sql); эта функция лишь повторяет её, чтобы правильно
 * показать кнопки. Сервер всё равно перепроверяет каждое действие.
 */
import { tashkentDateKey } from "@/lib/time";

export type SubmissionType = "photo" | "text" | "link" | "image";
export type DayState = "future" | "today" | "yesterday" | "past";
export type ReactionKind = "heart" | "tree" | "laugh";

export const ADVENT_BUCKET = "advent";
export const MAX_IMAGES = 5;
export const MAX_IMAGE_BYTES = 10 * 1024 * 1024;
export const ALLOWED_IMAGE_TYPES = ["image/jpeg", "image/png", "image/webp", "image/gif"] as const;
export const MAX_BODY_LENGTH = 4000;
export const MAX_COMMENT_LENGTH = 2000;
export const MAX_CHAT_LENGTH = 1000;

export const REACTIONS: { kind: ReactionKind; emoji: string; label: string }[] = [
  { kind: "heart", emoji: "❤️", label: "Нравится" },
  { kind: "tree", emoji: "🎄", label: "Праздничненько" },
  { kind: "laugh", emoji: "😂", label: "Смешно" },
];

export const SUBMISSION_TYPE_LABELS: Record<SubmissionType, string> = {
  photo: "Фото желательно",
  text: "Текст",
  link: "Текст или ссылка",
  image: "Картинка",
};

/** Подсказка в форме выполнения — фото нигде не обязательно. */
export const SUBMISSION_TYPE_HINTS: Record<SubmissionType, string> = {
  photo: "Поделись своей находкой! Будет здорово, если прикрепишь фотографию 📸",
  text: "Напиши пару строк — коллегам будет интересно почитать ✍️",
  link: "Можно вставить ссылку на песню или фильм и пару слов о нём 🎶",
  image: "Прикрепи GIF, мем или картинку — можно добавить и подпись 🖼️",
};

export const DAY_STATE_LABELS: Record<DayState, string> = {
  future: "Скоро",
  today: "Сегодня",
  yesterday: "Вчера — ещё можно успеть",
  past: "Завершено",
};

function addDays(dateKey: string, days: number) {
  const [y, m, d] = dateKey.split("-").map(Number);
  const date = new Date(Date.UTC(y, m - 1, d + days));
  return date.toISOString().slice(0, 10);
}

/** С какой даты задание можно прочитать: накануне своего дня (см. advent_days_select_open_or_admin). */
export function readableFrom(taskDate: string) {
  return addDays(taskDate, -1);
}

/** Повторяет public.advent_day_state(task_date, today). Даты в формате YYYY-MM-DD. */
export function adventDayState(taskDate: string, today: string = tashkentDateKey()): DayState {
  if (today < taskDate) return "future";
  if (today > `${taskDate.slice(0, 4)}-12-31`) return "past";
  if (today === taskDate) return "today";
  if (today === addDays(taskDate, 1)) return "yesterday";
  return "past";
}

export function canSubmit(state: DayState) {
  return state === "today" || state === "yesterday";
}

export type PersonName = {
  first_name: string | null;
  last_name: string | null;
};

export function displayName(person: PersonName | null | undefined) {
  if (!person) return "Участник";
  return `${person.first_name ?? ""} ${person.last_name ?? ""}`.trim() || "Участник";
}

export function initials(person: PersonName | null | undefined) {
  const letters = `${person?.first_name?.[0] ?? ""}${person?.last_name?.[0] ?? ""}`.toUpperCase();
  return letters || "🎅";
}

const RU_MONTHS_GENITIVE = [
  "января", "февраля", "марта", "апреля", "мая", "июня",
  "июля", "августа", "сентября", "октября", "ноября", "декабря",
];

/** «5 декабря» из YYYY-MM-DD. */
export function formatTaskDate(dateKey: string) {
  const [, m, d] = dateKey.split("-").map(Number);
  return `${d} ${RU_MONTHS_GENITIVE[m - 1]}`;
}

/** Время публикации по Ташкенту, независимо от часового пояса браузера/сервера. */
export function formatTashkentDateTime(iso: string) {
  return new Intl.DateTimeFormat("ru-RU", {
    timeZone: "Asia/Tashkent",
    day: "numeric",
    month: "long",
    hour: "2-digit",
    minute: "2-digit",
  }).format(new Date(iso));
}

export type TextPart = { type: "text"; value: string } | { type: "link"; value: string };

/**
 * Разбивает текст на обычные куски и http(s)-ссылки. Рендер идёт через React
 * (экранирование), а ссылками становятся только http/https — никаких
 * javascript:/data: URL и никакого dangerouslySetInnerHTML.
 */
export function splitLinks(text: string): TextPart[] {
  const parts: TextPart[] = [];
  const re = /https?:\/\/[^\s<>"']+/gi;
  let last = 0;
  for (const match of text.matchAll(re)) {
    let url = match[0];
    // Знаки препинания в конце предложения не считаем частью ссылки.
    const trailing = url.match(/[.,!?;:)»]+$/)?.[0] ?? "";
    if (trailing) url = url.slice(0, -trailing.length);
    const start = match.index ?? 0;
    if (start > last) parts.push({ type: "text", value: text.slice(last, start) });
    parts.push({ type: "link", value: url });
    last = start + url.length;
  }
  if (last < text.length) parts.push({ type: "text", value: text.slice(last) });
  return parts;
}

export function fileExtension(file: { name: string; type: string }) {
  switch (file.type) {
    case "image/jpeg":
      return "jpg";
    case "image/png":
      return "png";
    case "image/webp":
      return "webp";
    case "image/gif":
      return "gif";
    default:
      return null;
  }
}

/** Проверка файла до загрузки (сервер Storage проверяет тип и размер ещё раз). */
export function validateImageFile(file: { name: string; type: string; size: number }): string | null {
  if (!(ALLOWED_IMAGE_TYPES as readonly string[]).includes(file.type)) {
    return `«${file.name}»: поддерживаются JPG, PNG, WebP и GIF`;
  }
  if (file.size > MAX_IMAGE_BYTES) {
    return `«${file.name}» больше 10 МБ`;
  }
  return null;
}

export function pluralize(n: number, one: string, few: string, many: string) {
  const mod10 = n % 10;
  const mod100 = n % 100;
  if (mod10 === 1 && mod100 !== 11) return one;
  if (mod10 >= 2 && mod10 <= 4 && (mod100 < 12 || mod100 > 14)) return few;
  return many;
}
