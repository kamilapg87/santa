export default function AdventLoading() {
  return (
    <div role="status" aria-live="polite" className="flex flex-col gap-4">
      <span className="sr-only">Загружаем адвент…</span>
      <div className="h-8 w-56 animate-pulse rounded-lg bg-white/5" />
      <div className="h-4 w-80 max-w-full animate-pulse rounded bg-white/5" />
      <div className="mt-4 grid grid-cols-4 gap-2 sm:grid-cols-6 md:grid-cols-7">
        {Array.from({ length: 14 }, (_, i) => (
          <div key={i} className="aspect-square animate-pulse rounded-xl bg-white/5" />
        ))}
      </div>
    </div>
  );
}
