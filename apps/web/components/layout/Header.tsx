'use client';

import { useRef, useEffect, useState } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { MdAdd, MdArrowBackIosNew, MdChevronLeft, MdChevronRight, MdExpandMore } from 'react-icons/md';
import { formatYearMonth } from '@/utils/formatters';
import type { Plan } from '@prisma/client';
import { PlanBadge } from '@/components/common';
import ProfileMenu from './ProfileMenu';
import { useEscapeKey } from '@/hooks/useEscapeKey';
import { PAGES_WITH_OWN_H1, desktopNav, isInDesktopNav, pageTitle } from './nav';
import type { Feature } from '@/lib/entitlements';

interface HeaderProps {
  userName: string | null;
  userEmail: string | null;
  currentDate?: Date;
  onPreviousMonth?: () => void;
  onNextMonth?: () => void;
  onMonthSelect?: (year: number, month: number) => void;
  onLogout: () => void;
  /** 데스크톱 머리글의 '내역 추가' */
  onAdd?: () => void;
  oldestDate?: { year: number; month: number } | null;
  showDatePicker?: boolean;
  /** 세션을 모르는 첫 HTML. 빌드할 때 만들어지므로 달 이름을 그리지 않는다 */
  isBooting?: boolean;
  plan?: Plan | null;
  features?: Feature[];
}

export default function Header({
  userName,
  userEmail,
  currentDate = new Date(),
  onPreviousMonth,
  onNextMonth,
  onMonthSelect,
  onLogout,
  onAdd,
  oldestDate,
  showDatePicker = true,
  isBooting = false,
  plan,
  features,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const datePickerRef = useRef<HTMLDivElement>(null);
  const [isDatePickerOpen, setIsDatePickerOpen] = useState(false);
  const [pickerYear, setPickerYear] = useState(() => new Date().getFullYear());

  useEscapeKey(isDatePickerOpen, () => setIsDatePickerOpen(false));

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

  const title = pageTitle(pathname);
  const isHome = pathname === '/';
  // 하단 탭으로 바로 오는 화면은 뒤로 갈 곳이 없다
  const isRootTab = isHome || pathname === '/transactions' || pathname === '/assets';
  const goBack = () => {
    if (pathname?.startsWith('/groups/')) router.push('/groups');
    else if (window.history.length > 1) {
      const from = window.location.href;
      router.back();
      // 주소로 바로 들어와 앞 화면이 없으면 제자리다 — 그때는 홈으로
      window.setTimeout(() => {
        if (window.location.href === from) router.push('/');
      }, 400);
    } else router.push('/');
  };

  return (
    <>
    <header
      className="relative flex justify-between items-center gap-3 mb-4 sm:mb-6 min-h-11"
    >
      {/* 위쪽 메뉴가 없는 폭(폰·태블릿): 로고 대신 '지금 어느 화면인지'와 뒤로 가기. 홈만 로고를 둔다 */}
      {title && (
        <div className={`flex min-w-0 items-center gap-1 ${isHome ? 'sr-only' : 'lg:hidden'}`}>
          {!isRootTab && (
            <button
              type="button"
              onClick={goBack}
              aria-label="뒤로"
              className="-ml-3 inline-flex h-11 w-11 shrink-0 items-center justify-center text-lg text-text-secondary cursor-pointer"
            >
              <MdArrowBackIosNew aria-hidden />
            </button>
          )}
          {/* 그룹 상세는 본문의 그룹 이름이 h1 */}
          {pathname?.startsWith('/groups/') ? (
            <p className="text-2xl font-bold tracking-tight text-text-primary">{title}</p>
          ) : (
            <h1 className="text-2xl font-bold tracking-tight text-text-primary">{title}</h1>
          )}
        </div>
      )}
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
        className={`${isHome || !title ? 'flex' : 'hidden lg:flex'} tap-target shrink-0 items-center gap-2 sm:gap-3 cursor-pointer rounded-[14px]`}
      >
        <Image
          src="/logo.svg"
          alt=""
          width={48}
          height={48}
          loading="eager"
          className="w-10 h-10 sm:w-12 sm:h-12 rounded-[12px] sm:rounded-[14px] shadow-[0_8px_32px_var(--glow-mint)]"
        />
        <span className="hidden sm:block lg:hidden xl:block text-xl sm:text-2xl font-bold bg-gradient-to-br from-text-primary to-text-secondary bg-clip-text text-transparent tracking-tight">
          MONEGER
        </span>
      </button>

      {/* 넓은 화면에는 하단 탭이 없다 — 전에는 화면을 옮기려면 매번 프로필 메뉴를 열어야 했다 */}
      <nav aria-label="주요 화면" className="mr-auto hidden items-center gap-1 lg:flex xl:ml-4">
        {desktopNav(pathname, features).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            aria-current={item.active ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-[12px] px-3.5 text-sm font-medium transition-colors ${
              item.active
                ? 'bg-bg-card text-text-primary'
                : 'text-text-secondary hover:bg-bg-card hover:text-text-primary'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      <div className="flex items-center gap-2 sm:gap-4 lg:gap-3">
        {plan && <span className="hidden sm:block lg:hidden xl:block"><PlanBadge plan={plan} /></span>}

        {showDatePicker && (
          <div ref={datePickerRef} className="flex items-center bg-bg-card border border-[var(--border)] rounded-xl sm:relative select-none">
            <button aria-label="이전 달"
              onClick={onPreviousMonth}
              disabled={isBooting || isPreviousMonthDisabled()}
              className="inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <MdChevronLeft aria-hidden />
            </button>
            <button
              type="button"
              onClick={handleDatePickerToggle}
              disabled={isBooting}
              aria-expanded={isDatePickerOpen}
              className="inline-flex h-11 items-center justify-center gap-0.5 whitespace-nowrap text-base font-semibold sm:min-w-[120px] cursor-pointer"
            >
              {isBooting ? <span className="invisible">0000년 12월</span> : formatYearMonth(currentDate)}
              <MdExpandMore aria-hidden className="text-lg text-text-muted" />
            </button>
            <button aria-label="다음 달"
              onClick={onNextMonth}
              disabled={isBooting || isNextMonthDisabled()}
              className="inline-flex h-11 w-11 items-center justify-center text-2xl text-text-secondary hover:text-text-primary transition-colors cursor-pointer disabled:opacity-30 disabled:cursor-not-allowed"
            >
              <MdChevronRight aria-hidden />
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
                  className="text-text-secondary hover:text-text-primary transition-colors text-lg cursor-pointer w-11 h-11 -my-1.5 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <MdChevronLeft aria-hidden className="text-2xl" />
                </button>
                <div className="text-text-primary font-semibold text-base">
                  {pickerYear}년
                </div>
                <button aria-label="다음 해"
                  onClick={() => setPickerYear(prev => prev + 1)}
                  disabled={pickerYear >= new Date().getFullYear()}
                  className="text-text-secondary hover:text-text-primary transition-colors text-lg cursor-pointer w-11 h-11 -my-1.5 flex items-center justify-center disabled:opacity-30 disabled:cursor-not-allowed"
                >
                  <MdChevronRight aria-hidden className="text-2xl" />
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
                        onMonthSelect?.(pickerYear, month);
                        setIsDatePickerOpen(false);
                      }}
                      disabled={isDisabled}
                      className={`rounded-[8px] font-medium transition-all min-h-11 text-sm ${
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

        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className="hidden min-h-11 items-center gap-1 whitespace-nowrap rounded-[12px] bg-gradient-to-br from-accent-mint to-accent-blue pl-3 pr-4 text-sm font-semibold text-bg-primary transition-shadow hover:shadow-[0_8px_32px_var(--glow-mint)] cursor-pointer lg:inline-flex"
          >
            <MdAdd aria-hidden className="text-xl" />
            내역 추가
          </button>
        )}

        <div className="hidden sm:block">
          <ProfileMenu
            userName={userName}
            userEmail={userEmail}
            plan={plan}
            features={features}
            onLogout={onLogout}
          />
        </div>
      </div>
    </header>
      {/* 데스크톱 화면 제목. 위 메뉴에 불이 켜지는 화면은 같은 말을 되풀이하지 않는다 */}
      {title && !isHome && !PAGES_WITH_OWN_H1.includes(pathname ?? '') && !pathname?.startsWith('/groups/') && (
        <h1 className={isInDesktopNav(pathname) ? 'hidden lg:block lg:sr-only' : 'mb-4 hidden text-2xl font-bold tracking-tight text-text-primary lg:block'}>
          {title}
        </h1>
      )}
    </>
  );
}
