'use client';

import { useMemo, useState, memo } from 'react';
import { getHolidayDaysInMonth } from '@/lib/korean-holidays';
import { shortMoney } from '@moneger/shared';
import { formatNumber } from '@/utils/formatters';
import { useAppStore, useAuthStore } from '@/stores';
import TransactionItem from '@/components/transactions/TransactionItem';
import { useApi } from '@/lib/client/api';
import type { TransactionWithCategory } from '@/types';
import { ListSkeleton } from '@/components/common';

interface DailyData {
  date: Date;
  income: number;
  expense: number;
  savings: number;
  balance: number;
}

interface DailyCalendarViewProps {
  data: DailyData[];
  year: number;
  month: number;
  isLoading: boolean;
  onTransactionClick?: (tx: TransactionWithCategory) => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 날짜 칸은 65px 안팎이라 100만 원부터는 '452만'으로 줄인다. 정확한 금액은 고른 날 아래에 나온다 */
const cellAmount = (amount: number) => (amount >= 1_000_000 ? shortMoney(amount) : formatNumber(amount));

/** 화면엔 점·금액으로만 보이는 것을 화면 읽기 기능에 말로 전한다 */
function dayLabel(month: number, data: DailyData, day: number) {
  const parts = [
    data.income > 0 && `수입 ${formatNumber(data.income)}원`,
    data.expense > 0 && `지출 ${formatNumber(data.expense)}원`,
    (data.savings || 0) > 0 && `저축 ${formatNumber(data.savings)}원`,
  ].filter(Boolean);
  return [`${month}월 ${day}일`, ...parts].join(', ');
}

function DailyCalendarView({
  data,
  year,
  month,
  isLoading,
  onTransactionClick,
}: DailyCalendarViewProps) {
  const isMobile = useAppStore((state) => state.isMobile);
  const userId = useAuthStore((state) => state.userId);

  // 현재 월이면 오늘 날짜, 아니면 1일을 기본값으로
  const today = new Date();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month - 1;
  const todayDate = today.getDate();
  const defaultDay = isCurrentMonth ? todayDate : 1;
  const [selectedDay, setSelectedDay] = useState<number>(defaultDay);
  const [prevYearMonth, setPrevYearMonth] = useState({ year, month });

  // 월이 변경되면 선택된 날짜 초기화 (state-during-render pattern)
  if (prevYearMonth.year !== year || prevYearMonth.month !== month) {
    setPrevYearMonth({ year, month });
    setSelectedDay(defaultDay);
  }

  const calendarData = useMemo(() => {
    const firstDay = new Date(year, month - 1, 1);
    const lastDay = new Date(year, month, 0);
    const daysInMonth = lastDay.getDate();
    const startDayOfWeek = firstDay.getDay();

    // 데이터를 날짜별로 맵핑
    const dataMap = new Map<number, DailyData>();
    data.forEach((d) => {
      const day = new Date(d.date).getDate();
      dataMap.set(day, d);
    });

    // 달력 그리드 생성
    const weeks: (DailyData | null)[][] = [];
    let currentWeek: (DailyData | null)[] = [];

    // 첫 주의 빈 칸
    for (let i = 0; i < startDayOfWeek; i++) {
      currentWeek.push(null);
    }

    // 날짜 채우기
    for (let day = 1; day <= daysInMonth; day++) {
      const dayData = dataMap.get(day) || {
        date: new Date(year, month - 1, day),
        income: 0,
        expense: 0,
        savings: 0,
        balance: 0,
      };
      currentWeek.push(dayData);

      if (currentWeek.length === 7) {
        weeks.push(currentWeek);
        currentWeek = [];
      }
    }

    // 마지막 주의 빈 칸
    if (currentWeek.length > 0) {
      while (currentWeek.length < 7) {
        currentWeek.push(null);
      }
      weeks.push(currentWeek);
    }

    return weeks;
  }, [data, year, month]);

  // 해당 월의 공휴일 Set 생성
  const holidayDays = useMemo(() => {
    return getHolidayDaysInMonth(year, month);
  }, [year, month]);

  // 선택된 날짜의 데이터
  const selectedDayData = useMemo(() => {
    return data.find((d) => new Date(d.date).getDate() === selectedDay) || null;
  }, [data, selectedDay]);

  // 고른 날짜 하루만 받는다. 전에는 한 달치를 100건까지만 받아, 많이 쓴 달의 앞쪽 날짜가 비어 보였다
  const {
    data: dayTransactions = [],
    isLoading: isLoadingTransactions,
    error: dayError,
    refetch: refetchDay,
  } = useApi<TransactionWithCategory[]>(
    userId ? `/api/transactions?year=${year}&month=${month}&day=${selectedDay}&includeSavings=true&limit=100` : null
  );

  if (isLoading) {
    return (
      <ListSkeleton rows={3} />
    );
  }

  return (
    <div>
      {/* 요일 헤더 */}
      <div className="grid grid-cols-7 mb-2">
        {WEEKDAYS.map((day, index) => (
          <div
            key={day}
            className={`text-center text-xs font-medium p-1 ${
              index === 0 ? 'text-accent-coral' : index === 6 ? 'text-accent-blue' : 'text-text-muted'
            }`}
          >
            {day}
          </div>
        ))}
      </div>

      {/* 달력 그리드 */}
      <div className="flex flex-col gap-1">
        {calendarData.map((week, weekIndex) => (
          <div key={weekIndex} className="grid grid-cols-7 gap-1">
            {week.map((dayData, dayIndex) => {
              if (!dayData) {
                return <div key={dayIndex} className="sm:min-h-[95px] min-h-[44px]" />;
              }

              const day = new Date(dayData.date).getDate();
              const isToday = isCurrentMonth && day === todayDate;
              const hasIncome = dayData.income > 0;
              const hasExpense = dayData.expense > 0;
              const hasSavings = (dayData.savings || 0) > 0;
              const isSunday = dayIndex === 0;
              const isSaturday = dayIndex === 6;
              const isHoliday = holidayDays.has(day);
              const isSelected = selectedDay === day;

              return (
                <button
                  key={dayIndex}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  aria-pressed={isSelected}
                  aria-label={dayLabel(month, dayData, day)}
                  className={`flex min-w-0 flex-col items-stretch justify-start rounded-lg sm:rounded-xl transition-colors cursor-pointer sm:min-h-[95px] min-h-[44px] py-1.5 px-1 ${
                    isSelected
                      ? 'bg-accent-blue/20 ring-1 ring-accent-blue'
                      : isToday
                      ? 'bg-accent-mint/20 ring-1 ring-accent-mint'
                      : 'bg-bg-secondary hover:bg-bg-card-hover'
                  }`}
                >
                  <div
                    className={`text-xs sm:text-sm font-medium text-center ${
                      isSelected
                        ? 'text-accent-blue'
                        : isToday
                        ? 'text-accent-mint'
                        : isSunday || isHoliday
                        ? 'text-accent-coral'
                        : isSaturday
                        ? 'text-accent-blue'
                        : 'text-text-primary'
                    }`}
                  >
                    {day}
                  </div>
                  {/* 모바일: 점으로 표시 */}
                  {isMobile ? (
                    <div className="flex justify-center items-center gap-1 mt-1">
                      {hasIncome && hasExpense && hasSavings ? (
                        /* 수입, 지출, 저축 모두 있을 때: 금색 점 */
                        <div
                          style={{
                            width: '12px',
                            height: '12px',
                            borderRadius: '50%',
                            background: 'linear-gradient(145deg, #fef3c7, #fbbf24, #f59e0b, #d97706)',
                            boxShadow: '0 0 6px rgba(251, 191, 36, 0.6)',
                          }}
                        />
                      ) : (
                        /* 일부만 있을 때: 개별 점들 */
                        <>
                          {hasIncome && (
                            <div className="w-2 h-2 rounded-full bg-accent-mint" />
                          )}
                          {hasExpense && (
                            <div className="w-2 h-2 rounded-full bg-accent-coral" />
                          )}
                          {hasSavings && (
                            <div className="w-2 h-2 rounded-full bg-accent-blue" />
                          )}
                        </>
                      )}
                    </div>
                  ) : (
                    /* PC: 금액 표시 */
                    <div className="flex flex-col items-center gap-px">
                      {hasIncome && (
                        <div className="text-xs font-medium truncate w-full text-center text-accent-mint">
                          +{cellAmount(dayData.income)}
                        </div>
                      )}
                      {hasExpense && (
                        <div className="text-xs font-medium truncate w-full text-center text-accent-coral">
                          -{cellAmount(dayData.expense)}
                        </div>
                      )}
                      {hasSavings && (
                        <div className="text-xs font-medium truncate w-full text-center text-accent-blue">
                          ₩{cellAmount(dayData.savings)}
                        </div>
                      )}
                    </div>
                  )}
                </button>
              );
            })}
          </div>
        ))}
      </div>

      {/* 선택된 날짜 상세 정보 */}
      <div
        className="bg-bg-secondary rounded-[12px] p-3.5 mt-3"
      >
        <div className="flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-3 mb-3">
          <span className="text-sm font-semibold text-text-primary whitespace-nowrap">
            {month}월 {selectedDay}일
          </span>
          {selectedDayData && (
            <div className="flex flex-wrap gap-2 sm:gap-3 text-xs">
              {selectedDayData.income > 0 && (
                <span className="text-accent-mint">+{formatNumber(selectedDayData.income)}</span>
              )}
              {selectedDayData.expense > 0 && (
                <span className="text-accent-coral">-{formatNumber(selectedDayData.expense)}</span>
              )}
              {(selectedDayData.savings || 0) > 0 && (
                <span className="text-accent-blue">₩{formatNumber(selectedDayData.savings)}</span>
              )}
            </div>
          )}
        </div>

        {/* 거래 내역 */}
        <div className="flex flex-col divide-y divide-[var(--border)]">
          {isLoadingTransactions ? (
            <ListSkeleton rows={3} />
          ) : dayError && dayTransactions.length === 0 ? (
            <div role="alert" className="flex flex-col items-center gap-1 py-3 text-sm text-text-secondary">
              <p>{dayError}</p>
              <button type="button" onClick={refetchDay} className="min-h-11 px-4 font-medium text-accent-blue cursor-pointer">
                다시 시도
              </button>
            </div>
          ) : dayTransactions.length > 0 ? (
            dayTransactions.map((tx) => (
              <TransactionItem
                key={tx.id}
                transaction={tx}
                onClick={() => onTransactionClick?.(tx)}
              />
            ))
          ) : (
            <div className="text-center text-text-muted py-4 text-sm">거래 내역이 없습니다</div>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(DailyCalendarView);
