import { CARD, CardAction, CardTitle, Skeleton } from '@/components/common';

/** 홈 카드의 숫자를 받는 중이거나 못 받았을 때. 아직 모르는 것을 '등록해보세요'(없음)로 보이지 않는다 */
export default function CardPending({ title, error, onRetry }: { title: string; error?: string | null; onRetry?: () => void }) {
  if (error) {
    return (
      <div role="alert" className={CARD}>
        <CardTitle className="mb-1" action={onRetry && <CardAction aria-label={`${title} 다시 불러오기`} onClick={onRetry}>다시 시도</CardAction>}>{title}</CardTitle>
        <p className="text-sm text-text-muted">불러오지 못했습니다</p>
      </div>
    );
  }
  return (
    <div role="status" className={CARD}>
      <span className="sr-only">{title} 불러오는 중</span>
      <div aria-hidden>
        <CardTitle>{title}</CardTitle>
        <Skeleton className="h-6 w-2/5" />
        <Skeleton className="mt-3 h-4 w-3/5" />
      </div>
    </div>
  );
}
