import { startTransition, useOptimistic } from 'react';

interface SegmentedProps<T extends string | number> {
  /** 무엇을 고르는지(스크린리더용) */
  label: string;
  /** tone: 고른 항목의 색(기본 파랑). 지출·수입처럼 색에 뜻이 있을 때만 */
  options: readonly { value: T; label: string; tone?: string }[];
  value: T;
  onChange: (value: T) => void;
  className?: string;
}

/**
 * 누른 것을 먼저 칠하고, 무거운 내용(차트·긴 목록)은 뒤이어 그린다 — 한꺼번에 그리면 버튼이 눌리지 않은 것처럼 보였다.
 *
 * 높이는 달 넘기기·검색칸과 같은 46px — 눌리는 자리는 44px(tap-target).
 *
 * 칸은 같은 너비로 나누되 글자보다 좁아지지 않는다 — 똑같이 나누면 큰 글씨에서 '한국투자증권'이 옆 칸을 덮었다.
 *
 * 둘~넷 중 하나 고르기. 화면마다 칩·그라디언트·테두리로 달랐던 것을 하나로 — 고른 것은 색과 굵기로 함께 보인다.
 */
export default function Segmented<T extends string | number>({ label, options, value, onChange, className = '' }: SegmentedProps<T>) {
  const [picked, setPicked] = useOptimistic(value);
  const pick = (next: T) =>
    startTransition(() => {
      setPicked(next);
      onChange(next);
    });

  return (
    <div
      role="group"
      aria-label={label}
      className={`grid auto-cols-[minmax(max-content,1fr)] grid-flow-col gap-1 rounded-[12px] border border-[var(--border)] bg-bg-card p-1 ${className}`}
    >
      {options.map((option) => (
        <button
          key={option.value}
          type="button"
          data-view
          aria-pressed={picked === option.value}
          onClick={() => pick(option.value)}
          className={`tap-target min-h-9 whitespace-nowrap rounded-lg px-1 text-sm lg:px-2 transition-colors cursor-pointer ${
            picked === option.value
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
