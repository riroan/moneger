import type { CSSProperties, ReactNode } from 'react';
import { usePathname } from 'next/navigation';
import { CARD } from './card';
import QuietButton from './QuietButton';
import PageColumns from './PageColumns';


/** 자리표시 막대. 실제 글자와 같은 높이로 두어야 내용이 들어올 때 화면이 밀리지 않는다. */
export function Skeleton({ className = '', style }: { className?: string; style?: CSSProperties }) {
  return <span aria-hidden style={style} className={`block animate-pulse rounded-md bg-bg-secondary ${className}`} />;
}

function Status({ children, className }: { children: ReactNode; className?: string }) {
  return (
    <div role="status" className={className}>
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

/** SummaryHero 자리. 치수는 SummaryHero와 같다 — 숫자가 들어와도 아래 카드가 밀리지 않게 */
export function HeroSkeleton({ stats, hasBar = false, hasSub = true }: Pick<PageShape, 'stats' | 'hasBar' | 'hasSub'>) {
  return (
    <div className={`${CARD} ${stats > 0 ? 'pb-1.5 lg:pb-2.5' : ''}`}>
      <div className="flex h-5 items-center"><Skeleton className="h-4 w-20" /></div>
      <div className="mt-1 flex h-[2.8125rem] items-center"><Skeleton className="h-8 w-44" /></div>
      {hasBar && <Skeleton className="mt-3 h-2 w-full rounded-full" />}
      {hasSub && <div className={`flex h-5 items-center ${hasBar ? 'mt-2' : 'mt-1'}`}><Skeleton className="h-3 w-32" /></div>}
      {stats > 0 && (
        <div className="mt-3 divide-y divide-[var(--border)] border-t border-[var(--border)]">
          {Array.from({ length: stats }, (_, i) => (
            <div key={i} className="flex h-11 items-center justify-between">
              <Skeleton className="h-4 w-14" />
              <Skeleton className="h-4 w-24" />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface PageShape {
  /** 요약 카드의 '이름–값' 줄 수 */
  stats: number;
  /** 요약 카드의 진행 막대 */
  hasBar?: boolean;
  /** 숫자 아래 한 줄 설명. 거의 모든 화면에 있다 */
  hasSub?: boolean;
  /** 본문 목록의 줄 수. 없으면 그래프 카드 */
  rows?: number;
  /** 목록이 있어도 화면보다 길어지는 화면 */
  isTall?: boolean;
}

/** 화면마다 실제로 올 카드의 모양. 새 화면을 만들면 여기에 적는다 */
const SHAPES: Record<string, PageShape> = {
  '/recurring': { stats: 1, hasBar: true, rows: 4 },
  '/savings': { stats: 1, hasBar: true, rows: 4 },
  '/assets': { stats: 2 },
  '/investments': { stats: 3, rows: 4, isTall: true },
  '/analytics': { stats: 3 },
  '/analytics/year': { stats: 3 },
  '/assets/year': { stats: 4, hasSub: false },
  '/assets/compare': { stats: 2 },
  '/accounts': { stats: 0, rows: 3 },
  '/loans': { stats: 1, rows: 2 },
  '/groups': { stats: 0, rows: 3, isTall: true },
  '/wishlist': { stats: 1, rows: 3 },
};
const DEFAULT_SHAPE: PageShape = { stats: 0, rows: 5, isTall: true };

/** 화면 하나: 요약 + 본문. 모양은 주소로 고른다 */
export function PageSkeleton() {
  const { stats, hasBar, hasSub, rows, isTall = !rows } = SHAPES[usePathname() ?? ''] ?? DEFAULT_SHAPE;
  return (
    // 긴 화면은 불러오는 동안에도 길게 — 넓은 화면의 바닥글이 보였다가 밀려나지 않는다
    <Status className={isTall ? 'lg:min-h-dvh' : undefined}>
      <PageColumns summary={<HeroSkeleton stats={stats} hasBar={hasBar} hasSub={hasSub} />}>
        <div className={CARD}>
          <Skeleton className="mb-3 h-6 w-28 lg:h-7" />
          {rows ? <ListSkeleton rows={rows} /> : <Skeleton className="h-[250px] w-full rounded-[12px] lg:h-[300px]" />}
        </div>
      </PageColumns>
    </Status>
  );
}

/** 불러오기 실패. 빈 목록으로 보이면 '기록이 없다'로 읽힌다 — 실패라고 말하고 다시 시도하게 한다. */
export function LoadError({ message, onRetry, inCard = false }: { message: string; onRetry: () => void; /** 이미 카드·시트 안이면 상자를 또 두르지 않는다 */ inCard?: boolean }) {
  return (
    <div role="alert" className={`flex flex-col items-center gap-3 text-center ${inCard ? 'py-6' : `${CARD} py-10`}`}>
      <p className="text-sm text-text-secondary">{message}</p>
      <QuietButton onClick={onRetry} className="px-5 font-medium">다시 시도</QuietButton>
    </div>
  );
}
