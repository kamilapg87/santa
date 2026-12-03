import { describe, expect, it } from "vitest";
import { buildSingleCycleDraw, isSingleCycle, type Pair } from "@/lib/draw";

function ids(n: number) {
  return Array.from({ length: n }, (_, i) => `user-${i}`);
}

describe("buildSingleCycleDraw", () => {
  it("throws with fewer than 3 participants", () => {
    expect(() => buildSingleCycleDraw(ids(2))).toThrow();
    expect(() => buildSingleCycleDraw(ids(1))).toThrow();
    expect(() => buildSingleCycleDraw([])).toThrow();
  });

  it("produces a valid single cycle for various sizes, many trials", () => {
    for (const n of [3, 4, 5, 8, 13, 30]) {
      for (let trial = 0; trial < 200; trial += 1) {
        const pairs = buildSingleCycleDraw(ids(n));
        expect(pairs).toHaveLength(n);
        expect(isSingleCycle(pairs)).toBe(true);

        // никто не дарит себе
        for (const p of pairs) {
          expect(p.santa_id).not.toBe(p.giftee_id);
        }

        // нет взаимных пар A->B и B->A
        const asMap = new Map(pairs.map((p) => [p.santa_id, p.giftee_id]));
        for (const p of pairs) {
          expect(asMap.get(p.giftee_id)).not.toBe(p.santa_id);
        }

        // каждый ровно один раз santa и ровно один раз giftee
        const participants = ids(n);
        expect(new Set(pairs.map((p) => p.santa_id)).size).toBe(n);
        expect(new Set(pairs.map((p) => p.giftee_id)).size).toBe(n);
        expect(new Set(pairs.map((p) => p.santa_id))).toEqual(new Set(participants));
      }
    }
  }, 30_000); // тысячи жеребьёвок: под нагрузкой параллельных тестов БД дольше 5 с

  it("uses all participants as both santa and giftee exactly once", () => {
    const pairs = buildSingleCycleDraw(ids(6));
    const santas = pairs.map((p) => p.santa_id).sort();
    const giftees = pairs.map((p) => p.giftee_id).sort();
    expect(santas).toEqual(ids(6).slice().sort());
    expect(giftees).toEqual(ids(6).slice().sort());
  });
});

describe("isSingleCycle", () => {
  it("rejects a self-pair", () => {
    const pairs: Pair[] = [
      { santa_id: "a", giftee_id: "b" },
      { santa_id: "b", giftee_id: "b" },
      { santa_id: "c", giftee_id: "a" },
    ];
    expect(isSingleCycle(pairs)).toBe(false);
  });

  it("rejects a mutual A<->B pair embedded in a larger set (two separate cycles)", () => {
    // a<->b образуют 2-цикл, c<->d<->e образуют отдельный 3-цикл:
    // это не ОДИН цикл на 5 участников, хотя локально у каждого есть giftee.
    const pairs: Pair[] = [
      { santa_id: "a", giftee_id: "b" },
      { santa_id: "b", giftee_id: "a" },
      { santa_id: "c", giftee_id: "d" },
      { santa_id: "d", giftee_id: "e" },
      { santa_id: "e", giftee_id: "c" },
    ];
    expect(isSingleCycle(pairs)).toBe(false);
  });

  it("accepts a correct single cycle", () => {
    const pairs: Pair[] = [
      { santa_id: "a", giftee_id: "b" },
      { santa_id: "b", giftee_id: "c" },
      { santa_id: "c", giftee_id: "a" },
    ];
    expect(isSingleCycle(pairs)).toBe(true);
  });

  it("rejects duplicate santa entries", () => {
    const pairs: Pair[] = [
      { santa_id: "a", giftee_id: "b" },
      { santa_id: "a", giftee_id: "c" },
      { santa_id: "c", giftee_id: "b" },
    ];
    expect(isSingleCycle(pairs)).toBe(false);
  });
});
