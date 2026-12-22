interface SegmentedProps<T extends string | number> {
  /** 무엇을 고르는지(스크린리더용) */
  label: string;
  /** tone: 고른 항목의 색(기본 파랑). 지출·수입처럼 색에 뜻이 있을 때만 */
  options: readonly { value: T; label: string; tone?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/** 둘~넷 중 하나 고르기. 화면마다 칩·그라디언트·테두리로 달랐던 것을 하나로 — 고른 것은 색과 굵기로 함께 보인다. */
export default function Segmented<T extends string | number>({ label, options, value, onChange, className = '' }: SegmentedProps<T>) {
  return (
    <div
      role="group"
      aria-label={label}
      className={`grid auto-cols-fr grid-flow-col gap-1 rounded-[12px] border border-[var(--border)] bg-bg-card p-1 ${className}`}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          aria-pressed={value === option.value}
          onClick={() => onChange(option.value)}
          className={`min-h-10 whitespace-nowrap rounded-[8px] px-2 text-sm transition-colors cursor-pointer ${
            value === option.value
              ? `font-semibold ${option.tone ?? 'bg-accent-blue/20 text-accent-blue'}`
              : 'font-medium text-text-secondary hover:bg-bg-card-hover'
          }`}
        >
          {option.label}
        </button>
      ))}
    </div>
  );
}
