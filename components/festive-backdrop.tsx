/**
 * Неподвижный праздничный фон на весь экран: ночное небо, мерцающие звёзды,
 * северное сияние, луна и заснеженные холмы с ёлками. Слой position: fixed,
 * поэтому при прокрутке фон не обрывается в чёрный, как раньше (градиент был
 * на body и заканчивался на высоте первого экрана).
 */

// Детерминированный генератор: одинаковые звёзды на сервере и клиенте.
function seeded(seed: number) {
  let s = seed;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const rand = seeded(20261205);
const STARS = Array.from({ length: 110 }, () => ({
  left: rand() * 100,
  top: rand() * 70,
  size: rand() < 0.15 ? 3 : rand() < 0.5 ? 2 : 1,
  delay: rand() * 4,
  duration: 2 + rand() * 3,
}));

function Pine({ x, h, fill }: { x: number; h: number; fill: string }) {
  const w = h * 0.55;
  return (
    <g transform={`translate(${x}, 0)`}>
      <polygon points={`0,${-h} ${-w / 2},${-h * 0.45} ${w / 2},${-h * 0.45}`} fill={fill} />
      <polygon points={`0,${-h * 0.75} ${-w * 0.65},${-h * 0.15} ${w * 0.65},${-h * 0.15}`} fill={fill} />
      <polygon points={`0,${-h * 0.5} ${-w * 0.8},0 ${w * 0.8},0`} fill={fill} />
      {/* снег на ветках */}
      <polygon points={`0,${-h} ${-w * 0.12},${-h * 0.86} ${w * 0.12},${-h * 0.86}`} fill="#eef2fb" opacity="0.7" />
    </g>
  );
}

export default function FestiveBackdrop() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-0 z-0 overflow-hidden">
      <div className="absolute inset-0 bg-[linear-gradient(180deg,#050b1c_0%,#0b1530_45%,#132a5e_100%)]" />

      {/* северное сияние */}
      <div className="aurora absolute -left-1/4 top-[-10%] h-[55%] w-[80%] rounded-full bg-[radial-gradient(closest-side,rgba(58,214,160,0.22),transparent)] blur-3xl" />
      <div className="aurora aurora-delay absolute right-[-20%] top-[5%] h-[45%] w-[70%] rounded-full bg-[radial-gradient(closest-side,rgba(110,120,255,0.18),transparent)] blur-3xl" />
      <div className="aurora absolute left-1/3 top-[25%] h-[35%] w-[50%] rounded-full bg-[radial-gradient(closest-side,rgba(226,58,92,0.10),transparent)] blur-3xl" />

      {/* звёзды */}
      {STARS.map((s, i) => (
        <span
          key={i}
          className="animate-twinkle absolute rounded-full bg-white"
          style={{
            left: `${s.left}%`,
            top: `${s.top}%`,
            width: s.size,
            height: s.size,
            animationDelay: `${s.delay}s`,
            animationDuration: `${s.duration}s`,
            boxShadow: s.size === 3 ? "0 0 6px rgba(255,255,255,0.8)" : undefined,
          }}
        />
      ))}

      {/* луна */}
      <div className="absolute right-[8%] top-[9%] h-16 w-16 rounded-full bg-[radial-gradient(circle_at_35%_35%,#fffbe8,#f3dd98_60%,#d4af37)] opacity-80 shadow-[0_0_60px_20px_rgba(243,221,152,0.18)] sm:h-24 sm:w-24" />

      {/* холмы с ёлками */}
      <svg
        className="absolute bottom-0 left-0 h-[22vh] min-h-[120px] w-full"
        viewBox="0 0 1440 220"
        preserveAspectRatio="none"
      >
        <path d="M0,120 C240,60 420,150 720,100 C1000,55 1200,140 1440,90 L1440,220 L0,220 Z" fill="#1b3366" opacity="0.55" />
        <g transform="translate(0,118)">
          <Pine x={120} h={70} fill="#0e3b2e" />
          <Pine x={170} h={48} fill="#0e3b2e" />
          <Pine x={1260} h={80} fill="#0e3b2e" />
          <Pine x={1320} h={55} fill="#0e3b2e" />
        </g>
        <path d="M0,170 C300,120 560,200 860,160 C1120,125 1300,185 1440,150 L1440,220 L0,220 Z" fill="#dfe8f7" opacity="0.12" />
        <g transform="translate(0,172)">
          <Pine x={380} h={60} fill="#155a45" />
          <Pine x={430} h={40} fill="#155a45" />
          <Pine x={980} h={66} fill="#155a45" />
          <Pine x={1030} h={44} fill="#155a45" />
        </g>
        <path d="M0,200 C360,170 720,215 1080,192 C1250,182 1360,200 1440,195 L1440,220 L0,220 Z" fill="#eef2fb" opacity="0.16" />
      </svg>
    </div>
  );
}
