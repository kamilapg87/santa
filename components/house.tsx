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

type Lit = "off" | "dim" | "warm" | "bright";

export default function House({ color, lit, smoke }: { color: string; lit: Lit; smoke: boolean }) {
  const windowColor: Record<Lit, string> = {
    off: "#1a2744",
    dim: "#5a6a99",
    warm: "#e8c766",
    bright: "#ffe9a8",
  };

  return (
    <svg viewBox="0 0 120 120" className="h-24 w-24 sm:h-28 sm:w-28" aria-hidden="true">
      <ellipse cx="60" cy="108" rx="52" ry="8" fill="#0d1a33" opacity="0.5" />

      {smoke && (
        <g className="animate-drift" opacity="0.55">
          <circle cx="90" cy="28" r="4" fill="#dfe7f5" />
          <circle cx="94" cy="20" r="5" fill="#dfe7f5" />
          <circle cx="90" cy="12" r="6" fill="#dfe7f5" />
        </g>
      )}

      <rect x="84" y="34" width="10" height="16" fill="#3a2a1e" />

      <polygon points="60,28 104,62 16,62" fill="#0e3b2e" stroke="#155a45" strokeWidth="2" />

      <rect x="24" y="62" width="72" height="42" fill={color} rx="4" />

      <rect x="52" y="80" width="16" height="24" fill="#3a2a1e" rx="2" />

      <rect
        x="32"
        y="72"
        width="14"
        height="14"
        fill={windowColor[lit]}
        rx="2"
        className={lit !== "off" ? "animate-twinkle" : undefined}
      />
      <rect
        x="74"
        y="72"
        width="14"
        height="14"
        fill={windowColor[lit]}
        rx="2"
        className={lit !== "off" ? "animate-twinkle" : undefined}
      />

      <g transform="translate(6,86)">
        <circle cx="6" cy="6" r="6" fill="#f3c9a1" />
        <polygon points="0,2 12,2 6,-8" fill="#2f8f5b" />
        <rect x="0" y="10" width="12" height="10" fill="#155a45" rx="2" />
      </g>
    </svg>
  );
}
