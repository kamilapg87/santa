/** Гирлянда-нитка под шапкой сайта: мерцающие лампочки по всей ширине. */
const COLORS = ["#e23a5c", "#d4af37", "#4fb0e8", "#7ed957", "#f3dd98"];

export default function LightString() {
  return (
    <div aria-hidden="true" className="pointer-events-none absolute inset-x-0 -bottom-3 h-4 overflow-hidden">
      <svg className="absolute inset-x-0 top-0 h-3 w-full" viewBox="0 0 100 3" preserveAspectRatio="none">
        <path d="M0,0.5 Q2.5,2.5 5,0.5 T10,0.5 T15,0.5 T20,0.5 T25,0.5 T30,0.5 T35,0.5 T40,0.5 T45,0.5 T50,0.5 T55,0.5 T60,0.5 T65,0.5 T70,0.5 T75,0.5 T80,0.5 T85,0.5 T90,0.5 T95,0.5 T100,0.5" fill="none" stroke="#2a3a63" strokeWidth="0.25" />
      </svg>
      <div className="absolute inset-x-0 top-0 flex justify-around">
        {Array.from({ length: 40 }, (_, i) => {
          const color = COLORS[i % COLORS.length];
          return (
            <span
              key={i}
              className="animate-twinkle mt-1 block h-2 w-1.5 rounded-full"
              style={{
                background: color,
                boxShadow: `0 0 6px ${color}`,
                animationDelay: `${(i % 6) * 0.35}s`,
              }}
            />
          );
        })}
      </div>
    </div>
  );
}
