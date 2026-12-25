'use client';

import { useEffect, useRef } from 'react';
import { useRouter, usePathname } from 'next/navigation';
import Image from 'next/image';
import Link from 'next/link';
import { MdAdd, MdArrowBackIosNew, MdChevronLeft } from 'react-icons/md';
import type { Plan } from '@prisma/client';
import { PAGE_TITLE, PRIMARY_BTN_SM } from '@/components/common';
import MonthNav from './MonthNav';
import ProfileMenu from './ProfileMenu';
import TransactionsMonth from './TransactionsMonth';
import { PAGES_WITH_OWN_H1, desktopNav, isRootTab, pageTitle } from './nav';
import { enterByMenu } from '@/hooks/useFilterHandlers';
import type { Feature } from '@/lib/entitlements';
import { seoulTime } from '@moneger/shared';

interface HeaderProps {
  userName: string | null;
  userEmail: string | null;
  currentDate?: Date;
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
  /** 본문. 넓은 화면의 제목 줄이 본문 영역 안에 들도록 여기서 감싼다 */
  children?: React.ReactNode;
}

/** 로그인한 화면의 바깥 틀. 넓은 화면은 화면 높이를 채워, 짧은 내용이나 불러오는 중에도 바닥글이 맨 아래에 있다 */
export const APP_FRAME = 'relative z-10 mx-auto max-w-[1400px] p-4 pb-22 lg:flex lg:min-h-dvh lg:flex-col lg:pb-4 print:min-h-0 print:p-0';

export default function Header({
  userName,
  userEmail,
  currentDate = seoulTime(),
  onMonthSelect = () => {},
  onLogout,
  onAdd,
  oldestDate,
  showDatePicker = true,
  isBooting = false,
  plan,
  features,
  children,
}: HeaderProps) {
  const router = useRouter();
  const pathname = usePathname();
  const title = pageTitle(pathname);
  const isHome = pathname === '/';
  // 그룹 상세는 본문의 그룹 이름이 h1
  const isGroupDetail = pathname?.startsWith('/groups/') ?? false;
  const monthControl = showDatePicker ? (
    <MonthNav
      currentDate={currentDate}
      onSelect={onMonthSelect}
      oldestDate={oldestDate}
      isBooting={isBooting}
    />
  ) : pathname === '/transactions' && !isBooting ? (
    <TransactionsMonth />
  ) : null;
  // 넓은 화면의 머리글은 늘 위에 있다(모바일의 하단 탭처럼). 내려갔는지만 표시하고 다시 그리지 않는다
  const topRef = useRef<HTMLSpanElement>(null);
  const headerRef = useRef<HTMLElement>(null);
  useEffect(() => {
    if (!topRef.current || typeof IntersectionObserver === 'undefined') return;
    const observer = new IntersectionObserver(([entry]) => headerRef.current?.toggleAttribute('data-stuck', !entry.isIntersecting));
    observer.observe(topRef.current);
    return () => observer.disconnect();
  }, []);

  const goBack = () => {
    // 이 앱 안에 앞 화면이 있는지. 모르는 브라우저에서는 기록 수로 어림한다 — 새 탭의 빈 페이지도 하나로 센다
    const canGoBack = (window as { navigation?: { canGoBack: boolean } }).navigation?.canGoBack ?? window.history.length > 1;
    if (isGroupDetail) router.push('/groups');
    else if (canGoBack) {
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
    {/* 이 점이 화면 밖으로 나가면 머리글 뒤에 바탕을 깐다 */}
    <span ref={topRef} aria-hidden className="absolute left-0 top-0 h-px w-px" />
    <header
      ref={headerRef}
      className="app-header relative flex justify-between items-center gap-1.5 min-[360px]:gap-3 mb-4 min-h-[46px] lg:-mt-4 lg:h-[var(--sticky-top)]"
    >
      {/* 위쪽 메뉴가 없는 폭(폰·태블릿): 로고 대신 '지금 어느 화면인지'와 뒤로 가기. 홈만 로고를 둔다 */}
      {title && (
        <div className={`flex min-w-0 items-center gap-1 ${isHome ? 'sr-only' : 'lg:hidden'}`}>
          {!isRootTab(pathname, features) && (
            <button
              type="button"
              onClick={goBack}
              aria-label="뒤로"
              className="-ml-3 inline-flex h-11 w-11 shrink-0 items-center justify-center text-lg text-text-secondary cursor-pointer"
            >
              <MdArrowBackIosNew aria-hidden />
            </button>
          )}
          {isGroupDetail ? (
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
        className={`${isHome || !title ? 'flex' : 'hidden lg:flex'} tap-target shrink-0 items-center gap-2 lg:gap-3 cursor-pointer rounded-[12px]`}
      >
        <Image
          src="/logo.svg"
          alt=""
          width={48}
          height={48}
          loading="eager"
          className="h-10 w-10 rounded-[12px] lg:h-12 lg:w-12 shadow-[0_8px_32px_var(--glow-mint)]"
        />
        <span className="hidden xl:block text-2xl font-bold bg-gradient-to-br from-text-primary to-text-secondary bg-clip-text text-transparent tracking-tight">
          MONEGER
        </span>
      </button>

      {/* 넓은 화면에는 하단 탭이 없다 — 전에는 화면을 옮기려면 매번 프로필 메뉴를 열어야 했다 */}
      <nav aria-label="주요 화면" className="mr-auto hidden items-center gap-1 lg:flex xl:ml-4">
        {desktopNav(pathname, features).map((item) => (
          <Link
            key={item.href}
            href={item.href}
            onClick={() => enterByMenu(item.href)}
            aria-current={item.active ? 'page' : undefined}
            className={`inline-flex min-h-11 items-center whitespace-nowrap rounded-[12px] px-3.5 text-sm transition-colors ${
              item.active
                ? 'bg-bg-card font-semibold text-accent-blue'
                : 'font-medium text-text-secondary hover:bg-bg-card hover:text-text-primary'
            }`}
          >
            {item.label}
          </Link>
        ))}
      </nav>

      {/* 글자를 크게 키우면 월 이동 상자가 화면을 넘겼다 — 좁으면 화살표 칸부터 줄어든다 */}
      <div className={`flex items-center gap-2 lg:gap-3 ${showDatePicker ? 'max-sm:min-w-0' : ''}`}>
        {/* 넓은 화면의 달 고르기는 아래 제목 줄에 있다 */}
        {monthControl && <div className="max-sm:min-w-0 lg:hidden">{monthControl}</div>}

        {onAdd && (
          <button
            type="button"
            onClick={onAdd}
            className={`${PRIMARY_BTN_SM} pl-3 max-lg:hidden`}
          >
            <MdAdd aria-hidden className="text-xl" />
            내역 추가
          </button>
        )}

        <div className="hidden lg:block">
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
      <main tabIndex={-1} className="outline-none lg:flex-1 lg:pb-12">
        {/* 넓은 화면의 제목 줄 — 본문에 PageBar를 둔 화면은 거기서 그린다 */}
        {title && !PAGES_WITH_OWN_H1.includes(pathname ?? '') && (
          <div className="mb-4 hidden min-h-14 items-center gap-2 lg:flex">
            {isGroupDetail && (
              <Link href="/groups" aria-label="그룹 목록으로" className="tap-target -ml-2 rounded-lg p-1 text-2xl text-text-secondary transition-colors hover:text-text-primary">
                <MdChevronLeft aria-hidden />
              </Link>
            )}
            {isHome || isGroupDetail ? <p className={PAGE_TITLE}>{title}</p> : <h1 className={PAGE_TITLE}>{title}</h1>}
            {monthControl}
          </div>
        )}
        {children}
      </main>
    </>
  );
}
