interface StatRowsProps {
  items: { label: string; value: string; tone?: string }[];
  className?: string;
}

/** 같은 무게의 숫자 서너 개. 모바일은 '라벨 왼쪽 · 값 오른쪽' 줄, sm 이상은 나란한 칸 — 상자로 감싸지 않는다. */
export default function StatRows({ items, className = '' }: StatRowsProps) {
  return (
    <dl className={`max-sm:divide-y max-sm:divide-[var(--border)] sm:grid sm:auto-cols-fr sm:grid-flow-col sm:gap-4 ${className}`}>
      {items.map((item) => (
        <div key={item.label} className="flex items-baseline justify-between gap-3 py-2.5 sm:block sm:py-0">
          <dt className="shrink-0 text-sm text-text-muted sm:text-xs">{item.label}</dt>
          {/* 금액은 끊지 않고, 카테고리 이름 같은 글자는 줄을 바꾼다 — 긴 이름이 화면을 옆으로 밀었다 */}
          <dd
            className={`text-sm font-semibold tabular-nums sm:mt-1 sm:text-lg ${
              item.value.includes('₩') ? 'whitespace-nowrap' : 'min-w-0 text-right [overflow-wrap:anywhere] sm:text-left'
            } ${item.tone ?? 'text-text-primary'}`}
          >
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
