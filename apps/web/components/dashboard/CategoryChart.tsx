'use client';

import { useState, memo, useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer } from 'recharts';
import { formatNumber } from '@/utils/formatters';
import { CurrencyDisplay } from '@/components/transactions/TransactionItem';
import { getIconComponent } from '@/components/settings/constants';
import { pressable } from '@/lib/utils/pressable';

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
  onCategoryClick: (categoryId: string) => void;
}

const DEFAULT_COLOR = '#6B7280';
/** 모바일에서 처음 보여 주는 카테고리 수 */
const MOBILE_LIMIT = 5;

function CategoryChart({
  categories,
  totalExpense,
  isLoading,
  onCategoryClick,
}: CategoryChartProps) {
  const [hoveredIndex, setHoveredIndex] = useState<number | null>(null);

  // Hooks는 항상 동일한 순서로 호출되어야 함 (early return 전에 선언)
  const [showAll, setShowAll] = useState(false);

  // chartData 메모이제이션
  const chartData = useMemo(() =>
    categories.map((category, index) => ({
      name: category.name,
      value: category.amount,
      color: category.color || DEFAULT_COLOR,
      index,
    })),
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
      <div className="text-center text-text-muted py-8">
        로딩 중...
      </div>
    );
  }

  if (categories.length === 0) {
    return (
      <div className="text-center text-text-muted py-8">
        이번 달 지출 내역이 없습니다
      </div>
    );
  }

  return (
    <>
      {/* Donut Chart */}
      <div
        className="flex justify-center items-center relative mb-6 h-[200px]"
      >
        <ResponsiveContainer width="100%" height="100%">
          <PieChart style={{ outline: 'none' }}>
            <Pie
              data={chartData}
              cx="50%"
              cy="50%"
              innerRadius={hoveredIndex !== null ? 47 : 50}
              outerRadius={80}
              paddingAngle={1}
              dataKey="value"
              startAngle={90}
              endAngle={-270}
              isAnimationActive={false}
              onMouseEnter={(_, index) => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              {chartData.map((entry, index) => (
                <Cell
                  key={`cell-${index}`}
                  fill={entry.color}
                  opacity={hoveredIndex === null || hoveredIndex === index ? 0.9 : 0.4}
                  style={{
                    cursor: 'pointer',
                    transition: 'all 0.2s ease',
                    transform: hoveredIndex === index ? 'scale(1.05)' : 'scale(1)',
                    transformOrigin: 'center',
                  }}
                />
              ))}
            </Pie>
          </PieChart>
        </ResponsiveContainer>
        <div className="absolute inset-0 flex items-center justify-center flex-col pointer-events-none">
          {hoveredIndex !== null ? (
            <>
              <div className="font-bold text-text-primary text-sm sm:text-base">
                ₩{formatNumber(categories[hoveredIndex].amount)}
              </div>
              <div className="text-xs text-text-muted mt-0.5">
                {categories[hoveredIndex].name}
              </div>
            </>
          ) : (
            <>
              <div className="font-bold text-text-primary text-sm sm:text-base">
                ₩{formatNumber(totalExpense)}
              </div>
              <div className="text-xs text-text-muted mt-0.5">
                총 지출
              </div>
            </>
          )}
        </div>
      </div>

      {/* Category List */}
      <div className="flat-list flex flex-col gap-2">
        {categories.map((category, index) => {
          const usagePercent = category.budgetUsagePercent ?? 0;
          const isHovered = hoveredIndex === index;
          const IconComponent = iconMap.get(category.id) || getIconComponent(null);
          const categoryColor = category.color || DEFAULT_COLOR;

          return (
            <div
              key={category.id}
              className={`flat-row bg-bg-secondary rounded-[12px] sm:rounded-[14px] cursor-pointer transition-all p-3 focus-visible:outline-2 focus-visible:outline-accent-blue ${
                // 모바일은 큰 순서로 다섯 개까지, 나머지는 '더 보기' — 열 개를 다 펼치면 이 카드만 화면 세 개 분량이었다
                index >= MOBILE_LIMIT && !showAll ? 'max-sm:hidden' : ''
              } ${isHovered ? 'sm:bg-bg-card-hover sm:translate-x-1' : 'hover:bg-bg-card-hover'}`}
              {...pressable(() => onCategoryClick(category.id))}
              onMouseEnter={() => setHoveredIndex(index)}
              onMouseLeave={() => setHoveredIndex(null)}
            >
              <div className="flex items-center">
                <div
                  className={`w-9 h-9 sm:w-11 sm:h-11 rounded-lg sm:rounded-xl flex items-center justify-center text-base sm:text-xl transition-transform mr-3 ${isHovered ? 'scale-110' : ''}`}
                  style={{ backgroundColor: `${categoryColor}20`, color: categoryColor }}
                >
                  <IconComponent />
                </div>
                <div className="flex-1 min-w-0">
                  <div className="text-sm sm:text-base font-medium [overflow-wrap:anywhere] mb-0.5">
                    {category.name}
                  </div>
                  <div className="text-xs sm:text-sm text-text-muted">{category.count}건</div>
                </div>
                <div className="text-right">
                  <div className="flex items-center justify-end gap-1.5">
                    <span className="text-sm sm:text-base font-semibold">
                      <CurrencyDisplay amount={`₩${formatNumber(category.amount)}`} />
                    </span>
                    {category.prevTotal === undefined ? (
                      <span className="text-xs font-medium px-1 py-0.5 rounded bg-accent-blue/15 text-accent-blue">신규</span>
                    ) : category.changePercent !== undefined && category.changePercent >= 3 ? (
                      <span className="text-xs font-medium px-1 py-0.5 rounded bg-accent-coral/15 text-accent-coral">{category.changePercent}% ↗</span>
                    ) : category.changePercent !== undefined && category.changePercent <= -3 ? (
                      <span className="text-xs font-medium px-1 py-0.5 rounded bg-accent-mint/15 text-accent-mint">{Math.abs(category.changePercent)}% ↘</span>
                    ) : (
                      <span className="text-xs text-text-muted">→</span>
                    )}
                  </div>
                  {category.budget !== undefined && category.budget > 0 && (
                    <div className="text-xs text-text-muted">
                      / <span className="mr-px">₩</span>{formatNumber(category.budget)}{' '}
                      <span
                        className="font-medium"
                        style={{
                          color: usagePercent >= 90
                            ? 'var(--accent-coral)'
                            : usagePercent >= 66
                            ? 'var(--accent-yellow)'
                            : 'var(--accent-mint)'
                        }}
                      >
                        ({usagePercent}%)
                      </span>
                    </div>
                  )}
                </div>
              </div>

              {/* Budget Progress Bar */}
              {category.budget !== undefined && category.budget > 0 && (
                <div className="mt-2">
                  <div
                    className="w-full h-2 bg-bg-card rounded-full overflow-hidden"
                  >
                    <div
                      className={`h-full rounded-full transition-all duration-300 ${
                        usagePercent >= 90
                          ? 'bg-accent-coral'
                          : usagePercent >= 66
                          ? 'bg-accent-yellow'
                          : 'bg-accent-mint'
                      }`}
                      style={{ width: `${Math.max(Math.min(usagePercent, 100), category.amount > 0 ? 1 : 0)}%` }}
                    />
                  </div>
                </div>
              )}
            </div>
          );
        })}
      </div>
      {categories.length > MOBILE_LIMIT && (
        <button
          type="button"
          onClick={() => setShowAll(!showAll)}
          aria-expanded={showAll}
          className="mt-2 min-h-11 w-full rounded-[10px] bg-bg-secondary text-sm font-medium text-text-secondary cursor-pointer sm:hidden"
        >
          {showAll ? '접기' : `${categories.length - MOBILE_LIMIT}개 더 보기`}
        </button>
      )}
    </>
  );
}

export default memo(CategoryChart);
