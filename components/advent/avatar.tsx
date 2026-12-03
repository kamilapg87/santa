import { departmentColor } from "@/components/house";
import { initials, type PersonName } from "@/lib/advent";

/** Аватар из инициалов в цвете отдела (тот же цвет, что у домика в Деревне). */
export default function Avatar({
  person,
  size = "md",
}: {
  person: (PersonName & { department?: string | null }) | null;
  size?: "sm" | "md";
}) {
  const dims = size === "sm" ? "h-7 w-7 text-[11px]" : "h-10 w-10 text-sm";
  return (
    <span
      aria-hidden="true"
      className={`inline-flex shrink-0 items-center justify-center rounded-full font-bold text-snow-100 ring-2 ring-night-950 ${dims}`}
      style={{ backgroundColor: departmentColor(person?.department ?? null) }}
    >
      {initials(person)}
    </span>
  );
}
