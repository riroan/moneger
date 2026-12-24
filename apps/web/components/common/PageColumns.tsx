import type { ReactNode } from 'react';

/** 왼쪽 기둥 폭. 휴대폰 카드 폭과 비슷해서 같은 카드가 모양 그대로 들어간다 */
export const SIDE_COLUMNS = 'lg:grid-cols-[340px_minmax(0,1fr)]';

interface PageColumnsProps {
  /** 이 화면의 숫자 하나(SummaryHero) — 왼쪽 위 */
  summary?: ReactNode;
  /** 곁들여 보는 카드 — 넓은 화면은 요약 아래, 좁은 화면은 본문 다음 */
  aside?: ReactNode;
  /** 본문(목록·그래프) */
  children?: ReactNode;
}

/**
 * 모든 화면의 배치: 넓은 화면은 왼쪽에 요약, 오른쪽에 본문. 좁은 화면은 같은 카드를 요약 → 본문 → 곁들임 순으로 쌓는다.
 * 카드 안은 폭에 따라 바꾸지 않는다 — 화면마다 요약을 반으로 나누거나 숫자를 오른쪽 끝에 붙여, 같은 정보가 다른 화면처럼 보였다.
 */
export default function PageColumns({ summary, aside, children }: PageColumnsProps) {
  const hasSide = Boolean(summary || aside);
  return (
    <div className={`grid grid-cols-1 items-start gap-4 ${hasSide ? `${SIDE_COLUMNS} lg:grid-rows-[auto_1fr]` : ''}`}>
      {summary && <div className="contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4">{summary}</div>}
      <div className={`contents lg:flex lg:min-w-0 lg:flex-col lg:gap-4 ${hasSide ? 'lg:col-start-2 lg:row-start-1 lg:row-span-2' : ''}`}>{children}</div>
      {aside && <div className="contents lg:col-start-1 lg:flex lg:min-w-0 lg:flex-col lg:gap-4">{aside}</div>}
    </div>
  );
}
