/**
 * Узбекистан живёт по UTC+5 (UZT) весь год, без перехода на летнее время,
 * поэтому фиксированное смещение надёжнее и проще, чем парсинг Intl-таймзоны.
 */
export const TASHKENT_OFFSET_MS = 5 * 60 * 60 * 1000;

export type TashkentParts = {
  year: number;
  month: number; // 1-12
  day: number;
  hour: number;
  minute: number;
  second: number;
};

function shiftedUtcFields(date: Date): TashkentParts {
  const shifted = new Date(date.getTime() + TASHKENT_OFFSET_MS);
  return {
    year: shifted.getUTCFullYear(),
    month: shifted.getUTCMonth() + 1,
    day: shifted.getUTCDate(),
    hour: shifted.getUTCHours(),
    minute: shifted.getUTCMinutes(),
    second: shifted.getUTCSeconds(),
  };
}

/** Текущая дата/время в Ташкенте в виде частей (год/месяц/день/час/мин/сек). */
export function getTashkentParts(date: Date = new Date()): TashkentParts {
  return shiftedUtcFields(date);
}

/** Переводит дату-время по Ташкенту (без секунд) в абсолютный момент UTC. */
export function tashkentPartsToUtc(
  year: number,
  month: number,
  day: number,
  hour = 0,
  minute = 0,
  second = 0
): Date {
  const utcMs = Date.UTC(year, month - 1, day, hour, minute, second) - TASHKENT_OFFSET_MS;
  return new Date(utcMs);
}

/** Номер дня декабря по Ташкенту (1-31), или null, если сейчас не декабрь. */
export function tashkentDecemberDay(date: Date = new Date()): number | null {
  const parts = getTashkentParts(date);
  return parts.month === 12 ? parts.day : null;
}

/** Сколько миллисекунд осталось до 1 января 00:00 по Ташкенту. */
export function msUntilNewYearTashkent(date: Date = new Date()): number {
  const parts = getTashkentParts(date);
  const targetYear = parts.month === 12 && parts.day === 31 ? parts.year + 1 : parts.year + (parts.month === 1 ? 0 : 1);
  // Если уже 1 января после полуночи — цель всё равно "следующий" Новый год,
  // но для простоты отсчёт на главной всегда считает до ближайшего будущего 1 января.
  const target = tashkentPartsToUtc(parts.month === 1 && parts.day === 1 ? parts.year + 1 : targetYear, 1, 1, 0, 0, 0);
  const diff = target.getTime() - date.getTime();
  if (diff > 0) return diff;
  // fallback: ещё через год (на случай пограничных значений)
  const next = tashkentPartsToUtc(parts.year + 1, 1, 1, 0, 0, 0);
  return next.getTime() - date.getTime();
}

/** Дата в формате YYYY-MM-DD по Ташкенту — используется как "сегодня" для адвента. */
export function tashkentDateKey(date: Date = new Date()): string {
  const p = getTashkentParts(date);
  return `${p.year}-${String(p.month).padStart(2, "0")}-${String(p.day).padStart(2, "0")}`;
}
