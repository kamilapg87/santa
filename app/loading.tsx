/**
 * Экран загрузки для всех страниц. Благодаря ему Next.js заранее подгружает
 * «каркас» страницы и при клике сразу переключает экран, а не ждёт ответа
 * сервера на старой странице (раньше казалось, что кнопки не работают).
 */
export default function Loading() {
  return (
    <div role="status" aria-live="polite" className="mx-auto flex max-w-4xl flex-col items-center px-4 py-24">
      <span aria-hidden="true" className="animate-spin-slow text-5xl drop-shadow-[0_0_12px_rgba(200,225,255,0.7)]">
        ❄️
      </span>
      <p className="mt-4 font-heading text-xl text-gold-300">Эльфы несут страницу…</p>
      <div className="mt-8 flex w-full max-w-2xl flex-col gap-3" aria-hidden="true">
        <div className="h-6 w-1/2 animate-pulse rounded-lg bg-white/5" />
        <div className="h-4 w-3/4 animate-pulse rounded bg-white/5" />
        <div className="h-32 w-full animate-pulse rounded-2xl bg-white/5" />
      </div>
    </div>
  );
}
