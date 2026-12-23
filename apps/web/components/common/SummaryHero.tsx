import type { ReactNode } from 'react';

export interface HeroStat {
  label: string;
  value: ReactNode;
  /** 값 색 (기본: 본문색) */
  tone?: string;
  sub?: ReactNode;
}

interface SummaryHeroProps {
  /** 이 화면에서 가장 먼저 알아야 할 값 하나 */
  label: string;
  value: ReactNode;
  valueTone?: string;
  sub?: ReactNode;
  /** 0–100. 있으면 값 아래 진행 막대 */
  progress?: number;
  stats?: HeroStat[];
  children?: ReactNode;
}

/** 100억이 넘어 320px 큰 글씨에서 라벨과 한 줄에 못 들어가는 금액 */
const isLong = (value: ReactNode) => typeof value === 'string' && value.length >= 15;

/**
 * 화면 맨 위 요약. 같은 크기 카드 서너 장을 늘어놓으면 무엇이 중요한지 안 보이고 첫 화면을 다 쓴다 —
 * 주인공 숫자 하나 + 나머지는 '라벨 왼쪽 · 값 오른쪽' 줄로. 줄 구조라 큰글씨(320px)에서도 금액이 잘리지 않는다.
 * sm 이상에서는 나머지가 오른쪽 칸으로 간다.
 */
export default function SummaryHero({ label, value, valueTone = 'text-text-primary', sub, progress, stats = [], children }: SummaryHeroProps) {
  return (
    <section className="mb-4 rounded-[16px] sm:rounded-[20px] border border-[var(--border)] bg-bg-card p-4 sm:flex sm:items-center sm:gap-6 sm:p-5">
      <div className="min-w-0 sm:flex-1">
        <p className="text-sm text-text-secondary">{label}</p>
        <p className={`mt-1 ${isLong(value) ? 'text-xl min-[360px]:text-3xl' : 'text-2xl min-[360px]:text-3xl'} font-bold tracking-tight tabular-nums whitespace-nowrap ${valueTone}`}>{value}</p>
        {progress !== undefined && (
          <div className="mt-3 h-2 w-full overflow-hidden rounded-full bg-bg-secondary" role="presentation">
            <div
              className="h-full rounded-full bg-gradient-to-r from-accent-mint to-accent-blue transition-all duration-300"
              style={{ width: `${Math.min(100, Math.max(0, progress))}%` }}
            />
          </div>
        )}
        {sub && <p className="mt-2 text-xs sm:text-sm text-text-muted">{sub}</p>}
        {children}
      </div>
      {stats.length > 0 && (
        <dl className="mt-4 border-t border-[var(--border)] pt-1 sm:mt-0 sm:flex sm:border-t-0 sm:pt-0">
          {stats.map((stat) => (
            <div
              key={stat.label}
              className={`flex items-baseline justify-between gap-x-3 py-2 sm:block sm:border-l sm:border-[var(--border)] sm:px-6 sm:py-1 ${isLong(stat.value) ? 'flex-wrap' : ''}`}
            >
              <dt className="shrink-0 text-sm text-text-muted">{stat.label}</dt>
              <dd className="ml-auto min-w-0 text-right sm:mt-1 sm:text-left">
                <span className={`text-sm sm:text-lg font-semibold tabular-nums whitespace-nowrap ${stat.tone ?? 'text-text-primary'}`}>{stat.value}</span>
                {stat.sub && <span className="ml-1.5 inline-block text-xs text-text-muted sm:ml-0 sm:block">{stat.sub}</span>}
              </dd>
            </div>
          ))}
        </dl>
      )}
    </section>
  );
}
