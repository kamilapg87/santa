export default function PineTree({ className = "" }: { className?: string }) {
  return (
    <svg
      viewBox="0 0 200 260"
      className={className}
      aria-hidden="true"
      fill="none"
    >
      <polygon points="100,8 130,60 70,60" fill="#d4af37" className="animate-twinkle" />
      <polygon points="100,34 158,112 42,112" fill="#155a45" />
      <polygon points="100,80 170,168 30,168" fill="#0e3b2e" />
      <polygon points="100,128 182,224 18,224" fill="#155a45" />
      <rect x="90" y="224" width="20" height="24" fill="#5a3a24" />
      {[
        [70, 100, "#e23a5c"],
        [130, 100, "#d4af37"],
        [60, 150, "#d4af37"],
        [100, 150, "#e23a5c"],
        [145, 150, "#4fb0e8"],
        [50, 205, "#4fb0e8"],
        [100, 205, "#d4af37"],
        [150, 205, "#e23a5c"],
      ].map(([cx, cy, color], i) => (
        <circle
          key={i}
          cx={cx as number}
          cy={cy as number}
          r={5}
          fill={color as string}
          className="animate-twinkle"
          style={{ animationDelay: `${i * 0.25}s`, filter: `drop-shadow(0 0 5px ${color})` }}
        />
      ))}
    </svg>
  );
}
