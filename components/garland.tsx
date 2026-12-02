const BULB_COLORS = ["#e23a5c", "#d4af37", "#4fb0e8", "#7ed957", "#e8c766"];

/** Декоративная гирлянда из огоньков на провисающем проводе. Чистый SVG, без анимации при reduced-motion — мигание даёт только CSS-класс animate-twinkle. */
export default function Garland({ count = 18 }: { count?: number }) {
  const bulbs = Array.from({ length: count }, (_, i) => i);
  const width = 1200;
  const sag = 46;

  const points = bulbs.map((i) => {
    const t = i / (count - 1);
    const x = t * width;
    const y = Math.sin(t * Math.PI) * sag;
    return { x, y, color: BULB_COLORS[i % BULB_COLORS.length], delay: (i % 7) * 0.18 };
  });

  const pathD = `M0,0 Q${width / 2},${sag * 2.1} ${width},0`;

  return (
    <div className="pointer-events-none w-full select-none overflow-hidden" aria-hidden="true">
      <svg
        viewBox={`0 0 ${width} 70`}
        preserveAspectRatio="none"
        className="h-14 w-full sm:h-16"
      >
        <path d={pathD} fill="none" stroke="#2a3a63" strokeWidth={2} opacity={0.8} />
        {points.map((p, i) => (
          <g key={i} transform={`translate(${p.x}, ${p.y})`}>
            <line x1={0} y1={-2} x2={0} y2={10} stroke="#2a3a63" strokeWidth={1.5} />
            <circle
              cy={16}
              r={6}
              fill={p.color}
              className="animate-twinkle"
              style={{ animationDelay: `${p.delay}s`, filter: `drop-shadow(0 0 6px ${p.color})` }}
            />
          </g>
        ))}
      </svg>
    </div>
  );
}
