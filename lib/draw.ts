export type Pair = { santa_id: string; giftee_id: string };

/**
 * Строит случайную перестановку участников в один цикл: равномерный
 * Fisher–Yates, затем каждый santa дарит следующему по кругу. По построению
 * это гарантирует отсутствие self-пар и пар A↔B (цикл длины 2 возможен
 * только при n=2, что заблокировано минимумом участников = 3).
 */
export function buildSingleCycleDraw(participantIds: string[]): Pair[] {
  if (participantIds.length < 3) {
    throw new Error("Нужно минимум 3 участника для жеребьёвки");
  }

  const shuffled = [...participantIds];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(Math.random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }

  return shuffled.map((santaId, index) => ({
    santa_id: santaId,
    giftee_id: shuffled[(index + 1) % shuffled.length],
  }));
}

/** Проверяет, что пары образуют ровно один цикл, покрывающий всех участников. */
export function isSingleCycle(pairs: Pair[]): boolean {
  if (pairs.length === 0) return false;

  const nextOf = new Map<string, string>();
  const santas = new Set<string>();
  const giftees = new Set<string>();

  for (const { santa_id, giftee_id } of pairs) {
    if (santa_id === giftee_id) return false;
    if (nextOf.has(santa_id)) return false; // дубль santa
    nextOf.set(santa_id, giftee_id);
    santas.add(santa_id);
    giftees.add(giftee_id);
  }

  if (santas.size !== pairs.length || giftees.size !== pairs.length) return false;
  if (santas.size !== giftees.size) return false;
  for (const s of santas) {
    if (!giftees.has(s)) return false; // santa должен быть и чьим-то giftee
  }

  const start = pairs[0].santa_id;
  let current = start;
  let steps = 0;
  const visited = new Set<string>();

  do {
    if (visited.has(current)) return false;
    visited.add(current);
    const next = nextOf.get(current);
    if (!next) return false;
    current = next;
    steps += 1;
    if (steps > pairs.length) return false;
  } while (current !== start);

  return steps === pairs.length && visited.size === pairs.length;
}
