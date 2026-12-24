import type { ReactNode } from 'react';

export interface DetailRow {
  key: string;
  label: string;
  /** 라벨 아래 작은 설명 */
  sub?: ReactNode;
  value: ReactNode;
  tone?: string;
  /** 라벨 옆 작은 표시(좋음·주의). 색만으로 뜻을 전하지 않는다 */
  mark?: ReactNode;
  /** 0–100. 줄 아래 가는 막대, 색은 값의 색을 따른다 */
  bar?: number;
}

/** '라벨·설명 왼쪽, 값 오른쪽' 줄 목록. 모든 폭에서 같은 모양 — 상자로 감싸지 않는다 */
export default function DetailRows({ rows }: { rows: DetailRow[] }) {
  return (
    <dl className="divide-y divide-[var(--border)]">
      {rows.map((row) => (
        // dl > div 바로 아래에는 dt·dd만 둘 수 있다 — 한 겹 더 감싸면 화면 읽기에서 이름과 값의 짝이 풀린다
        <div key={row.key} className="flex flex-wrap items-baseline gap-x-3 py-3 first:pt-0 last:pb-0">
          <dt className="flex min-w-0 flex-1 items-center gap-1.5 text-sm font-medium text-text-secondary">
            {row.label}
            {row.mark}
          </dt>
          <dd className={`whitespace-nowrap text-base font-semibold tabular-nums ${row.tone ?? 'text-text-primary'}`}>{row.value}</dd>
          {row.sub && <dd className="mt-0.5 w-full text-xs text-text-muted tabular-nums [overflow-wrap:anywhere]">{row.sub}</dd>}
          {row.bar !== undefined && (
            <dd className="mt-2 h-1.5 w-full overflow-hidden rounded-full bg-bg-secondary" aria-hidden>
              <span className={`block h-full rounded-full bg-current ${row.tone ?? 'text-accent-blue'}`} style={{ width: `${row.bar}%` }} />
            </dd>
          )}
        </div>
      ))}
    </dl>
  );
}
