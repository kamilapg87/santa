import Link from "next/link";
import { confirmMagicLink } from "./actions";

/**
 * Страница, на которую ведёт ссылка из письма. Сама по себе она не трогает
 * Supabase — почтовые сканеры (Safe Links и т.п.) открывают такие ссылки
 * автоматически, и если бы обмен токена происходил прямо тут при GET, они бы
 * «сжигали» одноразовый токен раньше настоящего пользователя. Поэтому вход
 * происходит только после настоящего клика по кнопке (submit формы).
 */
export default async function AuthConfirmPage({
  searchParams,
}: {
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>;
}) {
  const params = await searchParams;
  const tokenHash = typeof params.token_hash === "string" ? params.token_hash : null;
  const type = typeof params.type === "string" ? params.type : null;
  const next = typeof params.next === "string" ? params.next : "/profile";

  if (!tokenHash || !type) {
    return (
      <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-16 text-center">
        <h1 className="font-heading text-3xl text-snow-100">Ссылка недействительна</h1>
        <p className="text-sm text-snow-200/75">
          Эта ссылка для входа повреждена или устарела. Запросите новую на странице входа.
        </p>
        <Link href="/login" className="text-sm text-gold-300 hover:text-gold-400">
          ← К странице входа
        </Link>
      </div>
    );
  }

  return (
    <div className="mx-auto flex max-w-md flex-col gap-6 px-4 py-16 text-center">
      <h1 className="font-heading text-3xl text-snow-100">Вход в Тайный офис Санты</h1>
      <p className="text-sm text-snow-200/75">Нажмите кнопку ниже, чтобы завершить вход.</p>
      <form action={confirmMagicLink} className="flex flex-col gap-4">
        <input type="hidden" name="token_hash" value={tokenHash} />
        <input type="hidden" name="type" value={type} />
        <input type="hidden" name="next" value={next} />
        <button
          type="submit"
          className="rounded-full bg-cranberry-500 px-6 py-3 text-base font-semibold text-snow-100 transition-colors hover:bg-cranberry-400"
        >
          Войти
        </button>
      </form>
    </div>
  );
}
