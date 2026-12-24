import type { CSSProperties, ReactNode } from 'react';
import { CARD } from './card';
import PageColumns from './PageColumns';


/** 자리표시 막대. 실제 글자와 같은 높이로 두어야 내용이 들어올 때 화면이 밀리지 않는다. */
export function Skeleton({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden style={style} className={`block animate-pulse rounded-md bg-bg-secondary ${className}`} />;
}

function Status({ children }: { children: ReactNode }) {
  return (
    <div role="status">
      <span className="sr-only">불러오는 중</span>
      {children}
    </div>
  );
}

/** 내역·항목 목록 한 줄(TransactionItem과 같은 높이) */
export function ListSkeleton({ rows = 5 }: { rows?: number }) {
  return (
    <Status>
      <div className="divide-y divide-[var(--border)]">
        {Array.from({ length: rows }, (_, i) => (
          <div key={i} className="flex h-[65px] items-center gap-3">
            <Skeleton className="h-10 w-10 shrink-0 rounded-[12px]" />
            <div className="flex-1 space-y-2">
              <Skeleton className={`h-4 ${i % 2 ? 'w-1/2' : 'w-2/3'}`} />
              <Skeleton className="h-3 w-1/4" />
            </div>
            <Skeleton className="h-4 w-16" />
          </div>
        ))}
      </div>
    </Status>
  );
}

/** SummaryHero 자리 */
export function HeroSkeleton({ rows = 2 }: { rows?: number }) {
  return (
    <div className={CARD}>
      <Skeleton className="h-4 w-20" />
      <Skeleton className="mt-3 h-8 w-44" />
      <Skeleton className="mt-3 h-3 w-32" />
      {rows > 0 && (
        <div className="mt-4 space-y-4 border-t border-[var(--border)] pt-4 pb-1">
          {Array.from({ length: rows }, (_, i) => (
            <div key={i} className="flex justify-between">
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

/** 화면 하나: 요약 + 목록 */
export function PageSkeleton({ heroRows = 2, rows = 5 }: { heroRows?: number; rows?: number }) {
  return (
    <Status>
      <PageColumns summary={<HeroSkeleton rows={heroRows} />}>
        <div className={CARD}>
          <Skeleton className="mb-3 h-5 w-28" />
          <ListSkeleton rows={rows} />
        </div>
      </PageColumns>
    </Status>
  );
}

/** 불러오기 실패. 빈 목록으로 보이면 '기록이 없다'로 읽힌다 — 실패라고 말하고 다시 시도하게 한다. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  return (
    <div role="alert" className={`${CARD} flex flex-col items-center gap-3 py-10 text-center`}>
      <p className="text-sm text-text-secondary">{message}</p>
      <button
        type="button"
        onClick={onRetry}
        className="min-h-11 rounded-lg bg-bg-secondary px-5 text-sm font-medium text-text-primary hover:bg-bg-card-hover transition-colors cursor-pointer"
      >
        다시 시도
      </button>
    </div>
  );
}
