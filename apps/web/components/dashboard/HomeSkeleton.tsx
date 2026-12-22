import HomeHero from './HomeHero';
import SummaryCards from './SummaryCards';
import TodaySummaryCard from './TodaySummaryCard';
import { ListSkeleton, Skeleton } from '@/components/common';

const noop = () => {};
const EMPTY = {
  totalIncome: 0,
  totalExpense: 0,
  balance: 0,
  lastMonthBalance: 0,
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
    <div role="status">
      <span className="sr-only">불러오는 중</span>
      <div aria-hidden inert>
        <HomeHero isLoading {...EMPTY} budget={0} />
        <SummaryCards isLoading {...EMPTY} />
        <div className="grid grid-cols-1 gap-4 lg:grid-cols-[270px_1fr_310px] xl:grid-cols-[330px_1fr_380px]">
          <TodaySummaryCard data={null} isLoading />
          <div className="rounded-[16px] border border-[var(--border)] bg-bg-card p-4 sm:rounded-[20px]">
            <Skeleton className="mb-5 h-6 w-28" />
            <ListSkeleton rows={5} />
          </div>
        </div>
      </div>
    </div>
  );
}
