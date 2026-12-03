import type { FeedImage } from "@/lib/advent-server";

export default function ImageGallery({ images, compact = false }: { images: FeedImage[]; compact?: boolean }) {
  if (images.length === 0) return null;
  const single = images.length === 1;
  return (
    <div className={`mt-3 grid gap-2 ${single ? "grid-cols-1" : "grid-cols-2 sm:grid-cols-3"}`}>
      {images.map((img, i) =>
        img.url ? (
          <a
            key={img.path}
            href={img.url}
            target="_blank"
            rel="noopener noreferrer"
            className={`group block overflow-hidden rounded-xl border border-white/10 bg-night-950/60 ${
              single ? "" : "aspect-square"
            }`}
          >
            {/* Подписанные ссылки Supabase Storage живут час — next/image здесь не нужен. */}
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={img.url}
              alt={`Фото ${i + 1}`}
              loading="lazy"
              className={`w-full transition-transform duration-300 group-hover:scale-[1.02] ${
                single ? (compact ? "max-h-80 object-cover" : "max-h-[32rem] object-contain") : "h-full object-cover"
              }`}
            />
          </a>
        ) : (
          <div
            key={img.path}
            className="flex aspect-square items-center justify-center rounded-xl border border-white/10 text-xs text-snow-200/40"
          >
            Фото недоступно
          </div>
        )
      )}
    </div>
  );
}
