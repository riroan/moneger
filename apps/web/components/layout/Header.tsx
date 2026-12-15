'use client';

import { useRef, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Image from 'next/image';
import { formatYearMonth } from '@/utils/formatters';
import type { Plan } from '@prisma/client';
import { PlanBadge } from '@/components/common';
import ProfileMenu from './ProfileMenu';
import type { Feature } from '@/lib/entitlements';

const PAGE_TITLES: Record<string, string> = {
  '/': '홈',
  '/transactions': '전체 내역',
  '/analytics': '분석',
  '/groups': '그룹',
  '/accounts': '계좌',
  '/loans': '대출',
  '/recurring': '고정비',
  '/savings': '저축',
  '/wishlist': '위시리스트',
};

interface HeaderProps {
  userName: string;
  userEmail: string;
  currentDate: Date;
  onPreviousMonth: () => void;
  onNextMonth: () => void;
  onMonthSelect: (year: number, month: number) => void;
  onLogout: () => void;
  oldestDate?: { year: number; month: number } | null;
  showDatePicker?: boolean;
  plan?: Plan | null;
  features?: Feature[];
}

export default function Header({
  userName,
  userEmail,
  currentDate,
  onPreviousMonth,
  onNextMonth,
  onMonthSelect,
  onLogout,
  oldestDate,
  showDatePicker = true,
  plan,
  features,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const datePickerRef = useRef<HTMLDivElement>(null);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());

  // Close date picker when clicking outside
  useEffect(() => {
    if (!isDatePickerOpen) return;
    const handleClickOutside = (event: MouseEvent) => {
      if (datePickerRef.current && !datePickerRef.current.contains(event.target as Node)) {
        setIsDatePickerOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, [isDatePickerOpen]);

  const handleDatePickerToggle = () => {
    if (!isDatePickerOpen) {
      setPickerYear(currentDate.getFullYear());
    }
    setIsDatePickerOpen(!isDatePickerOpen);
  };

  const isNextMonthDisabled = () => {
    const nextMonth = new Date(currentDate);
    nextMonth.setMonth(currentDate.getMonth() + 1);
    const now = new Date();
    return nextMonth.getFullYear() > now.getFullYear() ||
      (nextMonth.getFullYear() === now.getFullYear() && nextMonth.getMonth() > now.getMonth());
  };

  const isPreviousMonthDisabled = () => {
    if (!oldestDate) return false;
    const oldestMonth = oldestDate.month - 1; // API returns 1-based month
    return currentDate.getFullYear() < oldestDate.year ||
      (currentDate.getFullYear() === oldestDate.year && currentDate.getMonth() <= oldestMonth);
  };

  const isPastMonth = (year: number, month: number) => {
    if (!oldestDate) return false;
    const oldestMonth = oldestDate.month - 1; // API returns 1-based month
    return year < oldestDate.year ||
      (year === oldestDate.year && month < oldestMonth);
  };

  const isPastYear = (year: number) => {
    if (!oldestDate) return false;
    return year < oldestDate.year;
  };

  // 자기 h1이 없는 화면의 제목(화면 읽기용). 자산·투자·설정·연말 결산은 본문에 h1이 있다
  const pageTitle = PAGE_TITLES[pathname ?? ''];

  return (
    <header
      className="relative flex justify-between items-center animate-[fadeInDown_0.6s_ease-out] mb-6"
    >
      {pageTitle && <h1 className="sr-only">{pageTitle}</h1>}
      <button
        type="button"
        aria-label={pathname === '/' ? 'MONEGER 홈 새로고침' : 'MONEGER 홈으로'}
        onClick={() => {
          if (pathname === '/') {
            window.location.reload();
          } else {
            router.push('/');
          }
        }}
        className="flex items-center gap-2 sm:gap-3 cursor-pointer rounded-[14px]"
      >
        <Image
          src="/logo.svg"
          alt=""
          width={48}
          height={48}
          loading="eager"
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-[12px] sm:rounded-[14px] shadow-[0_8px_32px_var(--glow-mint)]"
        />
        <span className="hidden sm:block text-xl sm:text-2xl font-bold bg-gradient-to-br from-text-primary to-text-secondary bg-clip-text text-transparent tracking-tight">
          MONEGER
        </span>
      </button>

      <div className="flex items-center gap-2 sm:gap-4">
        {plan && <span className="hidden sm:block"><PlanBadge plan={plan} /></span>}

        {showDatePicker && (
          <div ref={datePickerRef} className="flex items-center bg-bg-card border border-[var(--border)] rounded-xl sm:relative select-none py-2 px-3 gap-2">
            <button aria-label="이전 달"
              onClick={onPreviousMonth}
              disabled={isPreviousMonthDisabled()}
              className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            >
              ◀
            </button>
            <span
              onClick={handleDatePickerToggle}
              className="text-sm sm:text-base font-semibold min-w-[80px] sm:min-w-[120px] text-center cursor-pointer"
            >
              {formatYearMonth(currentDate)}
            </span>
            <button aria-label="다음 달"
              onClick={onNextMonth}
              disabled={isNextMonthDisabled()}
              className="tap-target text-text-secondary hover:text-text-primary transition-colors text-sm sm:text-lg cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            >
              ▶
            </button>

            {/* 모바일은 날짜 버튼 기준으로 정렬하면 화면 밖으로 나간다(가운데: 오른쪽, 오른쪽 끝: '더 큰 텍스트' 320px에서 왼쪽).
                모바일에선 날짜 묶음을 static으로 두어 헤더 전체 폭(relative)에 맞춰 오른쪽 정렬한다. */}
            {isDatePickerOpen && (
            <div
              className="absolute top-full right-0 sm:right-auto sm:left-1/2 sm:-translate-x-1/2 bg-bg-card border border-[var(--border)] rounded-[16px] z-50 select-none w-[min(320px,calc(100vw-2rem))] p-5 mt-2 sm:mt-0.5 shadow-2xl"
            >
              <div className="flex items-center justify-between mb-4">
                <button aria-label="이전 해"
                  onClick={() => setPickerYear(prev => prev - 1)}
                  disabled={isPastYear(pickerYear - 1)}
                  className="text-text-secondary hover:text-text-primary transition-colors text-lg cursor-pointer w-8 h-8 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  ◀
                </button>
                <div className="text-text-primary font-semibold text-base">
                  {pickerYear}년
                </div>
                <button aria-label="다음 해"
                  onClick={() => setPickerYear(prev => prev + 1)}
                  disabled={pickerYear >= new Date().getFullYear()}
                  className="text-text-secondary hover:text-text-primary transition-colors text-lg cursor-pointer w-8 h-8 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  ▶
                </button>
              </div>

              <div className="grid grid-cols-4 gap-2">
                {Array.from({ length: 12 }, (_, i) => i).map(month => {
                  const isSelected = currentDate.getFullYear() === pickerYear && currentDate.getMonth() === month;
                  const now = new Date();
                  const isFuture = pickerYear > now.getFullYear() ||
                    (pickerYear === now.getFullYear() && month > now.getMonth());
                  const isPast = isPastMonth(pickerYear, month);
                  const isDisabled = isFuture || isPast;
                  return (
                    <button
                      key={month}
                      onClick={() => {
                        onMonthSelect(pickerYear, month);
                        setIsDatePickerOpen(false);
                      }}
                      disabled={isDisabled}
                      className={`rounded-[8px] font-medium transition-all py-2.5 text-sm ${
                        isDisabled
                          ? 'bg-bg-secondary text-text-muted opacity-30 cursor-not-allowed'
                          : isSelected
                          ? 'bg-gradient-to-br from-accent-mint to-accent-blue text-bg-primary cursor-pointer'
                          : 'bg-bg-secondary text-text-secondary hover:bg-bg-card-hover cursor-pointer'
                      }`}
                    >
                      {month + 1}월
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          </div>
        )}

        <ProfileMenu
          userName={userName}
          userEmail={userEmail}
          plan={plan}
          features={features}
          onLogout={onLogout}
        />
      </div>
    </header>
  );
}
