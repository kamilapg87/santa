/** Отделы для анкеты. «Другое» — свободный ввод своего названия. */
export const DEPARTMENTS = ["АБС (Тестеры)", "АБС (Разработчики)", "АБС (Аналитики)", "Админы"] as const;

export const OTHER_DEPARTMENT = "__other__";

/** Отдел из формы: значение списка либо текст из поля «Другое». */
export function resolveDepartment(choice: string, other: string): string {
  if (choice === OTHER_DEPARTMENT) return other.trim().slice(0, 100);
  return (DEPARTMENTS as readonly string[]).includes(choice) ? choice : "";
}
