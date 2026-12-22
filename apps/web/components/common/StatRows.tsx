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
          <dt className="text-sm text-text-muted sm:text-xs">{item.label}</dt>
          <dd className={`whitespace-nowrap text-sm font-semibold tabular-nums sm:mt-1 sm:text-lg ${item.tone ?? 'text-text-primary'}`}>
            {item.value}
          </dd>
        </div>
      ))}
    </dl>
  );
}
