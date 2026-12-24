import type { ReactNode } from 'react';

export interface CardStatRow {
  label: string;
  value: ReactNode;
  tone?: string;
}

/** 홈 요약 카드(고정비·저축·증권)의 몸통: 숫자 하나, 작은 설명, 그 아래 '라벨 왼쪽 · 값 오른쪽' 줄 */
export default function CardStat({ value, unit, sub, subTone = 'text-text-muted', progress, rows }: {
  value: string;
  /** 숫자 뒤 작은 단위('/월', '45%') */
  unit?: ReactNode;
  sub?: ReactNode;
  subTone?: string;
  /** 0–100. 있으면 구분선 대신 진행 막대 */
  progress?: number;
  rows: CardStatRow[];
}) {
  return (
    <>
      <p className="text-2xl font-bold leading-none tracking-tight tabular-nums text-text-primary">
        <span className="whitespace-nowrap">{value}</span>
        {unit && <span className="ml-1.5 text-sm font-normal tracking-normal text-text-muted">{unit}</span>}
      </p>
      {sub && <p className={`mt-2 text-xs tabular-nums [overflow-wrap:anywhere] sm:text-sm ${subTone}`}>{sub}</p>}
      {progress !== undefined && (
        <div className="mt-4 h-2 w-full overflow-hidden rounded-full bg-bg-secondary" role="presentation">
          <div className="h-full rounded-full bg-accent-blue transition-all duration-300" style={{ width: `${Math.min(100, Math.max(0, progress))}%` }} />
        </div>
      )}
      {rows.length > 0 && (
        <dl className={`space-y-2 text-sm ${progress === undefined ? 'mt-4 border-t border-[var(--border)] pt-3' : 'mt-3'}`}>
          {rows.map((row) => (
            <div key={row.label} className="flex flex-wrap items-baseline justify-between gap-x-3">
              <dt className="min-w-0 text-text-muted [overflow-wrap:anywhere]">{row.label}</dt>
              <dd className={`ml-auto whitespace-nowrap font-medium tabular-nums ${row.tone ?? 'text-text-primary'}`}>{row.value}</dd>
            </div>
          ))}
        </dl>
      )}
    </>
  );
}
