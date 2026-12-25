'use client';

import { memo, useMemo, useRef, useState } from 'react';
import { getHolidayDaysInMonth } from '@/lib/korean-holidays';
import { formatCurrency, formatSignedCurrency, shortMoney, seoulTime, getKSTDay } from '@moneger/shared';
import { formatNumber } from '@/utils/formatters';
import { useAppStore, useAuthStore } from '@/stores';
import TransactionItem from '@/components/transactions/TransactionItem';
import { useApi } from '@/lib/client/api';
import type { TransactionWithCategory } from '@/types';
import { ListAddButton, ListSkeleton, LoadError } from '@/components/common';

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
  /** 고른 날(YYYY-MM-DD)에 내역 추가 */
  onAddOn?: (date: string) => void;
}

const WEEKDAYS = ['일', '월', '화', '수', '목', '금', '토'];

/** 날짜 칸은 65px 안팎이라 100만 원부터는 '452만'으로 줄인다. 정확한 금액은 고른 날 아래에 나온다 */
const cellAmount = (amount: number) => (amount >= 1_000_000 ? shortMoney(amount) : formatNumber(amount));

/** 화면엔 점·금액으로만 보이는 것을 화면 읽기 기능에 말로 전한다 */
function dayLabel(month: number, data: DailyData, day: number) {
  const parts = [
    data.income > 0 && `수입 ${formatNumber(data.income)}원`,
    data.expense > 0 && `지출 ${formatNumber(data.expense)}원`,
    !!data.savings && `저축 ${formatNumber(data.savings)}원`,
  ].filter(Boolean);
  return [`${month}월 ${day}일`, ...parts].join(', ');
}

/** 날짜를 눌렀을 때 보여야 하는 만큼: 그날 제목과 합계, 첫 줄 */
const DETAIL_PEEK = 160;
/** 화면 위아래를 덮는 것: 좁은 화면은 하단 탭 바, 넓은 화면은 위에 붙은 머리글 */
const TAB_BAR = 64;
const HEADER = 72;

function DailyCalendarView({
  data,
  year,
  month,
  isLoading,
  onTransactionClick,
  onAddOn,
}: DailyCalendarViewProps) {
  const isMobile = useAppStore((state) => state.isMobile);
  const userId = useAuthStore((state) => state.userId);

  // 현재 월이면 오늘 날짜, 아니면 1일을 기본값으로
  const today = seoulTime();
  const isCurrentMonth = today.getFullYear() === year && today.getMonth() === month - 1;
  const todayDate = today.getDate();
  const defaultDay = isCurrentMonth ? todayDate : 1;
  const [selectedDay, setSelectedDay] = useState<number>(defaultDay);
  const [prevYearMonth, setPrevYearMonth] = useState({ year, month });

  // 작은 화면에서는 그날 내역이 탭 바 아래에 있어 눌러도 달라진 게 없어 보였다. 누른 날짜는 남기고 내역이 보일 만큼만 올린다
  const detailRef = useRef<HTMLDivElement>(null);
  const selectDay = (day: number, cell: HTMLElement) => {
    setSelectedDay(day);
    const detailTop = detailRef.current?.getBoundingClientRect().top ?? 0;
    const hidden = detailTop + DETAIL_PEEK - (window.innerHeight - (isMobile ? TAB_BAR : 0));
    const by = Math.min(hidden, cell.getBoundingClientRect().top - (isMobile ? 0 : HEADER) - 16);
    if (by <= 0) return;
    const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    window.scrollBy({ top: by, behavior: calm ? 'auto' : 'smooth' });
  };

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
      const day = getKSTDay(new Date(d.date));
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
        date: new Date(Date.UTC(year, month - 1, day)),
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
    return data.find((d) => getKSTDay(new Date(d.date)) === selectedDay) || null;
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

  return (
    // 날짜는 받지 않아도 안다 — 달력을 먼저 그리고 점과 금액만 나중에 찍는다
    <div aria-busy={isLoading}>
      {/* 요일 헤더 */}
      <div className="mb-1 grid grid-cols-7 lg:mb-2">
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
      <div className="flex flex-col gap-1 lg:gap-0 lg:divide-y lg:divide-[var(--border)]">
        {calendarData.map((week, weekIndex) => (
          <div key={weekIndex} className="grid grid-cols-7 gap-1 lg:py-1">
            {week.map((dayData, dayIndex) => {
              if (!dayData) {
                return <div key={dayIndex} className="min-h-11 lg:min-h-[72px]" />;
              }

              const day = getKSTDay(new Date(dayData.date));
              const isToday = isCurrentMonth && day === todayDate;
              const hasIncome = dayData.income > 0;
              const hasExpense = dayData.expense > 0;
              const hasSavings = !!dayData.savings;
              const isSunday = dayIndex === 0;
              const isSaturday = dayIndex === 6;
              const isHoliday = holidayDays.has(day);
              const isSelected = selectedDay === day;

              return (
                <button
                  key={dayIndex}
                  type="button"
                  onClick={(e) => selectDay(day, e.currentTarget)}
                  aria-pressed={isSelected}
                  aria-label={dayLabel(month, dayData, day)}
                  className={`flex min-h-11 min-w-0 cursor-pointer flex-col items-center gap-0.5 rounded-lg py-1 transition-colors lg:min-h-[72px] ${
                    isSelected ? 'bg-accent-blue/20' : 'hover:bg-bg-card-hover'
                  }`}
                >
                  {/* 오늘은 색 대신 채운 동그라미 — 초록은 수입, 파랑은 고른 날 */}
                  <span
                    className={`inline-flex h-6 min-w-6 items-center justify-center rounded-full text-xs tabular-nums lg:text-sm ${
                      isToday
                        ? 'bg-text-primary font-semibold text-bg-card'
                        : `${isSelected ? 'font-semibold' : 'font-medium'} ${
                            isSunday || isHoliday
                              ? 'text-accent-coral'
                              : isSaturday || isSelected
                                ? 'text-accent-blue'
                                : 'text-text-primary'
                          }`
                    }`}
                  >
                    {day}
                  </span>
                  {/* 모바일: 점으로 표시 */}
                  {isMobile ? (
                    <span className="flex items-center justify-center gap-0.5">
                      {hasIncome && <span className="h-1.5 w-1.5 rounded-full bg-accent-mint" />}
                      {hasExpense && <span className="h-1.5 w-1.5 rounded-full bg-accent-coral" />}
                      {hasSavings && <span className="h-1.5 w-1.5 rounded-full bg-accent-blue" />}
                    </span>
                  ) : (
                    /* PC: 금액 표시 */
                    <div className="flex w-full flex-col items-center">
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
                          {dayData.savings < 0 && '-'}₩{cellAmount(Math.abs(dayData.savings))}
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
      <div ref={detailRef} className="mt-4 border-t border-[var(--border)] pt-4">
        <div className="mb-1">
          <div className="flex items-center justify-between gap-3">
            <h3 className="whitespace-nowrap text-sm font-semibold text-text-primary lg:text-base">
              {month}월 {selectedDay}일
            </h3>
            {onAddOn && (
              <ListAddButton
                label={`${month}월 ${selectedDay}일 내역 추가`}
                onClick={() => onAddOn(`${year}-${String(month).padStart(2, '0')}-${String(selectedDay).padStart(2, '0')}`)}
              />
            )}
          </div>
          {selectedDayData && (
            <div className="mt-0.5 flex flex-wrap gap-x-3 text-xs font-medium tabular-nums lg:text-sm">
              {selectedDayData.income > 0 && (
                <span className="text-accent-mint">{formatSignedCurrency(selectedDayData.income)}</span>
              )}
              {selectedDayData.expense > 0 && (
                <span className="text-accent-coral">{formatSignedCurrency(-selectedDayData.expense)}</span>
              )}
              {!!selectedDayData.savings && (
                <span className="text-accent-blue">{formatCurrency(selectedDayData.savings)}</span>
              )}
            </div>
          )}
        </div>

        {/* 내역 */}
        <div className="flex flex-col divide-y divide-[var(--border)]">
          {isLoadingTransactions ? (
            <ListSkeleton rows={3} />
          ) : dayError && dayTransactions.length === 0 ? (
            <LoadError inCard message={dayError} onRetry={refetchDay} />
          ) : dayTransactions.length > 0 ? (
            dayTransactions.map((tx) => (
              <TransactionItem
                key={tx.id}
                transaction={tx}
                timeOnly
                onClick={() => onTransactionClick?.(tx)}
              />
            ))
          ) : (
            <div className="text-center text-text-muted py-4 text-sm">내역이 없습니다</div>
          )}
        </div>
      </div>
    </div>
  );
}

export default memo(DailyCalendarView);
