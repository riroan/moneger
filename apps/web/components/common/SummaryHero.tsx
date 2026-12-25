import type { ReactNode } from 'react';
import { heroSize } from '@/lib/utils/line-fit';
import { CARD } from './card';
import Meter from './Meter';
import RowGo, { GO_ROW, type RowTarget } from './RowGo';

export interface HeroStat {
  label: string;
  value: ReactNode;
  /** 값 색 (기본: 본문색) */
  tone?: string;
  /** 값 옆 작은 글자 */
  sub?: ReactNode;
  /** 값 아래 줄(작년보다 등) */
  below?: ReactNode;
  /** 수입·지출·저축을 가르는 점의 배경색 클래스 */
  dot?: string;
  /** 이름 옆 작은 건수 */
  count?: number;
  /** 줄을 눌러 갈 곳 */
  go?: RowTarget;
}

interface SummaryHeroProps {
  /** 이 화면에서 가장 먼저 알아야 할 값 하나 */
  label: ReactNode;
  value: string;
  valueTone?: string;
  sub?: ReactNode;
  /** 0–100. 있으면 값 아래 진행 막대 */
  progress?: number;
  stats?: HeroStat[];
  /** 화면 안의 둘째 묶음(자산 화면의 리포트) — 맨 위 숫자보다 한 단계 작게 */
  isSub?: boolean;
  /** 이름 줄 오른쪽 끝의 동작(CardAction) */
  action?: ReactNode;
  children?: ReactNode;
}

/** 100억이 넘어 320px 큰 글씨에서 라벨과 한 줄에 못 들어가는 금액 */
const isLong = (value: ReactNode) => typeof value === 'string' && value.length >= 15;

/** '라벨 왼쪽 · 값 오른쪽' 줄. 큰글씨(320px)에서도 금액이 잘리지 않는다 */
export function StatRows({ items, isCompact = false, className = '' }: { items: HeroStat[]; /** 목록 위의 합계처럼 자리를 아낄 때 — 구분선 없이 촘촘하게 */ isCompact?: boolean; className?: string }) {
  return (
    <dl className={`${isCompact ? '' : 'divide-y divide-[var(--border)]'} ${className}`}>
      {items.map((item) => (
        <div key={item.label} className={`flex items-center justify-between gap-x-3 ${isCompact ? 'py-0.5' : 'min-h-11 py-2'} ${isLong(item.value) ? 'flex-wrap' : ''} ${item.go ? GO_ROW : ''}`}>
          <dt className="flex shrink-0 items-center gap-2 text-sm text-text-secondary">
            {item.dot && <span aria-hidden className={`h-2 w-2 shrink-0 rounded-full ${item.dot}`} />}
            {item.label}
            {item.count !== undefined && (
              <>
                {' '}
                <span className="whitespace-nowrap text-xs text-text-muted">{item.count}건</span>
              </>
            )}
          </dt>
          {/* 금액은 끊지 않고, 카테고리 이름 같은 글자는 줄을 바꾼다 — 긴 이름이 화면을 옆으로 밀었다 */}
          <dd className="ml-auto min-w-0 text-right [overflow-wrap:anywhere]">
            <span
              className={`text-[min(1rem,5.8vw)] font-semibold tabular-nums ${typeof item.value === 'string' && item.value.includes('₩') ? 'whitespace-nowrap' : ''} ${item.tone ?? 'text-text-primary'}`}
            >
              {item.value}
            </span>
            {item.sub && <>{' '}<span className="ml-0.5 inline-block text-xs text-text-muted">{item.sub}</span></>}
            {item.below && <span className="mt-0.5 block text-xs text-text-muted empty:hidden">{item.below}</span>}
          </dd>
          {item.go && <dd className="-ml-2 shrink-0"><RowGo {...item.go} /></dd>}
        </div>
      ))}
    </dl>
  );
}

/**
 * 화면 맨 위 요약. 같은 크기 카드 서너 장을 늘어놓으면 무엇이 중요한지 안 보이고 첫 화면을 다 쓴다 —
 * 주인공 숫자 하나 + 나머지는 줄로. 모든 화면·모든 폭에서 이 모양 하나다.
 */
export default function SummaryHero({ label, value, valueTone = 'text-text-primary', sub, progress, stats = [], isSub = false, action, children }: SummaryHeroProps) {
  return (
    <section className={`${CARD} ${stats.length > 0 ? 'pb-1.5 lg:pb-2.5' : ''}`}>
      {/* 이름이 길면(그룹 이름) 동작 옆에서 줄을 바꾼다. 긴 이름의 자리가 8rem도 안 남으면 동작이 다음 줄로 */}
      <div className="flex flex-wrap items-start justify-between gap-x-3">
        <div className="min-w-0 max-w-max flex-1 basis-32 text-sm text-text-secondary">{label}</div>
        {action && <div className="ml-auto flex min-h-5 shrink-0 items-center gap-4">{action}</div>}
      </div>
      <div className="@container mt-1">
        <p className={`whitespace-nowrap font-bold leading-tight tracking-tight tabular-nums ${valueTone}`} style={heroSize(value, isSub)}>{value}</p>
      </div>
      {progress !== undefined && <Meter value={progress} className="mt-3" />}
      {sub && <p className={`${progress === undefined ? 'mt-1' : 'mt-2'} text-sm text-text-muted`}>{sub}</p>}
      {children}
      {stats.length > 0 && <StatRows items={stats} className="mt-3 border-t border-[var(--border)]" />}
    </section>
  );
}
