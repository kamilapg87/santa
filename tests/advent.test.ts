import { describe, expect, it } from "vitest";
import { adventDayState, canSubmit, pluralize, splitLinks, validateImageFile } from "@/lib/advent";
import { tashkentDateKey } from "@/lib/time";
import { OTHER_DEPARTMENT, resolveDepartment } from "@/lib/departments";

describe("adventDayState (копия public.advent_day_state)", () => {
  it.each([
    ["2026-12-05", "2026-12-04", "future"],
    ["2026-12-05", "2026-12-05", "today"],
    ["2026-12-05", "2026-12-06", "yesterday"],
    ["2026-12-05", "2026-12-07", "past"],
    ["2026-12-31", "2026-12-31", "today"],
    ["2026-12-31", "2027-01-01", "past"],
    ["2026-12-30", "2026-12-31", "yesterday"],
  ] as const)("задание %s, сегодня %s → %s", (task, today, expected) => {
    expect(adventDayState(task, today)).toBe(expected);
  });

  it("выполнять можно только сегодня и вчера", () => {
    expect(canSubmit("today")).toBe(true);
    expect(canSubmit("yesterday")).toBe(true);
    expect(canSubmit("future")).toBe(false);
    expect(canSubmit("past")).toBe(false);
  });

  it("день меняется в 00:00 по Ташкенту, а не по UTC и не по времени браузера", () => {
    expect(tashkentDateKey(new Date("2026-12-09T18:59:59Z"))).toBe("2026-12-09");
    expect(tashkentDateKey(new Date("2026-12-09T19:00:00Z"))).toBe("2026-12-10");
    expect(tashkentDateKey(new Date("2026-12-31T19:00:00Z"))).toBe("2027-01-01");
  });
});

describe("splitLinks", () => {
  it("выделяет только http(s)-ссылки и не забирает знаки препинания", () => {
    expect(splitLinks("Слушайте https://music.example/x?a=1. Класс!")).toEqual([
      { type: "text", value: "Слушайте " },
      { type: "link", value: "https://music.example/x?a=1" },
      { type: "text", value: ". Класс!" },
    ]);
  });

  it("не превращает javascript: и разметку в ссылки", () => {
    const parts = splitLinks('javascript:alert(1) <img src=x onerror="alert(1)">');
    expect(parts.every((p) => p.type === "text")).toBe(true);
  });
});

describe("validateImageFile", () => {
  it("принимает JPG/PNG/WebP/GIF до 10 МБ", () => {
    expect(validateImageFile({ name: "a.jpg", type: "image/jpeg", size: 1024 })).toBeNull();
    expect(validateImageFile({ name: "a.gif", type: "image/gif", size: 10 * 1024 * 1024 })).toBeNull();
  });

  it("отклоняет другие типы и слишком большие файлы", () => {
    expect(validateImageFile({ name: "a.svg", type: "image/svg+xml", size: 10 })).toMatch(/поддерживаются/);
    expect(validateImageFile({ name: "a.png", type: "image/png", size: 10 * 1024 * 1024 + 1 })).toMatch(/10 МБ/);
  });
});

describe("resolveDepartment", () => {
  it("берёт отдел из списка или текст из «Другое», чужие значения отбрасывает", () => {
    expect(resolveDepartment("АБС (Тестеры)", "")).toBe("АБС (Тестеры)");
    expect(resolveDepartment(OTHER_DEPARTMENT, "  Бухгалтерия ")).toBe("Бухгалтерия");
    expect(resolveDepartment("Взломщики", "")).toBe("");
    expect(resolveDepartment(OTHER_DEPARTMENT, "   ")).toBe("");
  });
});

describe("pluralize", () => {
  it.each([
    [1, "выполнение"],
    [3, "выполнения"],
    [5, "выполнений"],
    [11, "выполнений"],
    [21, "выполнение"],
    [24, "выполнения"],
  ])("%i → %s", (n, word) => {
    expect(pluralize(n, "выполнение", "выполнения", "выполнений")).toBe(word);
  });
});
