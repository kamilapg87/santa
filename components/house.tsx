// Проверено scripts/validate_palette.js (skill dataviz) на фоне --color-night-900:
// все 6 проверок пройдены (контраст, порог хромы, разделение для дальтонизма).
const DEPT_PALETTE = ["#3987e5", "#d95926", "#199e70", "#c98500", "#d55181", "#008300"];

function hashString(input: string) {
  let hash = 0;
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0;
  }
  return hash;
}

export function departmentColor(department: string | null) {
  const key = department || "Без отдела";
  return DEPT_PALETTE[hashString(key) % DEPT_PALETTE.length];
}

// ---------------------------------------------------------------------------
// Внешний вид домика — свой у каждого участника и всегда один и тот же.
// ---------------------------------------------------------------------------

const WALLS = [
  "#c0392b", "#e07a5f", "#f2cc8f", "#81b29a", "#3d8eb9", "#9b72cf",
  "#e9a3b4", "#efe6d2", "#5fa8a0", "#d9a441", "#7c9cbf", "#b5838d",
];
const ROOFS = ["#0e3b2e", "#7a1f2b", "#4a3428", "#2f3e5c", "#5b3a6b", "#3b5b3a"];
const DOORS = ["#3a2a1e", "#7a1f2b", "#155a45", "#2f3e5c", "#8a5a2b"];
const BULBS = ["#e23a5c", "#d4af37", "#4fb0e8", "#7ed957", "#f3dd98"];

type Variant = "classic" | "tall" | "cottage";
type Yard = "snowman" | "tree" | "gifts" | "sled" | "none";
export type SpecialKind = "gingerbread" | "ice" | "golden" | "candy";

export const SPECIAL_LABELS: Record<SpecialKind, string> = {
  gingerbread: "🍪 Пряничный домик",
  ice: "❄️ Ледяной домик",
  golden: "⭐ Золотой домик",
  candy: "🍬 Карамельный домик",
};

export type HouseLook = {
  wall: string;
  roof: string;
  door: string;
  variant: Variant;
  yard: Yard;
  wreath: boolean;
  lights: boolean;
  icicles: boolean;
  star: boolean;
  atticWindow: boolean;
  special: SpecialKind | null;
};

/** Простой детерминированный генератор (mulberry32) от id участника. */
function rng(seed: number) {
  let a = seed || 1;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function houseLook(id: string): HouseLook {
  const r = rng(hashString(id));
  const pick = <T,>(list: readonly T[]) => list[Math.floor(r() * list.length)];

  const look: HouseLook = {
    wall: pick(WALLS),
    roof: pick(ROOFS),
    door: pick(DOORS),
    variant: pick(["classic", "tall", "cottage"] as const),
    yard: pick(["snowman", "tree", "gifts", "sled", "none"] as const),
    wreath: r() < 0.55,
    lights: r() < 0.45,
    icicles: r() < 0.4,
    star: r() < 0.15,
    atticWindow: r() < 0.5,
    special: null,
  };

  // Примерно каждый шестой — «счастливчик» с особым домиком.
  if (r() < 1 / 6) {
    const special = pick(["gingerbread", "ice", "golden", "candy"] as const);
    look.special = special;
    if (special === "gingerbread") Object.assign(look, { wall: "#a8652f", roof: "#6b3b1c", door: "#4a2a14" });
    if (special === "ice") Object.assign(look, { wall: "#cfe9f7", roof: "#7fb8d9", door: "#4f86b0", icicles: true });
    if (special === "golden") Object.assign(look, { roof: "#c9a227", star: true, lights: true });
    if (special === "candy") Object.assign(look, { wall: "#f6c1d1", roof: "#c21f45", door: "#f7f2ea", wreath: true });
  }
  return look;
}

type Geometry = {
  apex: [number, number];
  eaveL: number;
  eaveR: number;
  eaveY: number;
  wall: { x: number; y: number; w: number; h: number };
  windows: [number, number][];
  door: { x: number; y: number; w: number; h: number };
  chimney: { x: number; y: number };
};

const GEOMETRY: Record<Variant, Geometry> = {
  classic: {
    apex: [60, 28],
    eaveL: 16,
    eaveR: 104,
    eaveY: 62,
    wall: { x: 24, y: 62, w: 72, h: 42 },
    windows: [[32, 72], [74, 72]],
    door: { x: 52, y: 80, w: 16, h: 24 },
    chimney: { x: 82, y: 36 },
  },
  tall: {
    apex: [60, 16],
    eaveL: 20,
    eaveR: 100,
    eaveY: 60,
    wall: { x: 28, y: 60, w: 64, h: 44 },
    windows: [[35, 70], [71, 70]],
    door: { x: 52, y: 80, w: 16, h: 24 },
    chimney: { x: 76, y: 28 },
  },
  cottage: {
    apex: [60, 38],
    eaveL: 10,
    eaveR: 110,
    eaveY: 66,
    wall: { x: 20, y: 66, w: 80, h: 38 },
    windows: [[28, 74], [78, 74]],
    door: { x: 52, y: 82, w: 16, h: 22 },
    chimney: { x: 86, y: 42 },
  },
};

type Lit = "off" | "dim" | "warm" | "bright";

const WINDOW_COLOR: Record<Lit, string> = {
  off: "#1a2744",
  dim: "#5a6a99",
  warm: "#e8c766",
  bright: "#ffe9a8",
};

function Yard({ kind, x }: { kind: Yard; x: number }) {
  if (kind === "snowman") {
    return (
      <g transform={`translate(${x},84)`}>
        <circle cx="6" cy="15" r="6" fill="#eef2fb" />
        <circle cx="6" cy="5" r="4" fill="#eef2fb" />
        <polygon points="6,5 10,6 6,6.5" fill="#e07a2f" />
        <rect x="3" y="-1" width="6" height="2" fill="#2a2a2a" />
        <rect x="4" y="-5" width="4" height="4" fill="#2a2a2a" />
      </g>
    );
  }
  if (kind === "tree") {
    return (
      <g transform={`translate(${x},78)`}>
        <polygon points="7,0 14,12 0,12" fill="#1f6b4f" />
        <polygon points="7,6 15,20 -1,20" fill="#155a45" />
        <rect x="5.5" y="20" width="3" height="4" fill="#4a3428" />
        <circle cx="5" cy="13" r="1.3" fill="#e23a5c" />
        <circle cx="10" cy="16" r="1.3" fill="#d4af37" />
      </g>
    );
  }
  if (kind === "gifts") {
    return (
      <g transform={`translate(${x},92)`}>
        <rect x="0" y="4" width="9" height="8" fill="#e23a5c" />
        <rect x="3.5" y="4" width="2" height="8" fill="#f3dd98" />
        <rect x="7" y="0" width="8" height="12" fill="#3d8eb9" />
        <rect x="10" y="0" width="2" height="12" fill="#eef2fb" />
      </g>
    );
  }
  if (kind === "sled") {
    return (
      <g transform={`translate(${x},96)`}>
        <rect x="0" y="0" width="15" height="4" rx="1" fill="#c0392b" />
        <path d="M-1,7 H15 Q18,7 17,4" fill="none" stroke="#d4af37" strokeWidth="1.5" />
        <line x1="3" y1="4" x2="3" y2="7" stroke="#d4af37" strokeWidth="1.2" />
        <line x1="12" y1="4" x2="12" y2="7" stroke="#d4af37" strokeWidth="1.2" />
      </g>
    );
  }
  return null;
}

export default function House({
  look,
  lit,
  smoke,
  mailbox,
}: {
  look: HouseLook;
  lit: Lit;
  smoke: boolean;
  /** Цвет почтового ящика — цвет отдела. */
  mailbox?: string;
}) {
  const g = GEOMETRY[look.variant];
  const [ax, ay] = g.apex;
  const roofPoints = `${ax},${ay} ${g.eaveR},${g.eaveY} ${g.eaveL},${g.eaveY}`;
  const win = WINDOW_COLOR[lit];
  const twinkle = lit !== "off" ? "animate-twinkle" : undefined;
  const yardLeft = look.variant === "cottage" ? 2 : 4;

  // Лампочки гирлянды вдоль скатов крыши.
  const bulbs = look.lights
    ? Array.from({ length: 9 }, (_, i) => {
        const t = (i + 1) / 10;
        const left = i < 4;
        const tt = left ? t * 2 : (t - 0.5) * 2;
        const x = left ? g.eaveL + (ax - g.eaveL) * tt : ax + (g.eaveR - ax) * tt;
        const y = left ? g.eaveY + (ay - g.eaveY) * tt : ay + (g.eaveY - ay) * tt;
        return { x, y: y + 3, color: BULBS[i % BULBS.length], i };
      }).filter((b) => Math.abs(b.x - ax) > 3)
    : [];

  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" aria-hidden="true">
      <ellipse cx="60" cy="108" rx="54" ry="8" fill="#dfe8f7" opacity="0.18" />

      {smoke && (
        <g className="animate-drift" opacity="0.55">
          <circle cx={g.chimney.x + 6} cy={g.chimney.y - 8} r="4" fill="#dfe7f5" />
          <circle cx={g.chimney.x + 10} cy={g.chimney.y - 16} r="5" fill="#dfe7f5" />
          <circle cx={g.chimney.x + 6} cy={g.chimney.y - 24} r="6" fill="#dfe7f5" />
        </g>
      )}

      <rect x={g.chimney.x} y={g.chimney.y} width="10" height="16" fill="#3a2a1e" />
      <rect x={g.chimney.x - 1} y={g.chimney.y - 2} width="12" height="3" rx="1.5" fill="#eef2fb" />

      {/* стены */}
      <rect x={g.wall.x} y={g.wall.y} width={g.wall.w} height={g.wall.h} fill={look.wall} rx="3" />
      {look.special === "gingerbread" && (
        <path
          d={`M${g.wall.x + 2},${g.wall.y + 6} ${Array.from({ length: 8 }, (_, i) => {
            const x0 = g.wall.x + 2 + ((g.wall.w - 4) / 8) * i;
            const w = (g.wall.w - 4) / 8;
            return `Q${x0 + w / 2},${g.wall.y + 11} ${x0 + w},${g.wall.y + 6}`;
          }).join(" ")}`}
          fill="none"
          stroke="#fff6ea"
          strokeWidth="1.6"
          strokeLinecap="round"
        />
      )}
      {look.special === "candy" &&
        Array.from({ length: 5 }, (_, i) => (
          <rect
            key={i}
            x={g.wall.x + 4 + i * ((g.wall.w - 8) / 5)}
            y={g.wall.y + g.wall.h - 6}
            width={(g.wall.w - 8) / 10}
            height="6"
            fill="#ffffff"
            opacity="0.7"
          />
        ))}

      {/* крыша со снежной шапкой */}
      <polygon points={roofPoints} fill={look.roof} />
      <polyline
        points={`${g.eaveL - 1},${g.eaveY} ${ax},${ay - 2} ${g.eaveR + 1},${g.eaveY}`}
        fill="none"
        stroke="#f4f7fd"
        strokeWidth="4"
        strokeLinejoin="round"
        strokeLinecap="round"
      />
      {look.special === "gingerbread" && (
        <polyline
          points={`${g.eaveL + 4},${g.eaveY - 3} ${ax},${ay + 5} ${g.eaveR - 4},${g.eaveY - 3}`}
          fill="none"
          stroke="#fff6ea"
          strokeWidth="1.4"
          strokeDasharray="2 3"
          strokeLinecap="round"
        />
      )}
      {look.special === "candy" &&
        [0.3, 0.5, 0.7].map((t) => (
          <circle key={t} cx={g.eaveL + (g.eaveR - g.eaveL) * t} cy={g.eaveY - 6} r="1.6" fill="#ffffff" />
        ))}

      {look.atticWindow && (
        <circle
          cx={ax}
          cy={(ay + g.eaveY) / 2 + 4}
          r="4.5"
          fill={win}
          stroke="#f4f7fd"
          strokeWidth="1.2"
          className={twinkle}
        />
      )}

      {look.icicles &&
        Array.from({ length: 7 }, (_, i) => {
          const x = g.wall.x + 4 + i * ((g.wall.w - 8) / 6);
          const h = 3 + ((i * 7) % 4);
          return <polygon key={i} points={`${x - 1.5},${g.eaveY} ${x + 1.5},${g.eaveY} ${x},${g.eaveY + h}`} fill="#dff3ff" opacity="0.9" />;
        })}

      {bulbs.map((b) => (
        <circle
          key={b.i}
          cx={b.x}
          cy={b.y}
          r="1.8"
          fill={b.color}
          className="animate-twinkle"
          style={{ animationDelay: `${(b.i % 4) * 0.4}s` }}
        />
      ))}

      {look.star && (
        <polygon
          transform={`translate(${ax},${ay - 6})`}
          points="0,-6 1.8,-1.8 6,-1.8 2.6,1 3.8,5.4 0,2.8 -3.8,5.4 -2.6,1 -6,-1.8 -1.8,-1.8"
          fill="#f3dd98"
          className="animate-twinkle"
        />
      )}

      {/* дверь и окна */}
      <rect x={g.door.x} y={g.door.y} width={g.door.w} height={g.door.h} fill={look.door} rx="2" />
      <circle cx={g.door.x + g.door.w - 4} cy={g.door.y + g.door.h / 2 + 2} r="1.2" fill="#d4af37" />
      {look.wreath && (
        <g transform={`translate(${g.door.x + g.door.w / 2},${g.door.y + 6})`}>
          <circle r="4" fill="none" stroke="#1f6b4f" strokeWidth="2.4" />
          <circle cx="0" cy="4" r="1.3" fill="#e23a5c" />
        </g>
      )}
      {look.special === "candy" && (
        <path
          d={`M${g.door.x - 5},${g.door.y + g.door.h} V${g.door.y + 6} q0,-4 3,-4 q3,0 3,4`}
          fill="none"
          stroke="#e23a5c"
          strokeWidth="2"
          strokeLinecap="round"
        />
      )}
      {g.windows.map(([x, y], i) => (
        <g key={i}>
          <rect x={x} y={y} width="14" height="14" fill={win} rx="2" className={twinkle} />
          <path d={`M${x + 7},${y} V${y + 14} M${x},${y + 7} H${x + 14}`} stroke="#f4f7fd" strokeWidth="1" opacity="0.7" />
          <rect x={x - 1} y={y + 13} width="16" height="2.5" rx="1" fill="#f4f7fd" />
        </g>
      ))}

      {look.special === "ice" &&
        [
          [g.wall.x + 8, g.wall.y + 6],
          [g.wall.x + g.wall.w - 10, g.wall.y + 30],
          [ax + 14, ay + 18],
        ].map(([x, y], i) => (
          <polygon
            key={i}
            transform={`translate(${x},${y})`}
            points="0,-3 0.8,-0.8 3,0 0.8,0.8 0,3 -0.8,0.8 -3,0 -0.8,-0.8"
            fill="#ffffff"
            className="animate-twinkle"
            style={{ animationDelay: `${i * 0.6}s` }}
          />
        ))}

      <Yard kind={look.yard} x={yardLeft} />

      {mailbox && (
        <g transform="translate(103,88)">
          <rect x="4" y="7" width="2.2" height="12" fill="#4a3428" />
          <path d="M0,8 V4 A5,4 0 0 1 10,4 V8 Z" fill={mailbox} />
          <path d="M0.5,4 A4.5,3.5 0 0 1 9.5,4" fill="none" stroke="#f4f7fd" strokeWidth="1.4" />
          <line x1="10.5" y1="7" x2="10.5" y2="1" stroke="#3a2a1e" strokeWidth="0.8" />
          <rect x="10.5" y="1" width="3.5" height="2.2" fill="#e23a5c" />
        </g>
      )}
    </svg>
  );
}
