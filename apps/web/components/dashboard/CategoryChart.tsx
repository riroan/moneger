'use client';

import { useState, memo, useMemo } from 'react';
import { formatNumber } from '@/utils/formatters';
import { CurrencyDisplay } from '@/components/transactions/TransactionItem';
import { comparedTo, moreOrLess } from '@/lib/utils/percent';
import { getIconComponent } from '@/components/settings/constants';
import { BarRow, Donut, ListSkeleton, QuietButton, Skeleton } from '@/components/common';

interface CategoryData {
  id: string;
  name: string;
  icon: string | null;
  color: string | null;
  amount: number;
  count: number;
  budget?: number;
  budgetUsagePercent?: number;
  prevTotal?: number;
  changePercent?: number;
}

interface CategoryChartProps {
  categories: CategoryData[];
  totalExpense: number;
  isLoading: boolean;
  /** 이번 달은 지난달 1일부터 이 날까지와 견준다. 지난 달을 볼 때는 null(한 달 전체끼리) */
  compareDay?: number | null;
  /** 지난달을 온전히 적었나. 아니면 '지난달엔 없음'도 말하지 않는다 */
  isPrevRecorded?: boolean;
  /** 견주는 달을 부르는 말. 지난 달을 볼 때는 '10월'처럼 */
  prevMonthName?: string;
  onCategoryClick: (categoryId: string) => void;
}

const DEFAULT_COLOR = '#6B7280';
/** 모바일에서 처음 보여 주는 카테고리 수 */
const MOBILE_LIMIT = 5;

/** 지난달과 비슷하면(3% 미만) 말하지 않는다 */
const isCompared = (c: CategoryData): c is CategoryData & { changePercent: number } =>
  c.changePercent !== undefined && Math.abs(c.changePercent) >= 3;

/** 고리 안쪽은 108px뿐이다. 1,000만부터 한 단계 작게, 100억부터는 '억'으로 — 고리를 덮지 않는다 */
function CenterAmount({ amount }: { amount: number }) {
  return (
    <div className={`font-bold tabular-nums whitespace-nowrap text-text-primary ${amount >= 10_000_000 && amount < 10_000_000_000 ? 'text-xs lg:text-sm' : 'text-sm lg:text-base'}`}>
      ₩{amount >= 10_000_000_000 ? `${formatNumber(Math.round(amount / 100_000_000))}억` : formatNumber(amount)}
    </div>
  );
}

function CategoryChart({
  categories,
  totalExpense,
  isLoading,
  compareDay,
  isPrevRecorded = true,
  prevMonthName = '지난달',
  onCategoryClick,
}: CategoryChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Hooks는 항상 동일한 순서로 호출되어야 함 (early return 전에 선언)
  const [showAll, setShowAll] = useState(false);

  const slices = useMemo(
    () => categories.map((category) => ({ id: category.id, value: category.amount, color: category.color || DEFAULT_COLOR })),
    [categories]
  );

  if (isLoading) {
    return (
      <>
        <div className="mb-4 flex h-[184px] items-center justify-center">
          <Skeleton className="h-40 w-40 rounded-full" />
        </div>
        <ListSkeleton rows={5} />
      </>
    );
  }

  if (categories.length === 0) {
    return (
      <p className="text-sm text-text-muted lg:py-8 lg:text-center">지출을 적으면 어디에 많이 썼는지 보여줍니다</p>
    );
  }

  return (
    <>
      {/* Donut Chart */}
      <div
        className="relative mb-4 flex h-[184px] items-center justify-center"
      >
        <Donut slices={slices} size={176} activeIndex={hoveredIndex} onActiveChange={setHoveredIndex} />
        <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
          {hoveredIndex !== null ? (
            <>
              <CenterAmount amount={categories[hoveredIndex].amount} />
              <div className="text-xs text-text-muted mt-0.5">
                {categories[hoveredIndex].name}
              </div>
            </>
          ) : (
            <>
              <CenterAmount amount={totalExpense} />
              <div className="text-xs text-text-muted mt-0.5">
                총 지출
              </div>
            </>
          )}
        </div>
      </div>

      {/* Category List */}
      <ul className="flat-list">
        {categories.map((category, index) => (
          <BarRow
            key={category.id}
            // 모바일은 큰 순서로 다섯 개까지, 나머지는 '더 보기' — 열 개를 다 펼치면 이 카드만 화면 세 개 분량이었다
            className={index >= MOBILE_LIMIT && !showAll ? 'max-lg:hidden' : ''}
            name={category.name}
            value={<CurrencyDisplay amount={`₩${formatNumber(category.amount)}`} />}
            icon={getIconComponent(category.icon)}
            color={category.color || DEFAULT_COLOR}
            left={`${category.count}건`}
            right={
              !isPrevRecorded ? undefined : category.prevTotal === undefined ? (
                `${prevMonthName}엔 없음`
              ) : isCompared(category) ? (
                <>
                  {comparedTo(prevMonthName, category.changePercent)}{' '}
                  <span className={`font-medium ${category.changePercent > 0 ? 'text-accent-coral' : 'text-accent-mint'}`}>{moreOrLess(category.changePercent)}</span>
                </>
              ) : undefined
            }
            budget={category.budget != null ? { spent: category.amount, amount: category.budget } : undefined}
            onClick={() => onCategoryClick(category.id)}
            onHover={(isOver) => setHoveredIndex(isOver ? index : null)}
          />
        ))}
      </ul>
      {categories.length > MOBILE_LIMIT && (
        <QuietButton onClick={() => setShowAll(!showAll)} aria-expanded={showAll} className="mt-3 w-full lg:hidden">
          {showAll ? '접기' : `${categories.length - MOBILE_LIMIT}개 더 보기`}
        </QuietButton>
      )}
      {compareDay && categories.some(isCompared) && (
        <p className="mt-3 text-xs text-text-muted">지난달 {compareDay === 1 ? '1일' : `1–${compareDay}일`}에 쓴 돈과 견줬습니다</p>
      )}
    </>
  );
}

export default memo(CategoryChart);
