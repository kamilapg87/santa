export default function RevealResult({
  result,
}: {
  result: { real_santa_name: string; matched: boolean } | null;
}) {
  if (!result) {
    return (
      <p className="mt-4 text-snow-200/75">
        Санты раскрыты, но для вас пока нет данных — обратитесь к админу.
      </p>
    );
  }

  return (
    <div className="mt-6 rounded-2xl border border-gold-500/40 bg-night-900/60 p-8 text-center">
      <p className="text-sm uppercase tracking-widest text-snow-200/60">Твоим Сантой был…</p>
      <p className="mt-3 font-heading text-3xl text-gold-300">{result.real_santa_name}</p>
      <p className="mt-4 text-lg text-snow-100">
        {result.matched ? "Вы угадали! 🎉" : "Почти — в следующем году получится 😉"}
      </p>
    </div>
  );
}
