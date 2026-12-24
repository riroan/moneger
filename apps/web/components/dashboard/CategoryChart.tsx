'use client';

import { useState, memo, useMemo } from 'react';
import { formatNumber } from '@/utils/formatters';
import { CurrencyDisplay } from '@/components/transactions/TransactionItem';
import { needsOwnLine } from '@/lib/utils/line-fit';
import { getIconComponent } from '@/components/settings/constants';
import { Donut, ListSkeleton, Skeleton } from '@/components/common';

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
    <div className={`font-bold tabular-nums whitespace-nowrap text-text-primary ${amount >= 10_000_000 && amount < 10_000_000_000 ? 'text-xs sm:text-sm' : 'text-sm sm:text-base'}`}>
      ₩{amount >= 10_000_000_000 ? `${formatNumber(Math.round(amount / 100_000_000))}억` : formatNumber(amount)}
    </div>
  );
}

function CategoryChart({
  categories,
  totalExpense,
  isLoading,
  compareDay,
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

  // 아이콘 컴포넌트 맵 메모이제이션
  const iconMap = useMemo(() => {
    const map = new Map<string, ReturnType<typeof getIconComponent>>();
    categories.forEach((cat) => {
      map.set(cat.id, getIconComponent(cat.icon));
    });
    return map;
  }, [categories]);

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
      <p className="text-sm text-text-muted sm:py-8 sm:text-center">지출을 적으면 어디에 많이 썼는지 보여줍니다</p>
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
        {categories.map((category, index) => {
          const usagePercent = category.budgetUsagePercent ?? 0;
          const isHovered = hoveredIndex === index;
          const IconComponent = iconMap.get(category.id) || getIconComponent(null);
          const categoryColor = category.color || DEFAULT_COLOR;
          const hasBudget = category.budget !== undefined && category.budget > 0;
          // 긴 이름은 좁은 화면에서 한 줄을 다 쓰고 금액은 아래로
          const isStacked = needsOwnLine(category.name, `₩${formatNumber(category.amount)}`);

          return (
            // 모바일은 큰 순서로 다섯 개까지, 나머지는 '더 보기' — 열 개를 다 펼치면 이 카드만 화면 세 개 분량이었다
            <li key={category.id} className={`flat-row ${index >= MOBILE_LIMIT && !showAll ? 'max-sm:hidden' : ''}`}>
              <button
                type="button"
                onClick={() => onCategoryClick(category.id)}
                onMouseEnter={() => setHoveredIndex(index)}
                onMouseLeave={() => setHoveredIndex(null)}
                className="flex w-full cursor-pointer items-center gap-3 text-left"
              >
                <span
                  className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-[12px] text-lg transition-transform ${isHovered ? 'scale-110' : ''}`}
                  style={{ backgroundColor: `${categoryColor}20`, color: categoryColor }}
                >
                  <IconComponent />
                </span>
                <span className="min-w-0 flex-1">
                  <span className={`flex items-baseline justify-between gap-x-3 text-sm sm:text-base ${isStacked ? 'max-[359px]:flex-wrap' : ''}`}>
                    <span className={`min-w-0 font-medium [overflow-wrap:anywhere] ${isStacked ? 'max-[359px]:basis-full' : ''}`}>{category.name}</span>
                    <span className={`shrink-0 font-semibold ${isStacked ? 'max-[359px]:ml-auto' : ''}`}>
                      <CurrencyDisplay amount={`₩${formatNumber(category.amount)}`} />
                    </span>
                  </span>
                  <span className="mt-0.5 flex flex-wrap items-baseline justify-between gap-x-3 text-xs text-text-muted sm:text-sm">
                    <span>{category.count}건</span>
                    {category.prevTotal === undefined ? (
                      <span className="whitespace-nowrap">{prevMonthName}엔 없음</span>
                    ) : isCompared(category) ? (
                      <span className="whitespace-nowrap tabular-nums">
                        {prevMonthName}보다{' '}
                        <span className={`font-medium ${category.changePercent > 0 ? 'text-accent-coral' : 'text-accent-mint'}`}>
                          {category.changePercent > 999 ? '훨씬' : `${Math.abs(category.changePercent)}%`} {category.changePercent > 0 ? '많음' : '적음'}
                        </span>
                      </span>
                    ) : null}
                  </span>

                  {hasBudget && (
                    <>
                      <span className="mt-2 block h-1.5 w-full overflow-hidden rounded-full bg-bg-secondary">
                        <span
                          className={`block h-full rounded-full transition-all duration-300 ${
                            usagePercent >= 90 ? 'bg-accent-coral' : usagePercent >= 66 ? 'bg-accent-yellow' : 'bg-accent-mint'
                          }`}
                          style={{ width: `${Math.max(Math.min(usagePercent, 100), category.amount > 0 ? 1 : 0)}%` }}
                        />
                      </span>
                      <span className="mt-1 flex justify-between gap-2 text-xs text-text-muted tabular-nums">
                        <span className="whitespace-nowrap">예산 ₩{formatNumber(category.budget!)}</span>
                        {/* 여유 있을 땐 막대로 충분하다. 색 글자는 넘길 것 같을 때만 */}
                        <span className={usagePercent >= 90 ? 'font-medium text-accent-coral' : usagePercent >= 66 ? 'font-medium text-accent-yellow' : ''}>
                          {usagePercent}%
                        </span>
                      </span>
                    </>
                  )}
                </span>
              </button>
            </li>
          );
        })}
      </ul>
      {categories.length > MOBILE_LIMIT && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          aria-expanded={showAll}
          className="mt-3 min-h-11 w-full rounded-[10px] bg-bg-secondary text-sm font-medium text-text-secondary cursor-pointer sm:hidden"
        >
          {showAll ? '접기' : `${categories.length - MOBILE_LIMIT}개 더 보기`}
        </button>
      )}
      {compareDay && categories.some(isCompared) && (
        <p className="mt-3 text-xs text-text-muted">지난달 {compareDay === 1 ? '1일' : `1–${compareDay}일`}에 쓴 돈과 견줬습니다</p>
      )}
    </>
  );
}

export default memo(CategoryChart);
