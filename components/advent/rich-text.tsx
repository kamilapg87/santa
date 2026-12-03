import { splitLinks } from "@/lib/advent";

/** Безопасный вывод пользовательского текста: React экранирует всё, ссылками становятся только http(s). */
export default function RichText({ text, className = "" }: { text: string; className?: string }) {
  return (
    <p className={`whitespace-pre-wrap break-words ${className}`}>
      {splitLinks(text).map((part, i) =>
        part.type === "link" ? (
          <a
            key={i}
            href={part.value}
            target="_blank"
            rel="noopener noreferrer nofollow"
            className="text-gold-300 underline decoration-gold-500/50 underline-offset-2 hover:text-gold-400"
          >
            {part.value}
          </a>
        ) : (
          <span key={i}>{part.value}</span>
        )
      )}
    </p>
  );
}
