import HomeHero from './HomeHero';
import TodaySummaryCard from './TodaySummaryCard';
import { CARD, ListSkeleton, Skeleton, SIDE_COLUMNS } from '@/components/common';

/** 홈의 배치. 왼쪽 기둥은 PageColumns와 같고, 본문은 모바일과 같은 순서(최근 내역 → 카테고리 → 증권). 아주 넓으면 최근 내역이 오른쪽 칸으로 간다 */
export const HOME_COLUMNS = `grid grid-cols-1 items-start gap-4 ${SIDE_COLUMNS} lg:grid-rows-[auto_auto_1fr] xl:grid-cols-[340px_minmax(0,1fr)_360px]`;

const noop = () => {};
const EMPTY = {
  totalIncome: 0,
  totalExpense: 0,
  balance: 0,
  monthChange: 0,
  incomeCount: 0,
  expenseCount: 0,
  totalSavings: 0,
  savingsCount: 0,
  onIncomeClick: noop,
  onExpenseClick: noop,
  onBalanceClick: noop,
  onSavingsClick: noop,
};

/** 세션을 확인하는 동안의 홈. 실제 카드의 로딩 모습을 그대로 써서, 숫자가 들어와도 자리가 바뀌지 않는다. */
export default function HomeSkeleton() {
  return (
    <div role="status" className="lg:min-h-dvh">
      <span className="sr-only">불러오는 중</span>
      <div aria-hidden inert>
        <div className={HOME_COLUMNS}>
          <div className="contents lg:row-span-3 lg:flex lg:min-w-0 lg:flex-col lg:gap-4">
            <HomeHero isLoading {...EMPTY} budget={0} budgetSpent={0} />
            <TodaySummaryCard data={null} isLoading />
          </div>
          <div className={CARD}>
            <Skeleton className="mb-5 h-6 w-28" />
            <ListSkeleton rows={5} />
          </div>
        </div>
      </div>
    </div>
  );
}
