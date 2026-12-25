import type { ReactNode } from 'react';

interface CardTitleProps {
  children: ReactNode;
  /** 제목 옆 작은 숫자(개수·한도) */
  count?: ReactNode;
  /** 제목 아래 한 줄 — 그래프라면 결론을 먼저. 제목만으로 알 수 있으면 쓰지 않는다 */
  sub?: ReactNode;
  /** 오른쪽 끝(추가·전체 보기 버튼) */
  action?: ReactNode;
  as?: 'h2' | 'h3';
  className?: string;
}

/**
 * 카드 제목. 글자만 쓴다 — 카드마다 색이 다른 장식 아이콘을 달면 뜻 없는 색이 숫자보다 먼저 보인다.
 * 색은 수입·지출·저축·경고처럼 뜻이 있을 때만.
 */
export default function CardTitle({ children, count, sub, action, as: Tag = 'h2', className = 'mb-3' }: CardTitleProps) {
  return (
    <div className={`flex items-start justify-between gap-3 ${className}`}>
      <div className="min-w-0">
        <Tag className="text-base font-semibold text-text-primary lg:text-lg">
          {children}
          {/* 여백만 두면 화면 읽기가 '고정비 목록6/20'으로 붙여 읽는다 → 글자 사이는 띄어쓰기로 */}
          {count !== undefined && <>{'\u00a0'}<span className="ml-0.5 text-sm font-normal text-text-muted tabular-nums">{count}</span></>}
        </Tag>
        {sub && <p className="mt-0.5 text-sm text-text-muted tabular-nums">{sub}</p>}
      </div>
      {action && <div className="flex min-h-6 shrink-0 items-center gap-3 lg:min-h-7">{action}</div>}
    </div>
  );
}
