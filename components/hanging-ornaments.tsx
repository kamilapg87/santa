/** Ёлочные шары на ниточках, покачиваются по краям экрана (только на широких экранах). */
const ORNAMENTS = [
  { side: "left", offset: "1.5%", length: 70, color: "#e23a5c", size: 30, delay: 0 },
  { side: "left", offset: "4%", length: 120, color: "#d4af37", size: 24, delay: 0.8 },
  { side: "left", offset: "6.5%", length: 50, color: "#4fb0e8", size: 20, delay: 1.6 },
  { side: "right", offset: "2%", length: 95, color: "#d4af37", size: 28, delay: 0.4 },
  { side: "right", offset: "5%", length: 55, color: "#e23a5c", size: 22, delay: 1.2 },
  { side: "right", offset: "7%", length: 135, color: "#7ed957", size: 18, delay: 2 },
] as const;

export default function HangingOrnaments() {
  return (
    <div aria-hidden="true" className="pointer-events-none fixed inset-x-0 top-[57px] z-[15] hidden xl:block">
      {ORNAMENTS.map((o, i) => (
        <div
          key={i}
          className="animate-swing absolute top-0 flex origin-top flex-col items-center"
          style={{ [o.side]: o.offset, animationDelay: `${o.delay}s` }}
        >
          <span className="w-px bg-gold-300/40" style={{ height: o.length }} />
          <span className="h-1.5 w-2.5 rounded-sm bg-gold-400" />
          <span
            className="rounded-full"
            style={{
              width: o.size,
              height: o.size,
              background: `radial-gradient(circle at 30% 30%, #ffffffcc, ${o.color} 35%, ${o.color} 60%, #00000055)`,
              boxShadow: `0 0 14px ${o.color}66`,
            }}
          />
        </div>
      ))}
    </div>
  );
}
